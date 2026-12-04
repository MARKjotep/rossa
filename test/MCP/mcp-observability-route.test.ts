import { describe, expect, it } from "bun:test";
import { McpController, McpServer, Rossa, header, observeMcpTool, mcp, z } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import type { HttpRequestOutcomeEvent, McpToolOutcomeEvent, ObservabilityEvent } from "../../src/observability";
import { getFreePort } from "../free-port";

const headers = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-06-18",
};
let sdkCallbackSignal: unknown;
let callbackCorrelationId: string | undefined;

@mcp("/mcp")
class ObservedController extends McpController {
  build(server: McpServer, context: ctx) {
    server.registerTool("echo", { inputSchema: z.object({ value: z.string().min(2) }) },
      async ({ value }, mcpReq) => {
        sdkCallbackSignal = (mcpReq as typeof mcpReq & { signal?: AbortSignal }).signal;
        callbackCorrelationId = context.correlationId;
        return observeMcpTool(context, "echo", () => ({ content: [{ type: "text", text: `callback-output-secret:${value}` }] }),
          (mcpReq as typeof mcpReq & { signal?: AbortSignal }).signal);
      });
    server.registerTool("invalid-output", { outputSchema: z.object({ value: z.string() }) }, async () =>
      observeMcpTool(context, "invalid-output", () => ({ content: [], structuredContent: { value: 42 } }) as any));
  }
}

async function call(app: Rossa, name: string, args: Record<string, unknown>, requestId: string | null = "request-1", callerMetadata?: string, origin?: URL) {
  const request = new Request("http://localhost/api/mcp", {
    method: "POST",
    headers: { ...headers, ...(requestId === null ? {} : { "x-request-id": requestId }), ...(callerMetadata ? { "x-caller-metadata": callerMetadata } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  });
  return origin ? fetch(new URL("/api/mcp", origin), request) : app.test(request);
}

async function read(response: Response): Promise<any> {
  const body = await response.text();
  const data = body.split("\n").find((line) => line.startsWith("data: "));
  return JSON.parse(data ? data.slice(6) : body);
}

describe("mounted MCP outcome events", () => {
  it("uses one request correlation ID across callback, MCP, and HTTP outcomes", async () => {
    const events: ObservabilityEvent[] = [];
    const app = new Rossa({ basePath: "/api", observability: { sink: (event) => { events.push(event); }, trustIncomingCorrelationId: true } });
    app.registerMCP(ObservedController);
    const server = app.serve({ port: await getFreePort(), hostname: "127.0.0.1" });

    try {
      const cases: Array<[string | null, string | null]> = [[null, null], ["invalid id", null], ["trusted-1", "trusted-1"]];
      for (const [requestId, expected] of cases) {
        callbackCorrelationId = undefined;
        const before = events.length;
        const response = await call(app, "echo", { value: "valid" }, requestId, undefined, server.url);
        expect(response.status).toBe(200);
        const exchangeEvents = events.slice(before);
        const mcp = exchangeEvents.find((event): event is McpToolOutcomeEvent => event.type === "mcp.tool.outcome");
        const http = exchangeEvents.find((event): event is HttpRequestOutcomeEvent => event.type === "http.request.outcome");
        expect(mcp).toBeDefined();
        expect(http).toBeDefined();
        expect(callbackCorrelationId).toBeTruthy();
        expect(mcp!.correlationId).toBe(callbackCorrelationId!);
        expect(http!.correlationId).toBe(callbackCorrelationId!);
        if (expected) expect(callbackCorrelationId!).toBe(expected);
        else expect(callbackCorrelationId).not.toBe(requestId);
      }
    } finally {
      server.stop(true);
    }

    const untrustedEvents: ObservabilityEvent[] = [];
    const untrustedApp = new Rossa({ basePath: "/api", observability: { sink: (event) => { untrustedEvents.push(event); } } });
    untrustedApp.registerMCP(ObservedController);
    const untrustedServer = untrustedApp.serve({ port: await getFreePort(), hostname: "127.0.0.1" });
    try {
      callbackCorrelationId = undefined;
      await call(untrustedApp, "echo", { value: "valid" }, "untrusted-id", undefined, untrustedServer.url);
      const untrustedMcp = untrustedEvents.find((event): event is McpToolOutcomeEvent => event.type === "mcp.tool.outcome");
      const untrustedHttp = untrustedEvents.find((event): event is HttpRequestOutcomeEvent => event.type === "http.request.outcome");
      expect(callbackCorrelationId).toBeTruthy();
      expect(callbackCorrelationId).not.toBe("untrusted-id");
      expect(untrustedMcp?.correlationId).toBe(callbackCorrelationId);
      expect(untrustedHttp?.correlationId).toBe(callbackCorrelationId);
    } finally {
      untrustedServer.stop(true);
    }
  });

  it("correlates actual callbacks and excludes SDK input rejects and unknown tools", async () => {
    sdkCallbackSignal = undefined;
    const events: McpToolOutcomeEvent[] = [];
    const app = new Rossa({ basePath: "/api", observability: { sink: (event) => { if (event.type === "mcp.tool.outcome") events.push(event); }, trustIncomingCorrelationId: true } });
    app.registerMCP(ObservedController);

    const good = await call(app, "echo", { value: "tool-argument-secret" }, "request-1", "caller-metadata-secret");
    const goodResult = (await read(good)).result;
    expect(goodResult.content[0].text).toBe("callback-output-secret:tool-argument-secret");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "mcp.tool.outcome", correlationId: "request-1", routeId: "/api/mcp", toolName: "echo", outcome: "success" });
    expect(sdkCallbackSignal).toBeUndefined();
    expect(Object.keys(events[0]!).sort()).toEqual(["correlationId", "durationMs", "outcome", "routeId", "toolName", "type"]);
    expect(JSON.stringify(events[0])).not.toContain("tool-argument-secret");
    expect(JSON.stringify(events[0])).not.toContain("callback-output-secret");
    expect(JSON.stringify(events[0])).not.toContain("caller-metadata-secret");

    const noSinkApp = new Rossa({ basePath: "/api" });
    noSinkApp.registerMCP(ObservedController);
    const noSinkResult = (await read(await call(noSinkApp, "echo", { value: "tool-argument-secret" }, "request-1", "caller-metadata-secret"))).result;
    expect(noSinkResult).toEqual(goodResult);

    const invalid = await call(app, "echo", { value: "x" });
    expect((await read(invalid)).result.isError).toBe(true);
    const unknown = await call(app, "unknown", {});
    expect((await read(unknown)).error).toBeDefined();
    expect(events).toHaveLength(1);

    const invalidOutput = await call(app, "invalid-output", {});
    const outputBody = await read(invalidOutput);
    expect(outputBody.error || outputBody.result?.isError).toBeTruthy();
    expect(events.at(-1)!.toolName).toBe("invalid-output");
    expect(events.at(-1)!.outcome).toBe("success");
  });

  it("does not emit an event when a configured app guard denies the request", async () => {
    const events: McpToolOutcomeEvent[] = [];
    const app = new Rossa({ basePath: "/api", observability: { sink: (event) => { if (event.type === "mcp.tool.outcome") events.push(event); } } });
    app.use(header("x-required-key"));
    app.registerMCP(ObservedController);

    const denied = await call(app, "echo", { value: "valid" });
    expect(denied.status).toBe(401);
    expect(events).toHaveLength(0);
  });
});
