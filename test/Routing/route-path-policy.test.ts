import { afterEach, describe, expect, it } from "bun:test";
import {
  McpController,
  McpServer,
  Methods,
  Rossa,
  mcp,
  route,
  use,
  Websocket,
  wss,
} from "../../src/index";
import { createGuard } from "../../src/guard/@/base.guard";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

const guardPaths: string[] = [];
const observeRoutePath = createGuard<void>(async (context, next) => {
  guardPaths.push(context.req.routePath);
  context.data.routePath = context.req.routePath;
  return await next();
})();

@route("/identity/:value")
class IdentityHttpRoute extends Methods {
  get({ req, params, res }: ctx): Response {
    return res.json({ routePath: req.routePath, path: req.path, value: params.value });
  }

  event({ req, params, res }: ctx): Response {
    return res.json({ routePath: req.routePath, path: req.path, value: params.value });
  }
}

@route("/Case")
class CaseRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text("case");
  }
}

@route("/")
class RootRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text("root");
  }
}

@route("/literal/*")
class StarRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text("star");
  }
}

@mcp("/identity-mcp")
class IdentityMcpRoute extends McpController {
  build(server: McpServer, context: ctx) {
    mcpBuildPaths.push(context.req.routePath);
    server.registerTool("route-path", {}, async () => ({
      content: [{ type: "text", text: context.req.routePath }],
    }));
  }
}

@wss("/identity-socket")
class IdentitySocket extends Websocket {
  override open() {
    this.send = this.contextData.routePath;
  }

  override message() {}
}

@route("/identity-socket")
class SamePathHttpRoute extends Methods {
  get({ req, res }: ctx): Response {
    return res.text(req.routePath);
  }
}

const servers: Array<{ stop: (closeActiveConnections?: boolean) => unknown }> = [];
const sockets: WebSocket[] = [];
const mcpBuildPaths: string[] = [];

afterEach(async () => {
  guardPaths.length = 0;
  mcpBuildPaths.length = 0;
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close();
    }
  }
  sockets.length = 0;
  for (const server of servers) await server.stop(true);
  servers.length = 0;
});

describe("shared route path policy", () => {
  it("shares one captured identity between the global guard, HTTP dispatch, and EVENT dispatch", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(observeRoutePath);
    app.register(IdentityHttpRoute);

    const http = await app.test(new Request("http://localhost/identity/a%2Fb?x=1"));
    expect(http.status).toBe(200);
    expect(await http.json()).toEqual({
      routePath: "/identity/a%2Fb",
      path: "/identity/a%2Fb",
      value: "a%2Fb",
    });

    const event = await app.test(
      new Request("http://localhost/identity/event-item/", {
        headers: { accept: "text/event-stream" },
      }),
    );
    expect(event.status).toBe(200);
    expect(await event.json()).toEqual({
      routePath: "/identity/event-item",
      path: "/identity/event-item/",
      value: "event-item",
    });
    expect(guardPaths).toEqual(["/identity/a%2Fb", "/identity/event-item"]);
  });

  it("keeps the established aliases, case sensitivity, root boundary, and literal star", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(observeRoutePath);
    app.register(CaseRoute, RootRoute, StarRoute);

    for (const path of ["/Case", "/Case/", "/Case//"]) {
      expect((await app.test(new Request(`http://localhost${path}`))).status, path).toBe(200);
    }
    for (const path of ["/Case///", "/case"]) {
      expect((await app.test(new Request(`http://localhost${path}`))).status, path).toBe(404);
    }
    for (const path of ["/", "//", "///"]) {
      expect((await app.test(new Request(`http://localhost${path}`))).status, path).toBe(200);
    }
    expect((await app.test(new Request("http://localhost////"))).status).toBe(404);
    expect((await app.test(new Request("http://localhost/literal/*"))).status).toBe(200);
    expect((await app.test(new Request("http://localhost/literal/item"))).status).toBe(404);
  });

  it("keeps dispatch on the pre-guard route identity if a guard mutates req.url", async () => {
    const rewriteUrl = createGuard<void>(async (context, next) => {
      context.req.url.pathname = "/rewritten";
      return await next();
    })();
    const app = new Rossa({ Encoding: "none" });
    app.use(rewriteUrl);
    app.register(IdentityHttpRoute);

    const response = await app.test(new Request("http://localhost/identity/original"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      routePath: "/identity/original",
      path: "/rewritten",
      value: "original",
    });
  });

  it("shares route identity with mounted MCP and keeps HTTP/WSS route namespaces separate", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(observeRoutePath);
    app.register(IdentityHttpRoute);
    app.register(SamePathHttpRoute);
    app.registerWSS(IdentitySocket);
    app.registerMCP(IdentityMcpRoute);

    const mcpResponse = await app.test(
      new Request("http://localhost/identity-mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": "2025-06-18",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "route-path-test", version: "1.0" },
          },
        }),
      }),
    );
    expect(mcpResponse.status).toBe(200);
    expect(guardPaths).toContain("/identity-mcp");
    expect(mcpBuildPaths).toEqual(["/identity-mcp"]);
    expect(app.httpRoutes.some((registered) => registered.path === "/identity-socket")).toBe(true);
    expect(app.wssRoutes.some((registered) => registered.path === "/identity-socket")).toBe(true);
  });

  it("routes a live WSS upgrade using the shared path identity", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(observeRoutePath);
    app.register(SamePathHttpRoute);
    app.registerWSS(IdentitySocket);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    servers.push(server);
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/identity-socket//`);
    sockets.push(socket);
    const routeIdentity = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("WSS route identity timed out")), 2_000);
      socket.addEventListener("message", (event) => {
        clearTimeout(timeout);
        resolve(String(event.data));
      }, { once: true });
      socket.addEventListener("error", () => {
        clearTimeout(timeout);
        reject(new Error("WSS route identity upgrade failed"));
      }, { once: true });
    });
    expect(routeIdentity).toBe("/identity-socket/");
    expect(guardPaths).toContain("/identity-socket/");
  });
});
