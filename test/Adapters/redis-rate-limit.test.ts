import { afterEach, describe, expect, it } from "bun:test";
import { createRedisClient } from "../../src/db";
import { AdapterBackendUnavailableError, createRedisRateLimitStore } from "../../src/adapters";

const redisUrl = process.env.REDIS_URL;
const connections: Awaited<ReturnType<typeof createRedisClient>>[] = [];

async function connect() {
  const connection = await createRedisClient(redisUrl, { autoReconnect: false });
  connections.push(connection);
  return connection;
}

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close();
});

describe.skipIf(!redisUrl)("Redis atomic rate-limit store", () => {
  it("returns sequential allowance, remaining count, and a stable reset time", async () => {
    const connection = await connect();
    const store = createRedisRateLimitStore(connection.client, `test-${crypto.randomUUID()}`);

    const first = await store.consume("sequential", 2, 5_000);
    const second = await store.consume("sequential", 2, 5_000);
    const third = await store.consume("sequential", 2, 5_000);

    expect(first).toMatchObject({ allowed: true, remaining: 1 });
    expect(second).toMatchObject({ allowed: true, remaining: 0 });
    expect(third).toMatchObject({ allowed: false, remaining: 0 });
    // Redis TIME plus PTTL is quantized to milliseconds, so adjacent script
    // calls can estimate the same absolute expiry one millisecond apart.
    expect(Math.abs(first.resetAtMs - second.resetAtMs)).toBeLessThanOrEqual(1);
    expect(Math.abs(second.resetAtMs - third.resetAtMs)).toBeLessThanOrEqual(1);
    expect(first.resetAtMs).toBeGreaterThan(Date.now());
  });

  it("allows exactly the limit across independent clients consuming concurrently", async () => {
    const [connectionA, connectionB] = await Promise.all([connect(), connect()]);
    const namespace = `concurrent-${crypto.randomUUID()}`;
    const stores = [
      createRedisRateLimitStore(connectionA.client, namespace),
      createRedisRateLimitStore(connectionB.client, namespace),
    ];
    const decisions = await Promise.all(Array.from({ length: 24 }, (_, index) =>
      stores[index % stores.length]!.consume("shared-key", 7, 5_000)));

    expect(decisions.filter((decision) => decision.allowed)).toHaveLength(7);
    expect(decisions.filter((decision) => !decision.allowed)).toHaveLength(17);
  });

  it("starts a fresh fixed window after expiry", async () => {
    const connection = await connect();
    const store = createRedisRateLimitStore(connection.client, `expiry-${crypto.randomUUID()}`);

    const first = await store.consume("short-window", 1, 120);
    expect(first.allowed).toBe(true);
    expect((await store.consume("short-window", 1, 120)).allowed).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 180));
    const renewed = await store.consume("short-window", 1, 120);
    expect(renewed).toMatchObject({ allowed: true, remaining: 0 });
    expect(renewed.resetAtMs).toBeGreaterThan(first.resetAtMs);
  });

  it("isolates namespaces and injectively encodes arbitrary UTF-16 keys", async () => {
    const connection = await connect();
    const namespace = `isolation-${crypto.randomUUID()}`;
    const firstNamespace = createRedisRateLimitStore(connection.client, namespace);
    const otherNamespace = createRedisRateLimitStore(connection.client, `${namespace}:other`);

    expect((await firstNamespace.consume("a:b", 1, 5_000)).allowed).toBe(true);
    expect((await firstNamespace.consume("a:b", 1, 5_000)).allowed).toBe(false);
    expect((await otherNamespace.consume("a:b", 1, 5_000)).allowed).toBe(true);
    expect((await firstNamespace.consume("a\u0000b", 1, 5_000)).allowed).toBe(true);
    expect((await firstNamespace.consume("a\uD800b", 1, 5_000)).allowed).toBe(true);
  });

  it("rejects backend failures with the rate-limit capability and original cause", async () => {
    const connection = await connect();
    const store = createRedisRateLimitStore(connection.client, `failure-${crypto.randomUUID()}`);
    connection.close();

    try {
      await store.consume("unavailable", 1, 1_000);
      throw new Error("Expected the disconnected Redis operation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(AdapterBackendUnavailableError);
      expect((error as AdapterBackendUnavailableError).capability).toBe("rate-limit");
      expect((error as AdapterBackendUnavailableError).cause).toBeDefined();
    }
  });

  it("rejects a malformed stored counter without mutating it or allowing a request", async () => {
    const connection = await connect();
    const namespace = `malformed-${crypto.randomUUID()}`;
    const store = createRedisRateLimitStore(connection.client, namespace);
    const encodeAsciiCodeUnits = (value: string) => Array.from(value, (character) =>
      character.charCodeAt(0).toString(16).padStart(4, "0")).join("");
    const redisKey = `rossa:rate-limit:${encodeAsciiCodeUnits(namespace)}:${encodeAsciiCodeUnits("bad-counter")}`;
    await connection.client.set(redisKey, "-1", "PX", 5_000);

    try {
      await expect(store.consume("bad-counter", 1, 5_000)).rejects.toBeInstanceOf(AdapterBackendUnavailableError);
      expect(await connection.client.get(redisKey)).toBe("-1");
    } finally {
      await connection.client.del(redisKey);
    }
  });

  it("rejects invalid arguments before issuing a Redis command", async () => {
    const connection = await connect();
    const store = createRedisRateLimitStore(connection.client);
    await expect(store.consume("", 1, 1_000)).rejects.toThrow(TypeError);
    await expect(store.consume("key", 0, 1_000)).rejects.toThrow(RangeError);
    await expect(store.consume("key", 1, Number.MAX_SAFE_INTEGER + 1)).rejects.toThrow(RangeError);
  });
});
