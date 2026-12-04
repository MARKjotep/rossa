import { describe, expect, it } from "bun:test";
import { observeMcpTool } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { createObservabilityRuntime, runWithMcpExchange, type McpToolOutcomeEvent } from "../../src/observability";

function setup(sink: (event: McpToolOutcomeEvent) => void | Promise<void>, headers: Record<string, string> = {}, trustIncomingCorrelationId = false, requestSignal?: AbortSignal) {
  const context = { req: { request: new Request("http://localhost/mcp", { headers, ...(requestSignal ? { signal: requestSignal } : {}) }) } } as ctx;
  const events: McpToolOutcomeEvent[] = [];
  const runtime = createObservabilityRuntime({ sink: (event) => { if (event.type === "mcp.tool.outcome") { events.push(event); return sink(event); } }, trustIncomingCorrelationId });
  const run = <T>(name: string, callback: () => T | PromiseLike<T>, signal?: AbortSignal) =>
    runWithMcpExchange(context, "/api/mcp", runtime, () => observeMcpTool(context, name, callback as () => any, signal));
  return { context, events, runtime: runtime!, run };
}

function trackAbortListeners(signal: AbortSignal) {
  let added = 0;
  let removed = 0;
  const add = signal.addEventListener.bind(signal) as (...args: any[]) => void;
  const remove = signal.removeEventListener.bind(signal) as (...args: any[]) => void;
  signal.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) => {
    if (type === "abort") added++;
    return add(type, listener, options);
  }) as typeof signal.addEventListener;
  signal.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) => {
    if (type === "abort") removed++;
    return remove(type, listener, options);
  }) as typeof signal.removeEventListener;
  return { get added() { return added; }, get removed() { return removed; } };
}

