import { afterAll, afterEach, describe, expect, it } from "bun:test";
import { createRedisClient } from "../../src/db";
import { AdapterBackendUnavailableError, createRedisSessionStore } from "../../src/adapters";
import type { SessionStore } from "../../src/auth/session/session-store";

const redisUrl = process.env.REDIS_URL;
const connections: Awaited<ReturnType<typeof createRedisClient>>[] = [];
const children: ReturnType<typeof Bun.spawn>[] = [];
const namespaces: Array<{ client: Awaited<ReturnType<typeof createRedisClient>>["client"]; namespace: string }> = [];

async function connect() {
  const connection = await createRedisClient(redisUrl, { autoReconnect: false });
  connections.push(connection);
  return connection;
}

afterEach(async () => {
  for (const { client, namespace } of namespaces.splice(0)) {
    const keys = await client.keys(`rossa:session:${encode(namespace)}:*`);
    if (keys.length > 0) await client.del(...keys);
  }
  for (const connection of connections.splice(0)) connection.close();
});

afterAll(async () => {
  for (const child of children) { child.kill(); await child.exited; }
});

function encode(value: string): string {
  return Array.from({ length: value.length }, (_, index) => value.charCodeAt(index).toString(16).padStart(4, "0")).join("");
}

describe.skipIf(!redisUrl)("Redis versioned session store", () => {
  it("matches versioned store semantics across independent Redis clients", async () => {
    const [a, b] = await Promise.all([connect(), connect()]);
    const namespace = `contract-${crypto.randomUUID()}`;
    namespaces.push({ client: a.client, namespace });
    const first: SessionStore<{ count?: number; tag?: string }> = createRedisSessionStore(a.client, namespace);
    const second: SessionStore<{ count?: number; tag?: string }> = createRedisSessionStore(b.client, namespace);
    const sid = "primary";
    expect(await first.commit({ kind: "create", next: { sid, data: { count: 1 }, ttlMs: 5_000 } })).toBe("applied");
    const loaded = await second.load(sid);
    expect(loaded?.data).toEqual({ count: 1 });
    (loaded!.data as { count?: number }).count = 99;
    expect((await first.load(sid))?.data).toEqual({ count: 1 });
    const ref = { sid, version: loaded!.version };
    expect(await first.commit({ kind: "update", expected: ref, data: { count: 2 }, ttlMs: 5_000 })).toBe("applied");
    expect(await second.commit({ kind: "update", expected: ref, data: { count: 3 }, ttlMs: 5_000 })).toBe("conflict");
    const updated = await second.load(sid);
    expect(updated?.data).toEqual({ count: 2 });
    expect(updated?.version).not.toBe(ref.version);
    expect(updated?.expiresAtMs).toBeGreaterThan(Date.now());
    expect(await first.commit({ kind: "rotate", expected: { sid, version: updated!.version }, next: { sid: "occupied", data: { tag: "kept" }, ttlMs: 5_000 } })).toBe("applied");
    const rotated = await first.load("occupied");
    expect(await second.commit({ kind: "rotate", expected: { sid: "occupied", version: rotated!.version }, next: { sid: "occupied", data: {}, ttlMs: 5_000 } })).toBe("conflict");
    expect(await second.load("occupied")).toEqual(rotated);
    expect(await first.commit({ kind: "revoke", expected: { sid: "occupied", version: rotated!.version } })).toBe("applied");
    expect(await second.load("occupied")).toBeUndefined();
    await expect(first.commit({ kind: "create", next: { sid: "expired", data: {}, ttlMs: 80 } })).resolves.toBe("applied");
    const expiring = await second.load("expired");
    await Bun.sleep(120);
    expect(await second.load("expired")).toBeUndefined();
    expect(await first.commit({ kind: "update", expected: { sid: "expired", version: expiring!.version }, data: { count: 8 }, ttlMs: 5_000 })).toBe("conflict");
  });

  it("fences concurrent same-version writers and rejects malformed or oversized records", async () => {
    const connection = await connect();
    const namespace = `validation-${crypto.randomUUID()}`;
    namespaces.push({ client: connection.client, namespace });
    const store = createRedisSessionStore<Record<string, unknown>>(connection.client, namespace);
    const sid = "race";
    await store.commit({ kind: "create", next: { sid, data: { value: 0 }, ttlMs: 5_000 } });
    const observed = await store.load(sid);
    const results = await Promise.all([
      store.commit({ kind: "update", expected: { sid, version: observed!.version }, data: { value: 1 }, ttlMs: 5_000 }),
      store.commit({ kind: "update", expected: { sid, version: observed!.version }, data: { value: 2 }, ttlMs: 5_000 }),
    ]);
    expect(results.sort()).toEqual(["applied", "conflict"]);
    await expect(store.commit({ kind: "create", next: { sid: "big", data: { value: "x".repeat(70_000) }, ttlMs: 5_000 } })).rejects.toThrow();
    await expect(store.commit({
      kind: "create",
      next: { sid: "unsafe-ttl", data: {}, ttlMs: Number.MAX_SAFE_INTEGER },
    })).rejects.toThrow(RangeError);
    await expect(store.load("x".repeat(1_025))).rejects.toThrow(TypeError);
    const badKey = `rossa:session:${encode(namespace)}:${encode("bad")}`;
    await connection.client.set(badKey, JSON.stringify({ version: 9, recordVersion: "v", data: {} }), "PX", 5_000);
    await expect(store.load("bad")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const malformedKey = `rossa:session:${encode(namespace)}:${encode("malformed")}`;
    await connection.client.set(malformedKey, "{not-json", "PX", 5_000);
    await expect(store.load("malformed")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const rootArrayKey = `rossa:session:${encode(namespace)}:${encode("root-array")}`;
    await store.commit({ kind: "create", next: { sid: "root-array", data: { value: 1 }, ttlMs: 5_000 } });
    const rootArraySnapshot = await store.load("root-array");
    const rootArrayRecord = JSON.parse((await connection.client.get(rootArrayKey))!) as Record<string, any>;
    rootArrayRecord.data = [];
    await connection.client.set(rootArrayKey, JSON.stringify(rootArrayRecord), "PX", 5_000);
    await expect(store.load("root-array")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    await expect(store.commit({
      kind: "update",
      expected: { sid: "root-array", version: rootArraySnapshot!.version },
      data: { value: 3 },
      ttlMs: 5_000,
    })).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const duplicateKey = `rossa:session:${encode(namespace)}:${encode("duplicate-data")}`;
    await store.commit({ kind: "create", next: { sid: "duplicate-data", data: { value: 2 }, ttlMs: 5_000 } });
    const duplicateSnapshot = await store.load("duplicate-data");
    const duplicateRecord = JSON.parse((await connection.client.get(duplicateKey))!) as Record<string, any>;
    const duplicateRaw = `{"version":1,"recordVersion":"${duplicateRecord.recordVersion}","data":${JSON.stringify(duplicateRecord.data)},"data":[]}`;
    await connection.client.set(duplicateKey, duplicateRaw, "PX", 5_000);
    await expect(store.load("duplicate-data")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    await expect(store.commit({
      kind: "update",
      expected: { sid: "duplicate-data", version: duplicateSnapshot!.version },
      data: { value: 4 },
      ttlMs: 5_000,
    })).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const duplicateObjectKey = `rossa:session:${encode(namespace)}:${encode("duplicate-object")}`;
    await store.commit({ kind: "create", next: { sid: "duplicate-object", data: { value: 2 }, ttlMs: 5_000 } });
    const duplicateObjectSnapshot = await store.load("duplicate-object");
    const duplicateObjectRecord = JSON.parse((await connection.client.get(duplicateObjectKey))!) as Record<string, any>;
    const duplicateObjectRaw = `{"version":1,"recordVersion":"${duplicateObjectRecord.recordVersion}","data":{"value":2},"data":{"value":2}}`;
    await connection.client.set(duplicateObjectKey, duplicateObjectRaw, "PX", 5_000);
    await expect(store.load("duplicate-object")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    await expect(store.commit({
      kind: "update",
      expected: { sid: "duplicate-object", version: duplicateObjectSnapshot!.version },
      data: { value: 5 },
      ttlMs: 5_000,
    })).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const nestedKey = `rossa:session:${encode(namespace)}:${encode("nested-forbidden")}`;
    await store.commit({ kind: "create", next: { sid: "nested-forbidden", data: { nested: { safe: true } }, ttlMs: 5_000 } });
    const nestedSnapshot = await store.load("nested-forbidden");
    const nestedRecord = JSON.parse((await connection.client.get(nestedKey))!) as Record<string, any>;
    nestedRecord.data.nested = JSON.parse('{"constructor":"forbidden"}');
    await connection.client.set(nestedKey, JSON.stringify(nestedRecord), "PX", 5_000);
    await expect(store.load("nested-forbidden")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    await expect(store.commit({
      kind: "rotate",
      expected: { sid: "nested-forbidden", version: nestedSnapshot!.version },
      next: { sid: "next", data: {}, ttlMs: 5_000 },
    })).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const oversizedKey = `rossa:session:${encode(namespace)}:${encode("oversized-record")}`;
    await store.commit({ kind: "create", next: { sid: "oversized-record", data: { value: "ok" }, ttlMs: 5_000 } });
    const oversizedSnapshot = await store.load("oversized-record");
    const oversizedRecord = JSON.parse((await connection.client.get(oversizedKey))!) as Record<string, any>;
    oversizedRecord.data.value = "x".repeat(70_000);
    await connection.client.set(oversizedKey, JSON.stringify(oversizedRecord), "PX", 5_000);
    await expect(store.commit({
      kind: "revoke",
      expected: { sid: "oversized-record", version: oversizedSnapshot!.version },
    })).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    const noExpiryKey = `rossa:session:${encode(namespace)}:${encode("no-expiry")}`;
    await connection.client.set(noExpiryKey, JSON.stringify({ version: 1, recordVersion: crypto.randomUUID(), data: {} }));
    await expect(store.load("no-expiry")).rejects.toMatchObject({ name: "AdapterBackendUnavailableError", capability: "session" });
    await expect(store.load(sid)).resolves.toBeDefined();
    await connection.client.del(
      badKey,
      malformedKey,
      rootArrayKey,
      duplicateKey,
      duplicateObjectKey,
      nestedKey,
      oversizedKey,
      noExpiryKey,
      `rossa:session:${encode(namespace)}:${encode(sid)}`,
    );
  });

  it("fails safely when configured Redis is unavailable", async () => {
    const connection = await connect();
    const namespace = `outage-${crypto.randomUUID()}`;
    const store = createRedisSessionStore<Record<string, unknown>>(connection.client, namespace);
    connection.close();
    await expect(store.load("unavailable")).rejects.toMatchObject({
      name: "AdapterBackendUnavailableError", capability: "session",
    });
    await expect(store.commit({ kind: "create", next: { sid: "unavailable", data: {}, ttlMs: 5_000 } }))
      .rejects.toBeInstanceOf(AdapterBackendUnavailableError);
  });

  it("shares rotation and revocation between independent Rossa processes", async () => {
    const namespace = `process-${crypto.randomUUID()}`;
    const cleanup = await connect();
    namespaces.push({ client: cleanup.client, namespace });
    const secret = crypto.randomUUID() + crypto.randomUUID();
    const launch = () => {
      const child = Bun.spawn(["bun", "run", "test/fixtures/redis-session-process.ts", redisUrl!, namespace, secret], {
        stdout: "pipe", stderr: "inherit",
      });
      children.push(child);
      return child.stdout.getReader();
    };
    const readerA = launch();
    const readerB = launch();
    const readLine = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
      let buffer = "";
      const decoder = new TextDecoder();
      while (!buffer.includes("\n")) {
        const next = await reader.read();
        if (next.done) throw new Error("Redis session process exited before readiness");
        buffer += decoder.decode(next.value, { stream: true });
      }
      return JSON.parse(buffer.slice(0, buffer.indexOf("\n"))) as { url: string };
    };
    const [a, b] = await Promise.all([readLine(readerA), readLine(readerB)]);
    const login = await fetch(`${a.url}/?action=login`);
    const loginBody = await login.text();
    expect(login.status, loginBody).toBe(200);
    const loginCookie = login.headers.get("set-cookie");
    expect(loginCookie).toBeTruthy();
    const oldCookie = loginCookie!.split(";")[0]!;
    const rotated = await fetch(`${a.url}/?action=rotate`, { headers: { cookie: oldCookie } });
    expect(rotated.status).toBe(200);
    const newCookie = rotated.headers.get("set-cookie")!.split(";")[0]!;
    expect(newCookie).not.toBe(oldCookie);
    expect(await (await fetch(`${b.url}/`, { headers: { cookie: oldCookie } })).json()).toEqual({ found: false });
    expect(await (await fetch(`${b.url}/`, { headers: { cookie: newCookie } })).json()).toEqual({ found: true, marker: "shared" });
    await fetch(`${b.url}/?action=revoke`, { headers: { cookie: newCookie } });
    expect(await (await fetch(`${a.url}/`, { headers: { cookie: newCookie } })).json()).toEqual({ found: false });
  }, 30_000);
});
