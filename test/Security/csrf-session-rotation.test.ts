import { describe, expect, it } from "bun:test";
import { csrf, type CsrfTokenRecord, type CsrfTokenStore } from "../../src/guard/csrf.guard";
import { makeContext, runGuard } from "../helpers";

function setup(mode: "header" | "double-submit" = "header") {
  const records = new Map<string, CsrfTokenRecord>();
  const store: CsrfTokenStore = {
    async rotate(scope, record) { records.set(scope, record); },
    async get(scope) { return records.get(scope); },
  };
  // The test header simulates a scope already authenticated by application middleware.
  const options = { store, mode, ttlMs: 60_000, cookieName: "xsrf", scope: (ctx: ReturnType<typeof makeContext>) => ctx.req.headers.get("test-session") };
  return { records, store, a: csrf.session(options), b: csrf.session(options) };
}
function context(scope?: string) {
  return makeContext(new Request("http://localhost/token", { headers: scope ? { "test-session": scope } : {} }));
}
function request(token: string, scope = "a", body = false) {
  return new Request("http://localhost/", { method: "POST", headers: {
    "test-session": scope, cookie: `xsrf=${token}`, ...(body ? { "content-type": "application/json" } : { "x-csrf-token": token }),
  }, ...(body ? { body: JSON.stringify({ csrf_token: token }) } : {}) });
}

describe("session-bound CSRF", () => {
  for (const mode of ["header", "double-submit"] as const) {
    it(`validates across instances and revokes on rotation (${mode})`, async () => {
      const { a, b } = setup(mode);
      const old = await a.issue(context("a"));
      expect((await runGuard(b.guard(), request(old.token, "a", mode === "double-submit"))).nextCalls).toBe(1);
      const current = await b.issue(context("a"));
      expect((await runGuard(a.guard(), request(old.token, "a", mode === "double-submit"))).response.status).toBe(403);
      expect((await runGuard(a.guard(), request(current.token, "a", mode === "double-submit"))).nextCalls).toBe(1);
      expect((await runGuard(a.guard(), request(current.token, "b", mode === "double-submit"))).nextCalls).toBe(0);
    });
  }
  it("rejects missing scope, expired records and lookup errors", async () => {
    const { a, records, store } = setup();
    const issued = await a.issue(context("a"));
    const missing = new Request("http://localhost/", { method: "POST", headers: { cookie: `xsrf=${issued.token}`, "x-csrf-token": issued.token } });
    expect((await runGuard(a.guard(), missing)).nextCalls).toBe(0);
    records.get("a")!.expiresAt = Date.now() - 1;
    expect((await runGuard(a.guard(), request(issued.token))).response.status).toBe(403);
    store.get = async () => { throw new Error("offline"); };
    expect((await runGuard(a.guard(), request(issued.token))).response.status).toBe(403);
  });
  it("does not set a cookie on failed issuance", async () => {
    const { a, store } = setup();
    const ctx = context("a");
    store.rotate = async () => { throw new Error("offline"); };
    await expect(a.issue(ctx)).rejects.toThrow();
    expect(ctx.res.text("ok").headers.get("set-cookie")).toBeNull();
    await expect(a.issue(context())).rejects.toThrow();
  });
  it("accepts only the durable current value after concurrent rotation", async () => {
    const { a, b } = setup();
    const tokens = await Promise.all([a.issue(context("a")), b.issue(context("a"))]);
    const results = await Promise.all(tokens.map(t => runGuard(a.guard(), request(t.token))));
    expect(results.map(r => r.nextCalls).sort()).toEqual([0, 1]);
  });
  it("retains the body cap and rejects mismatched supplied headers", async () => {
    const { a } = setup("double-submit");
    const token = (await a.issue(context("a"))).token;
    expect((await runGuard(a.guard(undefined, { maxSize: 10 }), request(token, "a", true))).response.status).toBe(413);
    const bad = new Request("http://localhost/", { method: "POST", headers: { "test-session": "a", cookie: `xsrf=${token}`, "content-type": "application/json", "x-csrf-token": "wrong" }, body: JSON.stringify({ csrf_token: token }) });
    expect((await runGuard(a.guard(), bad)).response.status).toBe(403);
  });
});
