import { describe, expect, it } from "bun:test";
import { SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/server";
import { McpController, McpServer, Rossa, authBearer, mcp, use, z } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-06-18",
};

type JsonRpc = Record<string, any>;

function request(
  app: Rossa,
  message: JsonRpc,
  headers: Record<string, string> = {},
): Promise<Response> {
  return app.test(
    new Request("http://localhost/mcp-qualified", {
      method: "POST",
      headers: { ...HEADERS, ...headers },
      body: JSON.stringify(message),
    }),
  );
}

async function readMessage(response: Response): Promise<JsonRpc | undefined> {
  const body = await response.text();
  if (!body) return undefined;
  if (response.headers.get("content-type")?.includes("text/event-stream")) {
    const frame = body.split("\n").find((line) => line.startsWith("data: "));
    return frame ? JSON.parse(frame.slice("data: ".length)) : undefined;
  }
  return JSON.parse(body);
}

const initialize = (version: string, id = 1) => ({
  jsonrpc: "2.0",
  id,
  method: "initialize",
  params: {
    protocolVersion: version,
    capabilities: {},
    clientInfo: { name: "rossa-qualification", version: "1.0.0" },
  },
});

let buildCount = 0;

@mcp("/mcp-qualified")
class QualifiedController extends McpController {
  build(server: McpServer) {
    buildCount += 1;
    server.registerTool(
      "echo",
      {
        description: "Return the provided value",
        inputSchema: z.object({ value: z.string().max(40) }),
      },
      async ({ value }) => ({ content: [{ type: "text", text: String(value) }] }),
    );
    server.registerTool(
      "structured-echo",
      {
        description: "Return schema-validated structured content",
        inputSchema: z.object({ value: z.string() }),
        outputSchema: z.object({ value: z.string() }),
      },
      async ({ value }) => ({
        content: [{ type: "text", text: String(value) }],
        structuredContent: { value },
      }),
    );
    server.registerTool(
      "invalid-structured-output",
      { outputSchema: z.object({ value: z.string() }) },
      async () => ({
        content: [{ type: "text", text: "invalid output" }],
        structuredContent: { value: 123 },
      }),
    );
  }
}

const tenants: Record<string, { id: string; tools: string[] }> = {
  alpha: { id: "tenant-alpha", tools: ["alpha-summary"] },
  beta: { id: "tenant-beta", tools: ["beta-summary"] },
};

const tenantGuard = authBearer((context: ctx, token) => {
  const tenant =
    typeof token === "string" && Object.hasOwn(tenants, token)
      ? tenants[token]
      : undefined;
  if (!tenant) return false;
  context.data.tenant = tenant;
  return true;
});

@mcp("/mcp-qualified")
@use(tenantGuard)
class TenantController extends McpController {
  build(server: McpServer, context: ctx) {
    const tenant = context.data.tenant as { id: string; tools: string[] };
    for (const toolName of tenant.tools) {
      server.registerTool(toolName, {}, async () => ({
        content: [{ type: "text", text: tenant.id }],
      }));
    }
  }
}

