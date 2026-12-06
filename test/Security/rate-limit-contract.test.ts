import { afterEach, describe, expect, it } from "bun:test";
import { RateStore, checkRateLimit, sweepExpiredRateLimits } from "../../src/guard/shared/rate-store";
import { rateLimit } from "../../src/guard/rate.guard";
import { createRedisClient } from "../../src/db";
import { AdapterBackendUnavailableError, createRedisRateLimitStore } from "../../src/adapters";
import { makeContext, runGuard as runGuardWithContext } from "../helpers";

// These guard tests model the address as a direct transport peer.
const runGuard: typeof runGuardWithContext = (guard, request, context) =>
  runGuardWithContext(guard, request, context ?? makeContext(request, {
    server: { requestIP: () => ({ address: request.headers.get("x-forwarded-for") ?? "127.0.0.1", port: 1234, family: "IPv4" }) },
  }));

const redisUrl = process.env.REDIS_URL;
const redisConnections: Awaited<ReturnType<typeof createRedisClient>>[] = [];

afterEach(() => {
  RateStore.clear();
  for (const connection of redisConnections.splice(0)) connection.close();
});

async function connectRedis() {
  const connection = await createRedisClient(redisUrl, { autoReconnect: false });
  redisConnections.push(connection);
  return connection;
}

describe("rate-limit contracts", () => {
  it("allows exactly the configured count under concurrent attempts", async () => {
    const limit = 37;
    const guard = rateLimit({ max: limit, windowMs: 60_000 });
    const attempts = await Promise.all(
      Array.from({ length: 200 }, () =>
        runGuard(
          guard,
          new Request("http://localhost/concurrent", {
            headers: { "x-forwarded-for": "198.51.100.21" },
          }),
        ),
      ),
    );

    expect(attempts.filter(({ response }) => response.status === 200)).toHaveLength(limit);
    expect(attempts.filter(({ response }) => response.status === 429)).toHaveLength(200 - limit);
    expect(attempts.every(({ nextCalls }) => nextCalls === 1 || nextCalls === 0)).toBe(true);
    expect(attempts.filter(({ response }) => response.status === 200).every(({ nextCalls }) => nextCalls === 1)).toBe(true);
    expect(attempts.filter(({ response }) => response.status === 429).every(({ nextCalls }) => nextCalls === 0)).toBe(true);
  });

  it("separates keys by peer, method, and pathname", async () => {
    const guard = rateLimit({ max: 1, windowMs: 60_000 });
    const request = (url: string, method = "GET", peer = "198.51.100.22") =>
      new Request(url, { method, headers: { "x-forwarded-for": peer } });

    expect((await runGuard(guard, request("http://localhost/a"))).response.status).toBe(200);
    expect((await runGuard(guard, request("http://localhost/a"))).response.status).toBe(429);
    expect((await runGuard(guard, request("http://localhost/b"))).response.status).toBe(200);
    expect((await runGuard(guard, request("http://localhost/a", "POST"))).response.status).toBe(200);
    expect((await runGuard(guard, request("http://localhost/a", "GET", "198.51.100.23"))).response.status).toBe(200);
  });

  it("keys by the Bun socket peer even when forwarding headers are spoofed", async () => {
    const guard = rateLimit({ max: 1, windowMs: 60_000 });
    const contextFor = (forwarded: string) =>
      makeContext(
        new Request("http://localhost/socket-peer", {
          headers: { "x-forwarded-for": forwarded },
        }),
        { server: { requestIP: () => ({ address: "203.0.113.31" }) } },
      );

    const first = await guard(contextFor("198.51.100.1"), () => new Response("ok"));
    const second = await guard(contextFor("198.51.100.2"), () => new Response("must not pass"));
    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });

  it("sweeps expired records while retaining active windows", () => {
    const now = Date.now();
    RateStore.set("expired-contract", { count: 1, reset: now - 1 });
    RateStore.set("active-contract", { count: 1, reset: now + 60_000 });

    sweepExpiredRateLimits(now);

    expect(RateStore.has("expired-contract")).toBe(false);
    expect(RateStore.has("active-contract")).toBe(true);
  });

  it("keeps the store at its hard maximum and evicts the oldest key", () => {
    const previous = [...RateStore.entries()];
    const maximum = 100_000;
    const now = Date.now();
    try {
      RateStore.clear();
      for (let index = 0; index < maximum; index += 1) {
        RateStore.set(`capacity-${index}`, { count: 1, reset: now + 120_000 });
      }

      checkRateLimit("capacity-new", 1, 60_000);

      expect(RateStore.size).toBe(maximum);
      expect(RateStore.has("capacity-0")).toBe(false);
      expect(RateStore.has(`capacity-${maximum - 1}`)).toBe(true);
      expect(RateStore.has("capacity-new")).toBe(true);
    } finally {
      RateStore.clear();
      for (const [key, value] of previous) RateStore.set(key, value);
    }
  });

  it("returns the 429 error and retry headers without running downstream work", async () => {
    const guard = rateLimit({ max: 1, windowMs: 10_000 });
    const request = () => new Request("http://localhost/denied", {
      headers: { "x-forwarded-for": "198.51.100.24" },
    });
    await runGuard(guard, request());
    const { response, nextCalls } = await runGuard(guard, request());
    const retryAfter = Number(response.headers.get("retry-after"));

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ success: false, error: "Too Many Requests" });
    expect(response.headers.get("x-ratelimit-limit")).toBe("1");
    expect(response.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(response.headers.get("x-ratelimit-reset")).toMatch(/^\d+$/);
    expect(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 10).toBe(true);
    expect(nextCalls).toBe(0);
  });

  it("uses one shared-store decision for the matching peer, method, and pathname", async () => {
    const calls: Array<[string, number, number]> = [];
    const store = {
      async consume(key: string, limit: number, windowMs: number) {
        calls.push([key, limit, windowMs]);
        return { allowed: false, remaining: 0, resetAtMs: 1_900_000_000_000 };
      },
    };
    const guard = rateLimit({ max: 3, windowMs: 12_000, store });
    const { response, nextCalls } = await runGuard(
      guard,
      new Request("http://localhost/shared?query=ignored", {
        headers: { "x-forwarded-for": "198.51.100.26" },
      }),
    );

    expect(calls).toEqual([["rate_198.51.100.26_GET_/shared", 3, 12_000]]);
    expect(response.status).toBe(429);
    expect(response.headers.get("x-ratelimit-limit")).toBe("3");
    expect(response.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(response.headers.get("x-ratelimit-reset")).toBe("1900000000");
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(nextCalls).toBe(0);
  });

  it("propagates a configured shared-store failure before downstream work", async () => {
    const failure = new Error("shared store unavailable");
    let nextCalls = 0;
    const guard = rateLimit({
      store: { async consume() { throw failure; } },
    });

    await expect(guard(
      makeContext(new Request("http://localhost/shared-failure")),
      () => {
        nextCalls += 1;
        return new Response("unexpected");
      },
    )).rejects.toBe(failure);
    expect(nextCalls).toBe(0);
  });

  it("does not swallow downstream failures", async () => {
    const failure = new Error("downstream failed");
    const guard = rateLimit({ max: 1 });
    await expect(
      guard(
        makeContext(new Request("http://localhost/failure", {
          headers: { "x-forwarded-for": "198.51.100.25" },
        })),
        () => { throw failure; },
      ),
    ).rejects.toBe(failure);
  });
});

