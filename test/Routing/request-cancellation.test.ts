import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import type { Res } from "../../src/http/res";
import { getFreePort } from "../helpers";

let calls = 0;
let entered: (() => void) | undefined;
@route("/cancel-contract")
class CancellationController extends Methods {
  async get(context: ctx): Promise<Response> {
    calls++;
    const mode = new URL(context.req.request.url).searchParams.get("mode");
    if (mode === "unrelated") throw new DOMException("unrelated", "AbortError");
    if (mode === "reason") {
      const controller = context.req.request.signal;
      await new Promise<void>((resolve) => controller.addEventListener("abort", () => resolve(), { once: true }));
      throw controller.reason;
    }
    if (mode === "live") {
      entered?.();
      await new Promise<void>((resolve) => context.req.request.signal.addEventListener("abort", () => resolve(), { once: true }));
      throw context.req.request.signal.reason;
    }
    return new Response("ok");
  }
}
class TestApp extends Rossa {
  errors = 0;
  protected override errorHandler(res: Res, error: unknown) {
    this.errors++;
    return super.errorHandler(res, error);
  }
}

describe("request cancellation", () => {
  it("does not dispatch a pre-aborted request", async () => {
    calls = 0;
    const app = new TestApp(); app.register(CancellationController);
    const controller = new AbortController(); controller.abort();
    const response = await app.test(new Request("http://localhost/cancel-contract", { signal: controller.signal }));
    expect(response.status).toBe(499);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("");
    expect(calls).toBe(0); expect(app.errors).toBe(0);
  });
  it("classifies an escaped signal reason but retains unrelated error hooks", async () => {
    const app = new TestApp(); app.register(CancellationController);
    const controller = new AbortController();
    const pending = app.test(new Request("http://localhost/cancel-contract?mode=reason", { signal: controller.signal }));
    controller.abort(new Error("cancelled"));
    expect((await pending).status).toBe(499);
    expect(app.errors).toBe(0);
    expect((await app.test(new Request("http://localhost/cancel-contract?mode=unrelated"))).status).toBe(500);
    expect(app.errors).toBe(1);
  });
  it("releases live request admission after disconnect and records cancellation", async () => {
    const events: any[] = [];
    const app = new TestApp({ observability: { sink: (event) => { events.push(event); } } });
    app.register(CancellationController);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort(), maxConcurrentRequests: 1 });
    try {
      const ready = new Promise<void>((resolve) => { entered = resolve; });
      const controller = new AbortController();
      const request = fetch(`${server.url}cancel-contract?mode=live`, { signal: controller.signal }).catch(() => undefined);
      await ready; controller.abort(); await request;
      for (let i = 0; i < 100 && !events.length; i++) await Bun.sleep(10);
      expect(events.filter((event) => event.type === "http.request.outcome").map((event) => event.outcome)).toEqual(["cancelled"]);
      expect(app.errors).toBe(0);
      expect((await fetch(`${server.url}cancel-contract`)).status).toBe(200);
    } finally { entered = undefined; await server.stop(true); }
  });
});