describe("MCP interoperability qualification", () => {
  it("covers initialize, discovery, tool calls, notifications, and protocol errors", async () => {
    buildCount = 0;
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(QualifiedController);

    const initialized = await request(app, initialize("2025-06-18"));
    expect(initialized.status).toBe(200);
    expect(initialized.headers.get("content-type")).toContain("text/event-stream");
    const init = await readMessage(initialized);
    expect(init?.id).toBe(1);
    expect(init?.result.protocolVersion).toBe("2025-06-18");
    expect(init?.result.capabilities.tools).toBeDefined();
    expect(Object.keys(init?.result.capabilities ?? {})).toEqual(["tools"]);

    const listed = await request(app, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    });
    expect(listed.status).toBe(200);
    const listedTools = (await readMessage(listed))?.result.tools;
    expect(listedTools.map((tool: any) => tool.name)).toEqual([
      "echo",
      "structured-echo",
      "invalid-structured-output",
    ]);
    expect(listedTools.find((tool: any) => tool.name === "structured-echo").outputSchema)
      .toEqual({
        type: "object",
        properties: { value: { type: "string" } },
        required: ["value"],
        additionalProperties: false,
      });

    const called = await request(app, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "echo", arguments: { value: "round-trip" } },
    });
    expect(called.status).toBe(200);
    expect((await readMessage(called))?.result.content).toEqual([
      { type: "text", text: "round-trip" },
    ]);

    const validStructuredCall = await request(app, {
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: { name: "structured-echo", arguments: { value: "typed" } },
    });
    expect((await readMessage(validStructuredCall))?.result.structuredContent).toEqual({
      value: "typed",
    });

    const invalidStructuredCall = await request(app, {
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: { name: "invalid-structured-output", arguments: {} },
    });
    const invalidStructuredResult = await readMessage(invalidStructuredCall);
    expect(invalidStructuredResult?.result.isError).toBe(true);
    expect(invalidStructuredResult?.result.content[0].text).toContain(
      "Output validation error",
    );

    const invalidArguments = await request(app, {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "echo", arguments: { value: "x".repeat(41) } },
    });
    const invalidResult = await readMessage(invalidArguments);
    expect(invalidResult?.id).toBe(6);
    expect(invalidResult?.error ?? invalidResult?.result?.isError).toBeTruthy();

    const notification = await request(app, {
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    expect(notification.status).toBe(202);
    expect(await readMessage(notification)).toBeUndefined();

    const invalidTool = await request(app, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "missing-tool", arguments: {} },
    });
    expect(invalidTool.status).toBe(200);
    const error = await readMessage(invalidTool);
    expect(error?.id).toBe(4);
    expect(error?.error).toBeDefined();
    expect(buildCount).toBe(8);
  });

  it("covers every protocol revision advertised by the installed SDK", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(QualifiedController);

    for (const version of SUPPORTED_PROTOCOL_VERSIONS) {
      const supported = await request(app, initialize(version), {
        "mcp-protocol-version": version,
      });
      expect(supported.status).toBe(200);
      expect((await readMessage(supported))?.result.protocolVersion).toBe(version);
    }
  });

  it("observes the tested 2026 JSON envelope without claiming SDK revision support", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(QualifiedController);
    const modern = await app.test(
      new Request("http://localhost/mcp-qualified", {
        method: "POST",
        headers: {
          ...HEADERS,
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": "tools/list",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 9,
          method: "tools/list",
          params: {
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      }),
    );
    expect(modern.status).toBe(200);
    expect(modern.headers.get("content-type")).toContain("application/json");
    const modernBody = (await modern.json()) as JsonRpc;
    expect(modernBody.id).toBe(9);
    expect(modernBody.result.tools[0].name).toBe("echo");
  });

  it("blocks unauthorized tenant discovery and calls, and scopes authorized tool sets", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(TenantController);

    for (const message of [
      { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "alpha-summary", arguments: {} },
      },
    ]) {
      expect((await request(app, message)).status).toBe(401);
    }
    expect(
      (
        await request(
          app,
          { jsonrpc: "2.0", id: 7, method: "tools/list", params: {} },
          { authorization: "Bearer toString" },
        )
      ).status,
    ).toBe(401);

    const alphaHeaders = { authorization: "Bearer alpha" };
    const alphaList = await request(
      app,
      { jsonrpc: "2.0", id: 3, method: "tools/list", params: {} },
      alphaHeaders,
    );
    expect((await readMessage(alphaList))?.result.tools.map((tool: any) => tool.name)).toEqual([
      "alpha-summary",
    ]);

    const alphaDenied = await request(
      app,
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "beta-summary", arguments: {} },
      },
      alphaHeaders,
    );
    expect((await readMessage(alphaDenied))?.error).toBeDefined();

    const betaCall = await request(
      app,
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "beta-summary", arguments: {} },
      },
      { authorization: "Bearer beta" },
    );
    expect((await readMessage(betaCall))?.result.content[0].text).toBe("tenant-beta");
  });
});
