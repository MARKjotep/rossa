import { describe, expect, it } from "bun:test";
import { Rossa } from "../../src/core/rossa.core";
import { rateLimit } from "../../src/guard/rate.guard";
import { Methods, route } from "../../src/router";
import type { AtomicRateLimitStore } from "../../src/adapters";

@route("/shared-topology")
class SharedTopology extends Methods {
  get() { return new Response("ok"); }
}

describe("shared rate-limit listener topology", () => {
  it("shares one fixed window across listeners and separates effective identities", async () => {
    // Synchronous map mutation before returning makes this an atomic in-process fixture.
    const windows = new Map<string, { count: number; resetAtMs: number }>();
    const store: AtomicRateLimitStore = {
      async consume(key, limit, windowMs) {
        const now = Date.now();
        let window = windows.get(key);
        if (!window || window.resetAtMs <= now) {
          window = { count: 0, resetAtMs: now + windowMs };
          windows.set(key, window);
        }
        window.count++;
        return { allowed: window.count <= limit, remaining: Math.max(0, limit - window.count), resetAtMs: window.resetAtMs };
      },
    };
    const servers = [0, 1].map(() => {
      const app = new Rossa({ trustProxy: { trust: address => address === "127.0.0.1", maxHops: 1 } });
      app.use(rateLimit({ max: 2, windowMs: 60_000, store }));
      app.register(SharedTopology);
      return app.serve({ hostname: "127.0.0.1", port: 0, fn: () => {} });
    });
    const send = (index: number, address: string, query = "") => fetch(
      `http://127.0.0.1:${servers[index]!.port}/shared-topology${query}`,
      { headers: { "x-forwarded-for": address } },
    );
    try {
      expect((await send(0, "198.51.100.1")).status).toBe(200);
      expect((await send(1, "198.51.100.1", "?ignored=1")).status).toBe(200);
      expect((await send(0, "198.51.100.1")).status).toBe(429);
      expect((await send(1, "198.51.100.2")).status).toBe(200);
      expect((await send(0, "198.51.100.2")).status).toBe(200);
      expect((await send(1, "198.51.100.2")).status).toBe(429);
      expect([...windows.keys()].sort()).toEqual([
        "rate_198.51.100.1_GET_/shared-topology", "rate_198.51.100.2_GET_/shared-topology",
      ]);
    } finally {
      await Promise.all(servers.map(server => server.stop(true)));
    }
  });
});