describe.skipIf(!redisUrl)("Redis-backed rate-limit guard", () => {
  it("enforces one shared limit across guards with independent Redis clients", async () => {
    const [connectionA, connectionB] = await Promise.all([connectRedis(), connectRedis()]);
    const namespace = `guard-concurrent-${crypto.randomUUID()}`;
    const guards = [connectionA, connectionB].map((connection) => rateLimit({
      max: 7,
      windowMs: 5_000,
      store: createRedisRateLimitStore(connection.client, namespace),
    }));
    const attempts = await Promise.all(Array.from({ length: 24 }, (_, index) =>
      runGuard(
        guards[index % guards.length]!,
        new Request("http://localhost/shared-guard", {
          headers: { "x-forwarded-for": "198.51.100.41" },
        }),
      )));

    expect(attempts.filter(({ response }) => response.status === 200)).toHaveLength(7);
    const denied = attempts.filter(({ response }) => response.status === 429);
    expect(denied).toHaveLength(17);
    expect(attempts.filter(({ response }) => response.status === 200).every(({ nextCalls }) => nextCalls === 1)).toBe(true);
    expect(denied.every(({ nextCalls }) => nextCalls === 0)).toBe(true);
    expect(denied.every(({ response }) => response.headers.get("x-ratelimit-limit") === "7")).toBe(true);
    expect(denied.every(({ response }) => response.headers.get("x-ratelimit-remaining") === "0")).toBe(true);
    expect(denied.every(({ response }) => /^\d+$/.test(response.headers.get("x-ratelimit-reset") ?? ""))).toBe(true);
    expect(denied.every(({ response }) => {
      const retryAfter = Number(response.headers.get("retry-after"));
      return Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 5;
    })).toBe(true);
  });

  it("starts a fresh guard window after the Redis TTL expires", async () => {
    const connection = await connectRedis();
    const guard = rateLimit({
      max: 1,
      windowMs: 120,
      store: createRedisRateLimitStore(connection.client, `guard-expiry-${crypto.randomUUID()}`),
    });
    const request = () => new Request("http://localhost/shared-expiry", {
      headers: { "x-forwarded-for": "198.51.100.42" },
    });

    expect((await runGuard(guard, request())).response.status).toBe(200);
    expect((await runGuard(guard, request())).response.status).toBe(429);
    await new Promise((resolve) => setTimeout(resolve, 180));
    expect((await runGuard(guard, request())).response.status).toBe(200);
  });

  it("does not fall back to local counters when the configured Redis client is closed", async () => {
    const connection = await connectRedis();
    const guard = rateLimit({
      store: createRedisRateLimitStore(connection.client, `guard-failure-${crypto.randomUUID()}`),
    });
    connection.close();
    let nextCalls = 0;

    await expect(guard(
      makeContext(new Request("http://localhost/shared-failure")),
      () => {
        nextCalls += 1;
        return new Response("unexpected");
      },
    )).rejects.toBeInstanceOf(AdapterBackendUnavailableError);
    expect(nextCalls).toBe(0);
  });
});
