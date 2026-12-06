import { afterEach, describe, expect, it } from "bun:test";
import { Methods, route } from "../../src/router";
import type { ctx } from "../../src/http/ctx";
import { Rossa } from "../../src/core/rossa.core";
import { Req } from "../../src/http/req";
import { ipFilter } from "../../src/guard/ip.guard";
import { rateLimit } from "../../src/guard/rate.guard";
import { RateStore } from "../../src/guard/shared/rate-store";
import { makeContext, runGuard } from "../helpers";
import { security } from "../../src/guard/security.guard";
import type { SocketAddress } from "bun";

@route("/identity")
class Identity extends Methods {
  get({ req }: ctx) { return Response.json({ ip: req.ip, peerIP: req.peerIP }); }
}

const peer = (address: string): SocketAddress => ({ address, port: 1234, family: address.includes(":") ? "IPv6" : "IPv4" });
const policy = { trust: (address: string) => address === "10.0.0.1" || address === "10.0.0.2", maxHops: 2 };
const request = (xff: string) => new Request("http://localhost/", { headers: { "x-forwarded-for": xff } });
const resolved = (xff: string, socket: SocketAddress | null, hops = 2) =>
  new Req(request(xff), undefined, undefined, socket, { ...policy, maxHops: hops });

afterEach(() => RateStore.clear());

describe("proxy identity", () => {
  it("walks trusted hops, stops at an untrusted hop or the bound, and supports IPv6", () => {
    expect(resolved("2001:db8::5, 10.0.0.2", peer("10.0.0.1")).ip).toEqual(peer("2001:db8::5"));
    expect(resolved("198.51.100.1, 10.0.0.2", peer("10.0.0.1"), 1).ip?.address).toBe("10.0.0.2");
    expect(resolved("198.51.100.1, 203.0.113.1", peer("10.0.0.1")).ip?.address).toBe("203.0.113.1");
    expect(resolved("198.51.100.1", peer("203.0.113.1")).ip?.address).toBe("203.0.113.1");
    expect(resolved("invalid, 10.0.0.2", peer("10.0.0.1")).ip?.address).toBe("10.0.0.1");
    expect(resolved("198.51.100.1", null).ip).toBeNull();
  });
  it("keeps raw peer and uses the same resolver for live and simulated requests", () => {
    const incoming = request("198.51.100.4");
    const live = new Req(incoming, { requestIP: () => peer("10.0.0.1") } as any, undefined, undefined, policy);
    const simulated = new Req(incoming, undefined, undefined, peer("10.0.0.1"), policy);
    expect(live.ip).toEqual(simulated.ip);
    expect(live.peerIP).toEqual(peer("10.0.0.1"));
    expect(new Req(incoming).ip).toBeNull();
    expect(() => new Rossa({ trustProxy: { trust: () => true, maxHops: 0 } })).toThrow();
  });
  it("passes the explicit simulated peer through app.test", async () => {
    const app = new Rossa({ trustProxy: policy });
    app.register(Identity);
    const incoming = () => new Request("http://localhost/identity", { headers: { "x-forwarded-for": "198.51.100.4" } });
    const result = await (await app.test(incoming(), undefined, { peerIP: peer("10.0.0.1") })).json() as any;
    expect(result.ip.address).toBe("198.51.100.4");
    expect(result.peerIP.address).toBe("10.0.0.1");
    const detached = await (await app.test(incoming())).json() as any;
    expect(detached.ip).toBeNull();
  });
  it("applies the same policy on a bound listener and simulated peer", async () => {
    for (const trusted of [true, false]) {
      const app = new Rossa({ trustProxy: { trust: address => trusted && address === "127.0.0.1", maxHops: 1 } });
      app.register(Identity);
      const server = app.serve({ hostname: "127.0.0.1", port: 0, fn: () => {} });
      try {
        const headers = { "x-forwarded-for": "198.51.100.9" };
        const url = `http://127.0.0.1:${server.port}/identity`;
        const live = await (await fetch(url, { headers })).json() as any;
        expect(live.peerIP.address).toBe("127.0.0.1");
        expect(live.ip.address).toBe(trusted ? "198.51.100.9" : "127.0.0.1");
        expect(live.ip.port).toBe(live.peerIP.port);
        const simulated = await (await app.test(new Request(url, { headers }), undefined, { peerIP: live.peerIP })).json() as any;
        expect(simulated).toEqual(live);
      } finally {
        await server.stop(true);
      }
    }
  });
  it("gives clients distinct rate buckets and uses effective identity in ipFilter", async () => {
    const guard = rateLimit({ max: 1, windowMs: 60_000 });
    const run = (address: string) => {
      const r = request(address);
      const context = makeContext(r);
      const req = resolved(address, peer("10.0.0.1"));
      Object.defineProperty(context, "req", { value: req });
      return guard(context, () => new Response("ok"));
    };
    expect((await run("198.51.100.1")).status).toBe(200);
    expect((await run("198.51.100.2")).status).toBe(200);
    expect((await run("198.51.100.1")).status).toBe(429);
    const context = makeContext(request("198.51.100.1"), { server: { requestIP: () => peer("203.0.113.1") } });
    expect((await ipFilter({ whitelist: ["203.0.113.1"] })(context, () => new Response("ok"))).status).toBe(200);
    expect((await ipFilter()(context, () => new Response("ok"))).status).toBe(200);
  });
});

describe("security header and proxy identity contracts", () => {
  it("uses the three default headers, allows CSP and HSTS opt-ins, and supports removal", async () => {
    const defaults = await runGuard(
      security(),
      new Request("http://localhost/"),
    );

    expect(defaults.response.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(defaults.response.headers.get("x-content-type-options")).toBe(
      "nosniff",
    );
    expect(defaults.response.headers.get("x-frame-options")).toBe("DENY");
    expect(defaults.response.headers.has("content-security-policy")).toBe(false);
    expect(defaults.response.headers.has("strict-transport-security")).toBe(false);

    const configured = await runGuard(
      security({
        contentSecurityPolicy: "default-src 'self'",
        hsts: "max-age=31536000; includeSubDomains",
        xFrameOptions: false,
      }),
      new Request("http://localhost/"),
    );
    expect(configured.response.headers.get("content-security-policy")).toBe(
      "default-src 'self'",
    );
    expect(configured.response.headers.get("strict-transport-security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(configured.response.headers.has("x-frame-options")).toBe(false);
  });

  it("uses the Bun socket peer over a spoofed forwarded address", async () => {
    const request = new Request("http://localhost/", {
      headers: { "x-forwarded-for": "198.51.100.44" },
    });
    const context = makeContext(request, {
      server: { requestIP: () => ({ address: "203.0.113.9" }) },
    });

    const peerAllowed = await ipFilter({ whitelist: ["203.0.113.9"] })(
      context,
      () => new Response("peer allowed"),
    );
    expect(await peerAllowed.text()).toBe("peer allowed");

    const forwardedOnlyAllowed = await ipFilter({
      whitelist: ["198.51.100.44"],
    })(context, () => new Response("must not reach next"));
    expect(forwardedOnlyAllowed.status).toBe(403);
  });
});
