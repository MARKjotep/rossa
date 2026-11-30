import { describe, expect, it } from "bun:test";
import { McpController, McpServer, Rossa, mcp } from "../../src/index";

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
    clientInfo: { name: "rossa-origin-test", version: "1.0.0" },
  },
};

function buildTestServer(server: McpServer): void {
  server.registerTool(
    "ping",
    { description: "Always answers ok" },
    async () => ({ content: [{ type: "text", text: "ok" }] }),
  );
}

@mcp("/mcp")
class UnrestrictedOriginController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["https://*"] })
class HttpsWildcardController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["http://*"] })
class HttpWildcardController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["HTTPS://*"] })
class UppercaseHttpsWildcardController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["moz-extension://*"] })
class ExtensionWildcardController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["https://trusted.example:8443"] })
class ExactOriginController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["trusted.example"] })
class HostnameOriginController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

@mcp("/mcp", { origin: ["https://*", "http://localhost:3000"] })
class MixedOriginController extends McpController {
  build(server: McpServer) {
    buildTestServer(server);
  }
}

function createApp(origin?: string | string[]): Rossa {
  const app = new Rossa({ Encoding: "none" });
  const key = origin === undefined ? "default" : JSON.stringify(origin);
  const Controller = new Map<string, new () => McpController>([
    ["default", UnrestrictedOriginController],
    [JSON.stringify(["https://*"]), HttpsWildcardController],
    [JSON.stringify(["http://*"]), HttpWildcardController],
    [JSON.stringify(["HTTPS://*"]), UppercaseHttpsWildcardController],
    [JSON.stringify(["moz-extension://*"]), ExtensionWildcardController],
    [JSON.stringify(["https://trusted.example:8443"]), ExactOriginController],
    [JSON.stringify(["trusted.example"]), HostnameOriginController],
    [
      JSON.stringify(["https://*", "http://localhost:3000"]),
      MixedOriginController,
    ],
  ]).get(key);
  if (!Controller) throw new Error(`No origin controller for ${key}`);
  app.registerMCP(Controller);
  return app;
}

function post(app: Rossa, origin?: string): Promise<Response> {
  const headers: Record<string, string> = { ...PROTOCOL_HEADERS };
  if (origin !== undefined) headers.origin = origin;
  return app.test(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify(INITIALIZE),
    }),
  );
}

describe("MCP origin scheme wildcards", () => {
  it("https://* allows any https origin and rejects http", async () => {
    const app = createApp(["https://*"]);

    expect((await post(app, "https://anything.example")).status).toBe(200);
    expect((await post(app, "https://app.example.com:8443")).status).toBe(200);

    const http = await post(app, "http://anything.example");
    expect(http.status).toBe(403);
    expect(await http.json()).toMatchObject({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Invalid Origin: anything.example" },
      id: null,
    });
  });

  it("http://* allows any http origin and rejects https", async () => {
    const app = createApp(["http://*"]);

    expect((await post(app, "http://anything.example")).status).toBe(200);
    expect((await post(app, "http://localhost:3000")).status).toBe(200);

    const https = await post(app, "https://anything.example");
    expect(https.status).toBe(403);
    expect(await https.json()).toMatchObject({
      error: { code: -32000, message: "Invalid Origin: anything.example" },
    });
  });

  it("matches scheme wildcards case-insensitively", async () => {
    const app = createApp(["HTTPS://*"]);
    expect((await post(app, "https://anything.example")).status).toBe(200);
  });

  it("keeps non-http(s) wildcards on the SDK path (moz-extension://*)", async () => {
    const app = createApp(["moz-extension://*"]);

    expect((await post(app, "moz-extension://abc-123")).status).toBe(200);

    const https = await post(app, "https://anything.example");
    expect(https.status).toBe(403);
  });

  it("keeps exact origins exact (scheme, host, and port)", async () => {
    const app = createApp(["https://trusted.example:8443"]);

    expect((await post(app, "https://trusted.example:8443")).status).toBe(200);

    // Port and scheme variants do not match an exact origin.
    expect((await post(app, "https://trusted.example")).status).toBe(403);
    expect((await post(app, "http://trusted.example:8443")).status).toBe(403);
    expect((await post(app, "https://evil.example:8443")).status).toBe(403);
  });

  it("keeps plain hostname entries port-agnostic across schemes", async () => {
    const app = createApp(["trusted.example"]);

    expect((await post(app, "https://trusted.example")).status).toBe(200);
    expect((await post(app, "http://trusted.example:8080")).status).toBe(200);
    expect((await post(app, "https://evil.example")).status).toBe(403);
  });

  it("combines scheme wildcards with exact entries", async () => {
    const app = createApp(["https://*", "http://localhost:3000"]);

    expect((await post(app, "https://anything.example")).status).toBe(200);
    expect((await post(app, "http://localhost:3000")).status).toBe(200);
    expect((await post(app, "http://localhost:3001")).status).toBe(403);
  });

  it("keeps the default (no origin option) permissive", async () => {
    const app = createApp();

    expect((await post(app, "https://anything.example")).status).toBe(200);
    expect((await post(app, "http://anything.example")).status).toBe(200);
    expect((await post(app)).status).toBe(200);
  });

  it("still rejects missing or malformed origins when configured", async () => {
    const app = createApp(["https://*"]);

    // Missing Origin headers remain allowed for non-browser clients.
    expect((await post(app)).status).toBe(200);

    // Opaque origins never match a scheme wildcard.
    expect((await post(app, "null")).status).toBe(403);
  });
});
