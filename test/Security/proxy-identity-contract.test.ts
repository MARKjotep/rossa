import { describe, expect, it } from "bun:test";
import { security } from "../../src/guard/security.guard";
import { ipFilter } from "../../src/guard/ip.guard";
import { makeContext, runGuard } from "../helpers";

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
