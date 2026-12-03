import { afterEach, describe, expect, it } from "bun:test";
import { createGuard, Methods, Rossa, route, use } from "../../../src/index";
import type { ctx } from "../../../src/http/ctx";
import { getFreePort } from "../../helpers";

const servers: Bun.Server<any>[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) await server.stop(true);
});

const trace: string[] = [];
const outer = createGuard(async (_ctx, next) => {
  trace.push("outer:enter");
  const response = await next();
  trace.push("outer:exit");
  return response;
})();
const inner = createGuard(async (_ctx, next) => {
  trace.push("inner");
  return next();
})();
const reject = createGuard(async ({ res }) => {
  trace.push("reject");
  return res.status(403).text("blocked");
})();

@route("/trace")
@use(inner)
class TraceRoute extends Methods {
  get({ res }: ctx): Response {
    trace.push("handler");
    return res.text("ok");
  }
}

@route("/blocked")
@use(reject)
class BlockedRoute extends Methods {
  get({ res }: ctx): Response {
    trace.push("unexpected-handler");
    return res.text("unexpected");
  }
}

describe("release behavior over a real HTTP listener", () => {
  it("preserves guard ordering, wrapping, short circuits, and routing failures on the wire", async () => {
    trace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(outer);
    app.register(TraceRoute, BlockedRoute);
    const server = await app.start({ hostname: "127.0.0.1", port: await getFreePort() });
    servers.push(server);
    const base = `http://127.0.0.1:${server.port}`;

    const ok = await fetch(`${base}/trace`);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("ok");
    expect(trace).toEqual(["outer:enter", "inner", "handler", "outer:exit"]);

    trace.length = 0;
    const forbidden = await fetch(`${base}/blocked`);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).toBe("blocked");
    expect(trace).toEqual(["outer:enter", "reject", "outer:exit"]);

    trace.length = 0;
    const missing = await fetch(`${base}/not-registered`);
    expect(missing.status).toBe(404);
    expect(trace).toEqual(["outer:enter", "outer:exit"]);

    await app.lifecycle.shutdown({ timeoutMs: 500 });
    expect(app.lifecycle.state).toBe("stopped");
    await expect(fetch(`${base}/trace`)).rejects.toThrow();
  });
});
