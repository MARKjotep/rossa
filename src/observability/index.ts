import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import type { ctx } from "@/http/ctx";
import type { CallToolResult, InputRequiredResult } from "@modelcontextprotocol/server";

export interface McpToolOutcomeEvent {
  readonly type: "mcp.tool.outcome";
  readonly correlationId: string;
  readonly routeId: string;
  readonly toolName: string;
  readonly durationMs: number;
  readonly outcome: "success" | "tool_error" | "error" | "cancelled" | "input_required";
}

export type ObservabilityEvent = McpToolOutcomeEvent;
export type ObservabilitySink = (event: ObservabilityEvent) => void | Promise<void>;
export interface ObservabilityOptions {
  readonly sink: ObservabilitySink;
  readonly trustIncomingCorrelationId?: boolean;
}

/** @internal Per-Rossa bounded sink state. */
export interface ObservabilityRuntime {
  readonly options: ObservabilityOptions;
  inFlight: number;
}

interface Exchange {
  readonly context: ctx;
  readonly routeId: string;
  readonly correlationId: string;
  readonly signal: AbortSignal;
  readonly runtime: ObservabilityRuntime | undefined;
}

const exchangeStorage = new AsyncLocalStorage<Exchange>();
const validId = /^[A-Za-z0-9_-]{1,64}$/;
const validToolName = /^[A-Za-z0-9_.-]{1,128}$/;

export function createObservabilityRuntime(options?: ObservabilityOptions): ObservabilityRuntime | undefined {
  return options ? { options, inFlight: 0 } : undefined;
}

/** @internal Bind callback execution to its mounted HTTP exchange. */
export function runWithMcpExchange<T>(context: ctx, routeId: string, runtime: ObservabilityRuntime | undefined, run: () => T): T {
  const request = context.req.request;
  const incoming = runtime?.options.trustIncomingCorrelationId
    ? request.headers.get("x-request-id")
    : null;
  const correlationId = incoming && validId.test(incoming) ? incoming : randomUUID();
  return exchangeStorage.run({ context, routeId, correlationId, signal: request.signal, runtime }, run);
}

function classify(result: unknown): McpToolOutcomeEvent["outcome"] {
  try {
    if (result !== null && typeof result === "object") {
      const value = result as { resultType?: unknown; isError?: unknown };
      if (value.resultType === "input_required") return "input_required";
      if (value.isError === true) return "tool_error";
    }
    return "success";
  } catch {
    return "error";
  }
}

function emit(exchange: Exchange, toolName: string, started: number, outcome: McpToolOutcomeEvent["outcome"]): void {
  const runtime = exchange.runtime;
  if (!runtime || runtime.inFlight >= 64) return;
  const event: McpToolOutcomeEvent = Object.freeze({
    type: "mcp.tool.outcome",
    correlationId: exchange.correlationId,
    routeId: exchange.routeId,
    toolName: validToolName.test(toolName) ? toolName : "<unlabelled>",
    durationMs: Math.max(0, performance.now() - started),
    outcome,
  });
  runtime.inFlight++;
  let delivery: void | Promise<void>;
  try {
    delivery = runtime.options.sink(event);
  } catch {
    runtime.inFlight--;
    return;
  }
  let then: unknown;
  try {
    then = delivery && (delivery as Promise<void>).then;
  } catch {
    runtime.inFlight--;
    return;
  }
  if (typeof then === "function") {
    Promise.resolve(delivery).then(
      () => { runtime.inFlight--; },
      () => { runtime.inFlight--; },
    );
  } else {
    runtime.inFlight--;
  }
}

/** Observe one SDK tool callback while preserving its value or exception. */
export async function observeMcpTool<T extends CallToolResult | InputRequiredResult>(context: ctx, toolName: string, run: () => T | PromiseLike<T>, signal?: AbortSignal): Promise<T> {
  const exchange = exchangeStorage.getStore();
  if (!exchange || exchange.context !== context || !exchange.runtime) return await run();

  const started = performance.now();
  const httpSignal = exchange.signal;
  const signals = signal && signal !== httpSignal ? [httpSignal, signal] : [httpSignal];
  let settled = false;
  let terminal = false;
  const listening: AbortSignal[] = [];
  const removeAbortListeners = () => {
    for (const item of listening.splice(0)) item.removeEventListener("abort", onAbort);
  };
  const finish = (outcome: McpToolOutcomeEvent["outcome"]) => {
    if (terminal) return;
    terminal = true;
    removeAbortListeners();
    emit(exchange, toolName, started, outcome);
  };
  const onAbort = () => { if (!settled) finish("cancelled"); };
  for (const item of signals) {
    if (item.aborted) { onAbort(); break; }
    item.addEventListener("abort", onAbort, { once: true });
    listening.push(item);
  }
  try {
    const value = await run();
    settled = true;
    finish(classify(value));
    return value;
  } catch (error) {
    settled = true;
    finish("error");
    throw error;
  } finally {
    removeAbortListeners();
  }
}