describe("MCP tool outcome observer", () => {
  it("classifies returns and failures while preserving callback results and errors", async () => {
    const state = setup(() => {});
    const normal = { content: [] };
    expect(await state.run("normal", () => normal)).toBe(normal);
    expect(await state.run("tool-error", () => ({ content: [], isError: true }))).toMatchObject({ isError: true });
    await state.run("input", () => ({ resultType: "input_required" }));
    const thrown = new Error("private sentinel");
    await expect(state.run("throw", () => { throw thrown; })).rejects.toBe(thrown);
    await expect(state.run("reject", async () => { throw thrown; })).rejects.toBe(thrown);
    const hostileResult = Object.defineProperty({}, "resultType", { get() { throw new Error("marker sentinel"); } });
    expect(await state.run("hostile-result", () => hostileResult)).toBe(hostileResult);
    expect(state.events.map((event) => event.outcome)).toEqual(["success", "tool_error", "input_required", "error", "error", "error"]);
    expect(state.events.every((event) => Number.isFinite(event.durationMs) && event.durationMs >= 0)).toBe(true);
    expect(Object.keys(state.events[0]!).sort()).toEqual(["correlationId", "durationMs", "outcome", "routeId", "toolName", "type"]);
    expect(state.events[0]!.routeId).toBe("/api/mcp");
    expect(JSON.stringify(state.events)).not.toContain("sentinel");
  });

  it("uses generated IDs by default and validates trusted incoming IDs", async () => {
    const generated = setup(() => {}, { "x-request-id": "caller-id" });
    await generated.run("x", () => ({}));
    expect(generated.events[0]!.correlationId).not.toBe("caller-id");
    expect(generated.events[0]!.correlationId).toMatch(/^[0-9a-f-]{36}$/);

    for (const [header, expected] of [["good_ID-1", "good_ID-1"], ["bad id", undefined], ["first, second", undefined]] as const) {
      const trusted = setup(() => {}, { "x-request-id": header }, true);
      await trusted.run("x", () => ({}));
      if (expected) expect(trusted.events[0]!.correlationId).toBe(expected);
      else expect(trusted.events[0]!.correlationId).not.toBe(header);
    }
  });

  it("isolates concurrent app and exchange state", async () => {
    const appA = setup(() => {}, { "x-request-id": "exchange-A" }, true);
    const appB = setup(() => {}, { "x-request-id": "exchange-B" }, true);
    await Promise.all([
      appA.run("from-a", async () => { await Promise.resolve(); return { content: [] }; }),
      appB.run("from-b", async () => { await Promise.resolve(); return { content: [] }; }),
    ]);
    expect(appA.events).toHaveLength(1);
    expect(appB.events).toHaveLength(1);
    expect(appA.events[0]!.correlationId).toBe("exchange-A");
    expect(appB.events[0]!.correlationId).toBe("exchange-B");
    expect(appA.runtime).not.toBe(appB.runtime);
  });

  it("shares one correlation ID across callbacks in the same exchange", async () => {
    const state = setup(() => {});
    await runWithMcpExchange(state.context, "/api/mcp", state.runtime, async () => {
      await observeMcpTool(state.context, "first", () => ({ content: [] }));
      await observeMcpTool(state.context, "second", () => ({ content: [] }));
    });
    expect(state.events.map((event) => event.toolName)).toEqual(["first", "second"]);
    expect(state.events[0]!.correlationId).toBe(state.events[1]!.correlationId);
  });

  it("emits cancellation once and preserves eventual callback settlement", async () => {
    const state = setup(() => {});
    const abort = new AbortController();
    let finish!: (value: { content: [] }) => void;
    const pending = state.run("pending", () => new Promise((resolve) => { finish = resolve; }), abort.signal);
    abort.abort("private reason");
    expect(state.events.map((event) => event.outcome)).toEqual(["cancelled"]);
    const value = { content: [] as [] };
    finish(value);
    expect(await pending).toBe(value);
    expect(state.events).toHaveLength(1);
    expect(JSON.stringify(state.events)).not.toContain("private reason");

    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await state.run("already", () => ({}), alreadyAborted.signal);
    expect(state.events.at(-1)!.outcome).toBe("cancelled");

    const settleFirst = new AbortController();
    await state.run("settled", () => ({ content: [] }), settleFirst.signal);
    settleFirst.abort();
    expect(state.events.at(-1)!.outcome).toBe("success");
  });

  it("removes both abort listeners immediately when cancellation wins a pending callback", async () => {
    const httpAbort = new AbortController();
    const sdkAbort = new AbortController();
    const httpTracked = trackAbortListeners(httpAbort.signal);
    const sdkTracked = trackAbortListeners(sdkAbort.signal);
    const state = setup(() => {}, {}, false, httpAbort.signal);
    let release!: (value: { content: [] }) => void;
    const pending = state.run("pending", () => new Promise((resolve) => { release = resolve; }), sdkAbort.signal);

    expect(httpTracked.added).toBe(1);
    expect(sdkTracked.added).toBe(1);
    sdkAbort.abort("private sdk reason");
    expect(state.events.map((event) => event.outcome)).toEqual(["cancelled"]);
    expect(httpTracked.removed).toBe(1);
    expect(sdkTracked.removed).toBe(1);
    httpAbort.abort("private http reason");
    expect(state.events).toHaveLength(1);

    const value = { content: [] as [] };
    release(value);
    expect(await pending).toBe(value);
    expect(state.events).toHaveLength(1);
  });

  it("bounds outstanding sink deliveries and resumes after a slot clears", async () => {
    let release!: () => void;
    const state = setup(() => new Promise<void>((resolve) => { release = resolve; }));
    for (let i = 0; i < 64; i++) await state.run(`tool-${i}`, () => ({}));
    expect(state.events).toHaveLength(64);
    await state.run("dropped", () => ({}));
    expect(state.events).toHaveLength(64);
    release();
    await Promise.resolve();
    await state.run("resumed", () => ({}));
    expect(state.events).toHaveLength(65);
  });

  it("falls back for invalid tool labels and contains sink errors", async () => {
    const state = setup(() => { throw new Error("sink sentinel"); });
    await expect(state.run("bad label".repeat(20), () => "ok")).resolves.toBe("ok");
    expect(state.events[0]!.toolName).toBe("<unlabelled>");
    expect(state.runtime.inFlight).toBe(0);

    const hostile = setup(() => Object.defineProperty({}, "then", { get() { throw new Error("then sentinel"); } }) as Promise<void>);
    await expect(hostile.run("safe", () => "preserved")).resolves.toBe("preserved");
    expect(hostile.runtime.inFlight).toBe(0);

    const rejected = setup(() => Promise.reject(new Error("async sink sentinel")));
    await expect(rejected.run("safe", () => "still preserved")).resolves.toBe("still preserved");
    await Promise.resolve();
    expect(rejected.runtime.inFlight).toBe(0);
  });
});
