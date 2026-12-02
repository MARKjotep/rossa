import { afterEach, describe, expect, it } from "bun:test";
import { createServiceToken, McpController, McpServer, Methods, PluginCleanupError, PluginStartupError, Rossa, createGuard, mcp, route } from "../../src/index";
import type { RossaServiceToken } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

// @ts-expect-error Consumers must obtain opaque identity tokens from the helper.
const forgedServiceToken: RossaServiceToken<string> = { description: "forged" };
void forgedServiceToken;

const servers: Bun.Server<any>[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) await server.stop(true);
});

const service = createServiceToken<{ label: string }>("test service");
@route("/plugin")
class PluginController extends Methods {
  get({ res }: ctx): Response { return res.text("plugin"); }
}

@mcp("/plugin-mcp")
class PluginMcpController extends McpController {
  build(server: McpServer) {
    server.registerTool("plugin-added-tool", { description: "Added through a plugin" }, async () => ({
      content: [{ type: "text", text: "plugin-mcp" }],
    }));
  }
}

describe("Rossa plugin lifecycle", () => {
  it("initializes in stable dependency order, provides per-app services and contributes routes/guards", async () => {
    const trace: string[] = [];
    const guard = createGuard(async (_ctx, next) => {
      trace.push("guard");
      return next();
    })();
    const definePlugins = (app: Rossa, label: string) => app
      .registerPlugin({ id: "dependent", dependencies: ["base"], initialize(context) {
        trace.push(`${label}:dependent:${context.require(service).label}`);
        context.registerController(PluginController);
        context.useGuard(guard);
        return () => { trace.push(`${label}:dispose-dependent`); };
      } })
      .registerPlugin({ id: "independent", initialize() { trace.push(`${label}:independent`); } })
      .registerPlugin({ id: "base", initialize(context) {
        trace.push(`${label}:base`);
        context.provide(service, { label });
        return () => { trace.push(`${label}:dispose-base`); };
      } });

    const a = definePlugins(new Rossa({ Encoding: "none" }), "a");
    const b = definePlugins(new Rossa({ Encoding: "none" }), "b");
    const serverA = await a.start({ hostname: "127.0.0.1", port: 0 });
    const serverB = await b.start({ hostname: "127.0.0.1", port: 0 });
    servers.push(serverA, serverB);
    expect(await (await fetch(`http://127.0.0.1:${serverA.port}/plugin`)).text()).toBe("plugin");
    expect(await (await fetch(`http://127.0.0.1:${serverB.port}/plugin`)).text()).toBe("plugin");
    expect(trace.slice(0, 6)).toEqual([
      "a:independent", "a:base", "a:dependent:a", "b:independent", "b:base", "b:dependent:b",
    ]);
    expect(trace.filter((entry) => entry === "guard")).toHaveLength(2);
    await a.lifecycle.shutdown();
    await b.lifecycle.shutdown();
    expect(trace.slice(-4)).toEqual(["a:dispose-dependent", "a:dispose-base", "b:dispose-dependent", "b:dispose-base"]);
  });

  it("preflights the complete graph before running any initializer", async () => {
    let initialized = false;
    const app = new Rossa();
    app.registerPlugin({ id: "first", initialize() { initialized = true; } });
    app.registerPlugin({ id: "bad", dependencies: ["missing"], initialize() {} });
    await expect(app.start({ port: 0 })).rejects.toBeInstanceOf(PluginStartupError);
    expect(initialized).toBe(false);
    expect(app.lifecycle.state).toBe("starting");
    await expect(app.start({ port: 0 })).rejects.toThrow("only be started once");
  });

  it("rejects duplicate IDs, duplicate dependencies, self-dependencies and cycles before initialization", async () => {
    const duplicateId = new Rossa();
    duplicateId.registerPlugin({ id: "same", initialize() {} });
    expect(() => duplicateId.registerPlugin({ id: "same", initialize() {} })).toThrow("Duplicate Rossa plugin id");

    for (const definitions of [
      [
        { id: "first", dependencies: ["base", "base"] },
        { id: "base" },
      ],
      [{ id: "self", dependencies: ["self"] }],
      [
        { id: "first", dependencies: ["second"] },
        { id: "second", dependencies: ["first"] },
      ],
    ]) {
      let initialized = false;
      const app = new Rossa();
      for (const definition of definitions) {
        app.registerPlugin({ ...definition, initialize() { initialized = true; } });
      }
      await expect(app.start({ port: 0 })).rejects.toBeInstanceOf(PluginStartupError);
      expect(initialized).toBe(false);
    }
  });

  it("rejects late registration as soon as asynchronous plugin startup begins", async () => {
    let release!: () => void;
    let entered!: () => void;
    const enteredInitialization = new Promise<void>((resolve) => { entered = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const app = new Rossa().registerPlugin({ id: "wait", async initialize() {
      entered();
      await gate;
    } });
    const starting = app.start({ hostname: "127.0.0.1", port: 0 });
    await enteredInitialization;
    expect(() => app.registerPlugin({ id: "late", initialize() {} })).toThrow("before the app starts");
    release();
    const server = await starting;
    servers.push(server);
    await app.lifecycle.shutdown();
  });

  it("does not bind when shutdown completes during async plugin initialization", async () => {
    let release!: () => void;
    let entered!: () => void;
    const enteredInitialization = new Promise<void>((resolve) => { entered = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const trace: string[] = [];
    const app = new Rossa()
      .registerPlugin({ id: "completed", initialize() {
        return () => { trace.push("dispose-completed"); };
      } })
      .registerPlugin({ id: "waiting", async initialize() {
        entered();
        await gate;
      } });
    const starting = app.start({ hostname: "127.0.0.1", port: 0 });
    await enteredInitialization;
    await app.lifecycle.shutdown();
    expect(app.lifecycle.state).toBe("stopped");

    release();
    const startupError = await starting.catch((cause) => cause as PluginStartupError);
    expect(startupError).toBeInstanceOf(PluginStartupError);
    expect((startupError as PluginStartupError).cause).toMatchObject({
      message: "Rossa lifecycle was shut down during plugin startup; refusing to bind",
    });
    expect(trace).toEqual(["dispose-completed"]);
    expect(app.lifecycle.state).toBe("stopped");
  });

  it("retains all rollback disposer failures on PluginStartupError", async () => {
    const app = new Rossa()
      .registerPlugin({ id: "one", initialize() { return () => { throw new Error("rollback one"); }; } })
      .registerPlugin({ id: "two", initialize() { return () => { throw new Error("rollback two"); }; } })
      .registerPlugin({ id: "broken", initialize() { throw new Error("primary startup"); } });
    let error!: PluginStartupError;
    try { await app.start({ port: 0 }); } catch (cause) { error = cause as PluginStartupError; }
    expect(error).toBeInstanceOf(PluginStartupError);
    expect((error.cause as Error).message).toBe("primary startup");
    expect(error.cleanupErrors.map((cause) => (cause as Error).message)).toEqual(["rollback two", "rollback one"]);
  });

  it("does not make services visible without a declared dependency edge", async () => {
    const unrelated = createServiceToken<string>("unrelated service");
    const app = new Rossa()
      .registerPlugin({ id: "provider", initialize(context) {
        context.provide(unrelated, "secret from registration order");
      } })
      .registerPlugin({ id: "consumer", initialize(context) {
        context.require(unrelated);
      } });
    let error!: PluginStartupError;
    try { await app.start({ port: 0 }); } catch (cause) { error = cause as PluginStartupError; }
    expect(error).toBeInstanceOf(PluginStartupError);
    expect((error.cause as Error).message).toContain("not a declared dependency");
  });

  it("makes services available through a transitive declared dependency", async () => {
    const transitiveService = createServiceToken<string>("transitive service");
    let received: string | undefined;
    const app = new Rossa()
      .registerPlugin({ id: "base", initialize(context) {
        context.provide(transitiveService, "from base");
      } })
      .registerPlugin({ id: "middle", dependencies: ["base"], initialize() {} })
      .registerPlugin({ id: "consumer", dependencies: ["middle"], initialize(context) {
        received = context.require(transitiveService);
      } });
    const server = await app.start({ hostname: "127.0.0.1", port: 0 });
    servers.push(server);
    expect(received).toBe("from base");
    await app.lifecycle.shutdown();
  });

  it("registers an MCP controller through a plugin context", async () => {
    const app = new Rossa({ Encoding: "none" }).registerPlugin({
      id: "mcp-contribution",
      initialize(context) { context.registerMCP(PluginMcpController); },
    });
    const server = await app.start({ hostname: "127.0.0.1", port: 0 });
    servers.push(server);
    const response = await app.test(new Request("http://localhost/plugin-mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("plugin-added-tool");
    await app.lifecycle.shutdown();
  });

  it("rejects plugin-backed serve synchronously and preserves no-plugin serve/restart", async () => {
    const pluginApp = new Rossa().registerPlugin({ id: "x", initialize() {} });
    expect(() => pluginApp.serve({ port: 0 })).toThrow("use await app.start");
    const app = new Rossa({ Encoding: "none" });
    for (let i = 0; i < 2; i += 1) {
      const server = app.serve({ hostname: "127.0.0.1", port: 0 });
      servers.push(server);
      expect(server.port).toBeGreaterThan(0);
      await app.lifecycle.shutdown();
    }
  });

  it("rolls back completed plugins after initializer, bind and ready callback failures", async () => {
    const trace: string[] = [];
    const app = new Rossa().registerPlugin({ id: "done", initialize() {
      return () => { trace.push("dispose"); };
    } }).registerPlugin({ id: "throws", initialize() { throw new Error("init failed"); } });
    await expect(app.start({ port: 0 })).rejects.toMatchObject({
      name: "PluginStartupError", cause: new Error("init failed"),
    });
    expect(trace).toEqual(["dispose"]);

    const occupied = new Rossa({ Encoding: "none" }).serve({ hostname: "127.0.0.1", port: 0 });
    servers.push(occupied);
    let bindDisposed = false;
    const bindFailure = new Rossa().registerPlugin({ id: "bind", initialize() {
      return () => { bindDisposed = true; };
    } });
    await expect(bindFailure.start({ hostname: "127.0.0.1", port: occupied.port ?? 0 })).rejects.toBeInstanceOf(PluginStartupError);
    expect(bindDisposed).toBe(true);

    let readyDisposed = false;
    const readyFailure = new Rossa().registerPlugin({ id: "ready", initialize() {
      return () => { readyDisposed = true; };
    } });
    await expect(readyFailure.start({ hostname: "127.0.0.1", port: 0, fn() { throw new Error("ready failed"); } }))
      .rejects.toMatchObject({ name: "PluginStartupError", cause: new Error("ready failed") });
    expect(readyDisposed).toBe(true);
  });

  it("drains before disposing, attempts every disposer and rejects a second plugin start", async () => {
    let entered!: () => void;
    let finish!: () => void;
    const requestEntered = new Promise<void>((resolve) => { entered = resolve; });
    const blocked = new Promise<void>((resolve) => { finish = resolve; });
    @route("/wait")
    class WaitController extends Methods {
      async get({ res }: ctx): Promise<Response> { entered(); await blocked; return res.text("done"); }
    }
    const trace: string[] = [];
    const app = new Rossa({ Encoding: "none" })
      .registerPlugin({ id: "first", initialize(context) {
        context.registerController(WaitController);
        return async () => { trace.push("first"); throw new Error("cleanup one"); };
      } })
      .registerPlugin({ id: "second", initialize() {
        return () => { trace.push("second"); throw new Error("cleanup two"); };
      } });
    const server = await app.start({ hostname: "127.0.0.1", port: 0 });
    servers.push(server);
    const response = fetch(`http://127.0.0.1:${server.port}/wait`);
    await requestEntered;
    const shutdown = app.lifecycle.shutdown({ timeoutMs: 1000 });
    const shutdownResult = shutdown.then(() => undefined, (error) => error as PluginCleanupError);
    expect(trace).toEqual([]);
    finish();
    await response;
    const cleanupError = (await shutdownResult)!;
    expect(cleanupError).toBeInstanceOf(PluginCleanupError);
    expect(cleanupError.errors.map((error) => (error as Error).message)).toEqual(["cleanup two", "cleanup one"]);
    expect(trace).toEqual(["second", "first"]);
    expect(app.lifecycle.state).toBe("stopped");
    await expect(app.start({ port: 0 })).rejects.toThrow("only be started once");
    const repeatedShutdown = app.lifecycle.shutdown();
    expect(repeatedShutdown).toBe(shutdown);
    const repeatedResult = repeatedShutdown.then(() => undefined, (error) => error as PluginCleanupError);
    expect(await repeatedResult).toBe(cleanupError);
    expect(trace).toEqual(["second", "first"]);
  });

  it("documents that a rejecting initializer owns its partial side effects", async () => {
    const trace: string[] = [];
    const app = new Rossa().registerPlugin({ id: "partial", initialize() {
      trace.push("side-effect");
      trace.push("self-rollback");
      throw new Error("failed after side effect");
    } });
    await expect(app.start({ port: 0 })).rejects.toBeInstanceOf(PluginStartupError);
    expect(trace).toEqual(["side-effect", "self-rollback"]);
  });
});
