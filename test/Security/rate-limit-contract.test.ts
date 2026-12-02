import { afterEach, describe, expect, it } from "bun:test";
import { RateStore, checkRateLimit, sweepExpiredRateLimits } from "../../src/guard/shared/rate-store";
import { rateLimit } from "../../src/guard/rate.guard";
import { makeContext, runGuard } from "../helpers";

afterEach(() => RateStore.clear());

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
