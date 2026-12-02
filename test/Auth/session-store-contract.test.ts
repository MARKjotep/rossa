import { afterAll, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import type { SessionStore } from "../../src/auth/session/session-store";
import { SqliteSessionStore } from "../../examples/login/sqlite-session-store";
import { MemorySessionAuth } from "./in-memory-session-auth";

type Data = { count?: number; tag?: string };

const directory = mkdtempSync(join(tmpdir(), "rossa-session-store-contract-"));
const db1 = new SQL(`sqlite://${join(directory, "sessions.sqlite")}`, { max: 1 });
const db2 = new SQL(`sqlite://${join(directory, "sessions.sqlite")}`, { max: 1 });
const memory = new MemorySessionAuth({}, "memory-conformance-secret").store as SessionStore<Data>;
const sqlite1 = new SqliteSessionStore<Data>(db1);
const sqlite2 = new SqliteSessionStore<Data>(db2);
await sqlite1.init();

afterAll(async () => {
  await Promise.all([db1.close(), db2.close()]);
  rmSync(directory, { recursive: true, force: true });
});

function barrier(parties: number): () => Promise<void> {
  let arrived = 0;
  let release!: () => void;
  const open = new Promise<void>((resolve) => { release = resolve; });
  return async () => {
    arrived++;
    if (arrived === parties) release();
    await open;
  };
}

describe("versioned session store conformance", () => {
  for (const [name, first, second] of [
    ["memory", memory, memory],
    ["SQLite with separate connections", sqlite1, sqlite2],
  ] as const) {
    it(`${name}: insert, detached loads, versioned update, revoke, expiry, and collision rollback`, async () => {
      const sid = `${name}-primary`;
      expect(await first.commit({ kind: "create", next: { sid, data: { count: 1 }, ttlMs: 60_000 } })).toBe("applied");
      const loaded = await second.load(sid);
      expect(loaded?.data).toEqual({ count: 1 });
      expect(loaded?.version).toBeTruthy();
      expect(loaded!.expiresAtMs).toBeGreaterThan(Date.now());
      (loaded!.data as Data).count = 999;
      expect((await first.load(sid))?.data).toEqual({ count: 1 });

      const ref = { sid, version: (await second.load(sid))!.version };
      expect(await first.commit({ kind: "update", expected: ref, data: { count: 2 }, ttlMs: 60_000 })).toBe("applied");
      const updated = await second.load(sid);
      expect(updated?.data).toEqual({ count: 2 });
      expect(updated?.version).not.toBe(ref.version);
      expect(await second.commit({ kind: "update", expected: ref, data: { count: 3 }, ttlMs: 60_000 })).toBe("conflict");
      expect((await first.load(sid))?.data).toEqual({ count: 2 });

      const collisionSid = `${name}-occupied`;
      expect(await first.commit({ kind: "create", next: { sid: collisionSid, data: { tag: "kept" }, ttlMs: 60_000 } })).toBe("applied");
      const beforeRotate = await first.load(sid);
      expect(await second.commit({ kind: "rotate", expected: { sid, version: beforeRotate!.version }, next: { sid: collisionSid, data: { count: 4 }, ttlMs: 60_000 } })).toBe("conflict");
      expect((await first.load(sid))?.data).toEqual({ count: 2 });
      expect((await second.load(collisionSid))?.data).toEqual({ tag: "kept" });

      const expireSid = `${name}-expire`;
      expect(await first.commit({ kind: "create", next: { sid: expireSid, data: { count: 7 }, ttlMs: 100 } })).toBe("applied");
      const expiring = await first.load(expireSid);
      const expireRef = { sid: expireSid, version: expiring!.version };
      const oldNow = Date.now;
      const atExpiry = expiring!.expiresAtMs;
      try {
        Date.now = () => atExpiry;
        expect(await second.load(expireSid)).toBeUndefined();
        expect(await second.commit({ kind: "update", expected: expireRef, data: { count: 8 }, ttlMs: 60_000 })).toBe("conflict");
      } finally {
        Date.now = oldNow;
      }
      const last = await first.load(sid);
      expect(await second.commit({ kind: "revoke", expected: { sid, version: last!.version } })).toBe("applied");
      expect(await first.load(sid)).toBeUndefined();
    });

    it(`${name}: simultaneous commits from one observed version have exactly one winner`, async () => {
      const sid = `${name}-race`;
      expect(await first.commit({ kind: "create", next: { sid, data: { count: 0 }, ttlMs: 60_000 } })).toBe("applied");
      const observed = await second.load(sid);
      const meet = barrier(2);
      const results = await Promise.all([
        (async () => { await meet(); return first.commit({ kind: "update", expected: { sid, version: observed!.version }, data: { count: 1 }, ttlMs: 60_000 }); })(),
        (async () => { await meet(); return second.commit({ kind: "update", expected: { sid, version: observed!.version }, data: { count: 2 }, ttlMs: 60_000 }); })(),
      ]);
      expect(results.sort()).toEqual(["applied", "conflict"]);
      const finalCount = (await first.load(sid))?.data.count;
      expect(finalCount === 1 || finalCount === 2).toBe(true);
    });
  }
});
