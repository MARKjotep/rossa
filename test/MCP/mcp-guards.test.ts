import { describe, expect, it } from "bun:test";
import {
  McpController,
  McpServer,
  Methods,
  Rossa,
  authBearer,
  mcp,
  route,
  use,
} from "../../src/index";
import type { GuardReturnType } from "../../src/guard/@/base.guard";
import { sendError } from "../../src/http/res";
import type { ctx } from "../../src/http/ctx";

const PROTOCOL_HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-06-18",
};

const INITIALIZE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "guard-test-client", version: "1.0.0" },
  },
};

function post(
  app: Rossa,
  path: string,
  credentials: Record<string, string> = {},
): Promise<Response> {
  const headers = new Headers(PROTOCOL_HEADERS);
  for (const [name, value] of Object.entries(credentials)) headers.set(name, value);
  return app.test(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(INITIALIZE),
    }),
  );
}

function tracingGuard(trace: string[], name: string): GuardReturnType {
  return Object.assign(
    async (_ctx: ctx, next: () => Promise<Response> | Response) => {
      trace.push(name);
      return next();
    },
    { _middlewareId: `mcp-test-${name}`, id: `mcp-test-${name}` },
  ) as GuardReturnType;
}

function credentialGuard(
  trace: string[],
  name: string,
  header: string,
  expected: string,
): GuardReturnType {
  return Object.assign(
    async (context: ctx, next: () => Promise<Response> | Response) => {
      trace.push(name);
      if (context.req.headers.get(header) !== expected) {
        return sendError({ code: 401, message: "Unauthorized" });
      }
      return next();
    },
    { _middlewareId: `mcp-test-${name}`, id: `mcp-test-${name}` },
  ) as GuardReturnType;
}

let builds = 0;
const trace: string[] = [];
const buildContexts: Array<{ controller: object; context: ctx }> = [];

@use(credentialGuard(trace, "base", "x-base-key", "base-key"))
abstract class ProtectedBase extends McpController {
  build(server: McpServer, context: ctx) {
    builds += 1;
    trace.push("build");
    buildContexts.push({ controller: this, context });
    server.registerTool("ok", {}, async () => ({ content: [] }));
  }
}

@mcp("/guard-a")
@use(
  authBearer((context, token) => {
    trace.push("a");
    if (token !== "a-key") return false;
    context.data.authenticatedUser = { id: "alice" };
    return true;
  }),
  tracingGuard(trace, "after-a"),
)
class GuardedA extends ProtectedBase {}

@mcp("/guard-b")
@use(
  authBearer((_context, token) => {
    trace.push("b");
    return token === "b-key";
  }),
)
class GuardedB extends ProtectedBase {}

@mcp("/guard-unguarded")
class UnguardedController extends McpController {
  build(server: McpServer) {
    builds += 1;
    server.registerTool("ok", {}, async () => ({ content: [] }));
  }
}

@mcp("/guard-a")
class UnguardedReplacementController extends McpController {
  build(server: McpServer) {
    server.registerTool("ok", {}, async () => ({ content: [] }));
  }
}

@route("/ordinary")
class OrdinaryRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text("ordinary");
  }
}

