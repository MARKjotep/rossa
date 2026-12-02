import { describe, expect, it } from "bun:test";
import { RouterManager } from "../../src/router/router.main";
import { Methods } from "../../src/router/methods.router";
import { route, wss } from "../../src/router/@";
import { McpController } from "../../src/mcp/mcp.controller";
import { mcp } from "../../src/mcp/@.mcp";
import type { ctx } from "../../src/http/ctx";
import type { McpServer } from "@modelcontextprotocol/server";
import { Websocket } from "../../src/wss/websocket.wss";

function httpController(path: unknown, name = "InvalidHttpRoute") {
  @route(path as string)
  class Controller extends Methods {
    get({ res }: ctx): Response { return res.text("ok"); }
  }
  Object.defineProperty(Controller, "name", { value: name });
  return Controller;
}

function wssController(path: unknown, name = "InvalidWssRoute") {
  @wss(path as string)
  class Controller extends Websocket {
    override message() {}
  }
  Object.defineProperty(Controller, "name", { value: name });
  return Controller;
}

function mcpController(path: unknown, name = "InvalidMcpRoute") {
  @mcp(path as string)
  class Controller extends McpController {
    build(_server: McpServer, _context: ctx) {}
  }
  Object.defineProperty(Controller, "name", { value: name });
  return Controller;
}

class ProgrammaticRouter extends RouterManager {
  add(path: unknown) {
    this.registerHandlerRoute(path as string, {
      GET: () => new Response("ok"),
    });
  }
}

const invalidPaths: Array<[string, unknown]> = [
  ["non-string", 42],
  ["null", null],
  ["empty", ""],
  ["query", "/users?active=1"],
  ["fragment", "/users#top"],
  ["whitespace", "/user name"],
  ["control", "/users\nadmin"],
  ["backslash", "/users\\admin"],
  ["embedded parameter", "/users/pre:id"],
  ["malformed parameter", "/users/:bad-name"],
  ["duplicate parameter", "/users/:id/:id"],
];

describe("route definition validation", () => {
  it.each(invalidPaths)("rejects %s paths with actionable context", (_label, path) => {
    const Controller = httpController(path, "UsersController");
    const app = new RouterManager();
    expect(() => app.register(Controller)).toThrow(/HTTP route.*UsersController.*GET.*path:/);
    expect(app.httpRoutes).toHaveLength(0);
  });

  it("validates WSS and MCP paths at their registration entry points", () => {
    const socket = new RouterManager();
    expect(() => socket.registerWSS(wssController("/socket/:id/:id", "SocketController")))
      .toThrow(/WSS route.*SocketController.*message.*path:/);
    expect(socket.wssRoutes).toHaveLength(0);
    expect(() => socket.registerWSS(wssController(null, "NullSocketController")))
      .toThrow(/WSS route.*NullSocketController.*message.*path:/);
    expect(socket.wssRoutes).toHaveLength(0);

    const app = new RouterManager();
    expect(() => app.registerMCP(mcpController("/mcp?bad", "ToolsController")))
      .toThrow(/MCP route.*ToolsController.*POST, GET, DELETE, EVENT.*path:/);
    expect(app.httpRoutes).toHaveLength(0);
  });

  it("validates programmatic HTTP routes and leaves route/signature state untouched", () => {
    const router = new ProgrammaticRouter();
    expect(() => router.add("/programmatic/:x/:x")).toThrow(/programmatic route.*GET.*path:/);
    expect(router.httpRoutes).toHaveLength(0);
    router.add("/programmatic/:x");
    expect(router.httpRoutes.map(({ path }) => path)).toEqual(["/programmatic/:x"]);
  });

  it("does not partially commit route or signature state after a failed batch", () => {
    const app = new RouterManager();
    const valid = httpController("/atomic/valid", "ValidController");
    const invalid = httpController("/atomic/:bad-name", "InvalidController");
    expect(() => app.register(valid, invalid)).toThrow(/InvalidController/);
    expect(app.httpRoutes).toHaveLength(0);
    expect(() => app.register(valid)).not.toThrow();
    expect(app.httpRoutes.map(({ path }) => path)).toEqual(["/atomic/valid"]);

    const sockets = new RouterManager();
    const validSocket = wssController("/atomic/socket", "ValidSocket");
    const invalidSocket = wssController("/atomic/:bad-name", "InvalidSocket");
    expect(() => sockets.registerWSS(validSocket, invalidSocket)).toThrow(/InvalidSocket/);
    expect(sockets.wssRoutes).toHaveLength(0);
    expect(() => sockets.registerWSS(validSocket)).not.toThrow();

    const mcpApp = new RouterManager();
    const validMcp = mcpController("/atomic/mcp", "ValidMcp");
    const invalidMcp = mcpController("", "InvalidMcp");
    expect(() => mcpApp.registerMCP(validMcp, invalidMcp)).toThrow(/InvalidMcp/);
    expect(mcpApp.httpRoutes).toHaveLength(0);
    expect(() => mcpApp.registerMCP(validMcp)).not.toThrow();
  });

  it("preserves normalization, literal static text, and documented parameter grammar", () => {
    const app = new RouterManager("/api//");
    app.register(httpController("users//:user_1/", "NormalizedController"));
    app.register(httpController("/files/a%2Fb/*", "StaticController"));
    expect(app.httpRoutes.map(({ path }) => path)).toEqual([
      "/api/users/:user_1",
      "/api/files/a%2Fb/*",
    ]);
    expect(app.httpRoutes[0]?.paramNames).toEqual(["user_1"]);
  });

  it("keeps decorator defaults for omitted or undefined paths", () => {
    const app = new RouterManager();
    app.register(httpController(undefined, "DefaultHttpController"));
    expect(app.httpRoutes.map(({ path }) => path)).toEqual(["/"]);

    const sockets = new RouterManager();
    sockets.registerWSS(wssController(undefined, "DefaultWssController"));
    expect(sockets.wssRoutes.map(({ path }) => path)).toEqual(["/"]);
  });

  it("keeps OPTIONS and static/parameter registration overlap behavior", () => {
    const app = new RouterManager();
    @route("/overlap/:name")
    class Parameter extends Methods { get() { return new Response("parameter"); } }
    @route("/overlap/special")
    class Static extends Methods { get() { return new Response("static"); } }
    app.register(Parameter, Static);
    expect(app.httpRoutes[0]?.methodKeys).toContain("OPTIONS");
    expect(app.httpRoutes).toHaveLength(2);
  });

  it("reports collision kind, controller, methods, and normalized path", () => {
    const app = new RouterManager();
    @route("users//")
    class FirstController extends Methods {
      get({ res }: ctx): Response { return res.text("first"); }
    }
    @route("/users")
    class SecondController extends Methods {
      get({ res }: ctx): Response { return res.text("second"); }
    }
    const first = FirstController;
    const second = SecondController;
    expect(() => app.register(first, second)).toThrow(
      /Duplicate http route collision detected: \/users in controller SecondController \(methods: GET, OPTIONS; path: \/users\)/,
    );
    expect(app.httpRoutes).toHaveLength(0);
  });
});
