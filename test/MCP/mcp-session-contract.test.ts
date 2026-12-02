import { describe, expect, it } from "bun:test";
import { McpController, McpServer, Rossa, mcp } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-06-18",
};

type JsonRpc = Record<string, any>;

async function post(
  app: Rossa,
  message: JsonRpc,
  headers: Record<string, string> = {},
): Promise<Response> {
  return app.test(
    new Request("http://localhost/mcp-session", {
      method: "POST",
      headers: { ...HEADERS, ...headers },
      body: JSON.stringify(message),
    }),
  );
}

async function readMessage(response: Response): Promise<JsonRpc> {
  const body = await response.text();
  if (response.headers.get("content-type")?.includes("text/event-stream")) {
    const frame = body.split("\n").find((line) => line.startsWith("data: "));
    if (!frame) throw new Error("MCP SSE response did not contain a data frame");
    return JSON.parse(frame.slice("data: ".length));
  }
  return JSON.parse(body);
}

let builtFor: string[] = [];
let builtServers: McpServer[] = [];

@mcp("/mcp-session")
class RequestContextController extends McpController {
  build(server: McpServer, requestContext: ctx) {
    const marker = requestContext.req.header("x-request-marker") ?? "missing";
    builtFor.push(marker);
    builtServers.push(server);
    server.registerTool("request-marker", {}, async () => ({
      content: [{ type: "text", text: marker }],
    }));
  }
}

describe("MCP session boundary", () => {
  it("serves independent POST exchanges with fresh server and request context", async () => {
    builtFor = [];
    builtServers = [];
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(RequestContextController);

    const initialized = await post(
      app,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "session-contract", version: "1.0.0" },
        },
      },
      { "x-request-marker": "initialize" },
    );
    expect(initialized.status).toBe(200);
    expect(initialized.headers.get("mcp-session-id")).toBeNull();
    expect((await readMessage(initialized)).result.protocolVersion).toBe("2025-06-18");

    const firstCall = await post(
      app,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "request-marker", arguments: {} },
      },
      { "x-request-marker": "call-one" },
    );
    expect(firstCall.status).toBe(200);
    expect(firstCall.headers.get("mcp-session-id")).toBeNull();
    expect((await readMessage(firstCall)).result.content[0].text).toBe("call-one");

    // A new POST without any session identifier is served independently.
    const secondCall = await post(
      app,
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "request-marker", arguments: {} },
      },
      { "x-request-marker": "call-two" },
    );
    expect(secondCall.status).toBe(200);
    expect(secondCall.headers.get("mcp-session-id")).toBeNull();
    expect((await readMessage(secondCall)).result.content[0].text).toBe("call-two");
    expect(builtFor).toEqual(["initialize", "call-one", "call-two"]);
    expect(new Set(builtServers).size).toBe(3);
  });
});