describe("MCP controller guards", () => {
  it("rejects missing and invalid credentials before build and accepts valid credentials", async () => {
    builds = 0;
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(GuardedA);

    expect((await post(app, "/guard-a")).status).toBe(401);
    expect(
      (await post(app, "/guard-a", { "x-base-key": "base-key" })).status,
    ).toBe(401);
    expect((await post(app, "/guard-a", { "x-base-key": "base-key", authorization: "Bearer wrong" })).status).toBe(401);
    expect(builds).toBe(0);

    const accepted = await post(app, "/guard-a", {
      "x-base-key": "base-key",
      authorization: "Bearer a-key",
    });
    expect(accepted.status).toBe(200);
    expect(builds).toBe(1);
  });

  it("passes guard-populated context to a fresh controller for each exchange", async () => {
    buildContexts.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(GuardedA);

    const responses = await Promise.all(
      ["first", "second"].map((requestId) =>
        post(app, "/guard-a", {
          "x-base-key": "base-key",
          authorization: "Bearer a-key",
          "x-request-id": requestId,
        }),
      ),
    );
    expect(responses.map((response) => response.status)).toEqual([200, 200]);

    expect(buildContexts).toHaveLength(2);
    expect(
      buildContexts.map(({ context }) => context.data.authenticatedUser),
    ).toEqual([{ id: "alice" }, { id: "alice" }]);
    expect(
      buildContexts
        .map(({ context }) => context.req.headers.get("x-request-id"))
        .sort(),
    ).toEqual(["first", "second"]);
    expect(buildContexts[0]!.context).not.toBe(buildContexts[1]!.context);
    expect(buildContexts[0]!.controller).not.toBe(buildContexts[1]!.controller);
  });

  it("runs global guards before class guards", async () => {
    trace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(credentialGuard(trace, "global", "x-global-key", "global-key"));
    app.registerMCP(GuardedA);

    expect((await post(app, "/guard-a")).status).toBe(401);
    expect(trace).toEqual(["global"]);
    expect((await post(app, "/guard-a", { "x-global-key": "wrong" })).status).toBe(401);
    expect(trace).toEqual(["global", "global"]);

    trace.length = 0;
    const accepted = await post(app, "/guard-a", {
      "x-global-key": "global-key",
      "x-base-key": "base-key",
      authorization: "Bearer a-key",
    });
    expect(accepted.status).toBe(200);
    expect(trace).toEqual(["global", "base", "a", "after-a", "build"]);
  });

  it("keeps inherited sibling policies, method coverage, unrelated routes, and unguarded controllers isolated", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(GuardedA, GuardedB, UnguardedController);
    app.register(OrdinaryRoute);

    expect((await post(app, "/guard-a", { "x-base-key": "base-key", authorization: "Bearer a-key" })).status).toBe(200);
    expect((await post(app, "/guard-a", { "x-base-key": "base-key", authorization: "Bearer b-key" })).status).toBe(401);
    expect((await post(app, "/guard-a", { "x-base-key": "wrong", authorization: "Bearer a-key" })).status).toBe(401);
    expect((await post(app, "/guard-b", { "x-base-key": "base-key", authorization: "Bearer a-key" })).status).toBe(401);
    expect((await post(app, "/guard-b", { "x-base-key": "base-key", authorization: "Bearer b-key" })).status).toBe(200);
    expect((await post(app, "/guard-unguarded")).status).toBe(200);
    expect((await app.test(new Request("http://localhost/ordinary"))).status).toBe(200);
  });

  it("runs class guards before unsupported method responses", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(GuardedA);
    const headers = {
      "x-base-key": "base-key",
      authorization: "Bearer a-key",
      accept: "application/json",
    };
    const requests = [
      new Request("http://localhost/guard-a", { method: "GET", headers: {} }),
      new Request("http://localhost/guard-a", {
        method: "GET",
        headers: { accept: "text/event-stream" },
      }),
      new Request("http://localhost/guard-a", { method: "DELETE" }),
      new Request("http://localhost/guard-a", {
        method: "GET",
        headers: { ...headers, accept: "text/event-stream" },
      }),
      new Request("http://localhost/guard-a", { method: "GET", headers }),
      new Request("http://localhost/guard-a", { method: "DELETE", headers }),
    ];
    const statuses: number[] = [];
    for (const request of requests) statuses.push((await app.test(request)).status);
    expect(statuses).toEqual([401, 401, 401, 405, 405, 405]);
  });

  it("replaces a guarded path with only the new route policy", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(GuardedA);
    app.registerMCP(UnguardedReplacementController);

    expect((await post(app, "/guard-a")).status).toBe(200);
  });
});
