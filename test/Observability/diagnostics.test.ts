import { describe, expect, it } from "bun:test";
import { createGuard, createPlugin, Methods, PluginStartupError, Rossa, route, use } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const secret = "DIAGNOSTICS_SENTINEL_TOKEN_82ef0e";

const globalGuard = createGuard(async (_ctx, next) => next(), { id: "global-safe" })({
  ["apiKey"]: secret,
} as never, { message: secret });
const routeGuard = createGuard(async (_ctx, next) => next(), { id: "route-safe" })();

@use(routeGuard)
@route("/diagnostic/:item")
class DiagnosticController extends Methods {
  get({ res }: ctx): Response { return res.text("ok"); }
}

describe("application diagnostics", () => {
  it("returns isolated deterministic frozen snapshots with structural metadata only", () => {
    const plugin = createPlugin((_context, options: { token: string }) => {
      void options.token;
    }, { id: "plugin-safe" });
    const first = new Rossa();
    first.use(globalGuard);
    first.register(DiagnosticController);
    first.usePlugin(plugin({ token: secret }));
    const second = new Rossa();

    const snapshot = first.getDiagnostics();
    expect(snapshot).toEqual(first.getDiagnostics());
    expect(snapshot.routes).toEqual([{
      transport: "http",
      path: "/diagnostic/:item",
      methods: ["GET", "OPTIONS"],
      guards: { GET: ["route-safe"], OPTIONS: ["route-safe"] },
    }]);
    expect(snapshot.guards.global).toEqual(["global-safe"]);
    expect(snapshot.plugins).toEqual([{ id: "plugin-safe", dependencies: [], state: "registered" }]);
    expect(JSON.stringify(snapshot)).not.toContain(secret);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.routes)).toBe(true);
    expect(Object.isFrozen(snapshot.routes[0]!.guards.GET)).toBe(true);
    expect(second.getDiagnostics()).toEqual({ schemaVersion: 1, routes: [], guards: { global: [] }, plugins: [] });
    expect(first.httpRoutes).toHaveLength(1);
    expect(first.getDiagnostics()).toEqual(snapshot);
  });

  it("reports initialization failure and rollback/disposal states without exception details", async () => {
    const app = new Rossa()
      .usePlugin({ id: "completed", initialize() { return () => {}; } })
      .usePlugin({ id: "broken", initialize() { throw new Error(secret); } });
    await expect(app.start({ port: 0 })).rejects.toBeInstanceOf(PluginStartupError);
    expect(app.getDiagnostics().plugins).toEqual([
      { id: "completed", dependencies: [], state: "disposed" },
      { id: "broken", dependencies: [], state: "failed" },
    ]);
    expect(JSON.stringify(app.getDiagnostics())).not.toContain(secret);
    await expect(app.start({ port: 0 })).rejects.toThrow("only be started once");
    expect(app.getDiagnostics().plugins[1]?.state).toBe("failed");
  });

  it("reports a plugin as starting while its initializer is pending", async () => {
    let release!: () => void;
    let entered!: () => void;
    const enteredInitialization = new Promise<void>((resolve) => { entered = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const app = new Rossa().usePlugin({ id: "pending", async initialize() {
      entered();
      await gate;
    } });
    const startup = app.start({ hostname: "127.0.0.1", port: 0 });
    await enteredInitialization;
    expect(app.getDiagnostics().plugins[0]?.state).toBe("starting");
    release();
    const server = await startup;
    expect(app.getDiagnostics().plugins[0]?.state).toBe("ready");
    await app.lifecycle.shutdown();
    await server.stop(true);
  });

  it("reports ready plugins as disposed after normal shutdown", async () => {
    const app = new Rossa().usePlugin({ id: "normal", initialize() {} });
    const server = await app.start({ hostname: "127.0.0.1", port: 0 });
    try {
      expect(app.getDiagnostics().plugins[0]?.state).toBe("ready");
      await app.lifecycle.shutdown();
      expect(app.getDiagnostics().plugins[0]?.state).toBe("disposed");
    } finally {
      await server.stop(true);
    }
  });
});
