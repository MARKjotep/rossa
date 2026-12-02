import { describe, expect, it } from "bun:test";
import {
  McpController,
  McpServer,
  Rossa,
  authBearer,
  mcp,
  use,
  z,
} from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-06-18",
  authorization: "Bearer tenant-a",
};

const authorizeTenant = authBearer((context: ctx, token) => {
  if (token !== "tenant-a") return false;
  context.data.tenant = "tenant-a";
  return true;
});

let builds = 0;
let calls = 0;
let requestSignal: AbortSignal | undefined;
let callbackCompleted = false;
let releaseUnawareWork: (() => void) | undefined;

@mcp("/mcp-cancellation-contract")
@use(authorizeTenant)
class CancellationContractController extends McpController {
  build(server: McpServer, context: ctx) {
    builds += 1;
    requestSignal = context.req.request.signal;
    server.registerTool(
      "bounded-work",
      { inputSchema: z.object({ value: z.string().max(8) }) },
      async ({ value }) => {
        calls += 1;
        return { content: [{ type: "text", text: value }] };
      },
    );
    server.registerTool("unaware-work", {}, async () => {
      calls += 1;
      await new Promise<void>((resolve) => (releaseUnawareWork = resolve));
      callbackCompleted = true;
      return { content: [{ type: "text", text: "work completed" }] };
    });
  }
}

function callTool(
  app: Rossa,
  name: string,
  args: Record<string, unknown> = {},
  authorization = HEADERS.authorization,
  signal?: AbortSignal,
): Promise<Response> {
  return app.test(
    new Request("http://localhost/mcp-cancellation-contract", {
      method: "POST",
      headers: { ...HEADERS, authorization },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
      ...(signal ? { signal } : {}),
    }),
  );
}

async function result(response: Response): Promise<any> {
  const body = await response.text();
  const dataLine = body.split("\n").find((line) => line.startsWith("data: "));
  return JSON.parse(dataLine ? dataLine.slice("data: ".length) : body);
}

describe("MCP authorization and cancellation boundary", () => {
  it("authorizes the exchange before tool setup and enforces declared input bounds", async () => {
    builds = 0;
    calls = 0;
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(CancellationContractController);

    expect((await callTool(app, "bounded-work", { value: "ok" }, "Bearer wrong")).status).toBe(401);
    expect(builds).toBe(0);
    expect(calls).toBe(0);

    const accepted = await callTool(app, "bounded-work", { value: "bounded" });
    expect(accepted.status).toBe(200);
    expect((await result(accepted)).result.content[0].text).toBe("bounded");

    const oversized = await callTool(app, "bounded-work", { value: "x".repeat(9) });
    expect(oversized.status).toBe(200);
    expect((await result(oversized)).result.isError).toBe(true);
    expect(calls).toBe(1);
  });

  it("passes the request signal through while leaving non-cooperative tool work running", async () => {
    builds = 0;
    calls = 0;
    requestSignal = undefined;
    callbackCompleted = false;
    releaseUnawareWork = undefined;
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(CancellationContractController);
    const abort = new AbortController();
    const responsePromise = callTool(app, "unaware-work", {}, undefined, abort.signal);

    while (!releaseUnawareWork) await Promise.resolve();
    expect(requestSignal === abort.signal).toBe(true);
    expect(calls).toBe(1);
    abort.abort();
    expect((requestSignal as AbortSignal | undefined)?.aborted).toBe(true);
    expect(callbackCompleted).toBe(false);
    (releaseUnawareWork as (() => void) | undefined)?.();

    const response = await responsePromise;
    expect(callbackCompleted).toBe(true);
    expect(response.status).toBe(200);
    // The request signal reaches app code; the disconnected exchange has no
    // response body to consume after its caller aborts.
    expect(await response.text()).toBe("");
  });
});
