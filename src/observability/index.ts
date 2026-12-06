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

export interface HttpRequestOutcomeEvent {
  readonly type: "http.request.outcome";
  readonly correlationId: string;
  readonly routeId: string;
  readonly statusCode: number;
  readonly durationMs: number;
  readonly outcome: "success" | "short_circuit" | "unmatched_route" | "malformed_input" | "admission_rejected" | "error" | "cancelled";
}

export type ObservabilityEvent = McpToolOutcomeEvent | HttpRequestOutcomeEvent;
export type ObservabilitySink = (event: ObservabilityEvent) => void | Promise<void>;
export interface ObservabilityOptions {
  readonly sink: ObservabilitySink;
  readonly trustIncomingCorrelationId?: boolean;
  /** Accept W3C trace context only when the ingress is trusted. */
  readonly trustIncomingTraceContext?: boolean;
  /** Enable bounded in-process metric aggregation for HTTP and MCP events. */
  readonly metrics?: boolean;
}

/** @internal Per-Rossa bounded sink state. */
export interface ObservabilityRuntime {
  readonly options: ObservabilityOptions;
  inFlight: number;
  readonly metrics?: MetricsRegistry;
}

/** Fixed bounds keep the histogram layout stable and cheap to scrape. */
export const METRIC_HISTOGRAM_BOUNDS_MS = Object.freeze([1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000] as const);
const MAX_METRIC_SERIES = 256;
const outcomes = ["success", "short_circuit", "unmatched_route", "malformed_input", "admission_rejected", "error", "tool_error", "cancelled", "input_required"] as const;
export type MetricOutcome = typeof outcomes[number];

export interface MetricSnapshot {
  readonly scope: "app";
  readonly counters: Readonly<Record<string, number>>;
  readonly latencyMs: Readonly<Record<string, readonly number[]>>;
  readonly droppedSeries: number;
}

/** Bounded aggregate store. Labels are enums only; route and tool identifiers are deliberately omitted. */
export class MetricsRegistry {
  private readonly counters = new Map<string, number>();
  private readonly histograms = new Map<string, number[]>();
  private droppedSeries = 0;

  record(kind: "http" | "mcp" | "db", outcome: string, durationMs: number, operation?: "read" | "write" | "transaction"): void {
    const safeKind = kind;
    const safeOutcome = outcomes.includes(outcome as MetricOutcome) ? outcome : "error";
    const key = kind === "db" ? `db.${operation ?? "read"}.${safeOutcome}` : `${safeKind}.${safeOutcome}`;
    if (!this.counters.has(key) && this.counters.size >= MAX_METRIC_SERIES) {
      this.droppedSeries++;
      return;
    }
    this.counters.set(key, (this.counters.get(key) ?? 0) + 1);
    const hist = this.histograms.get(safeKind) ?? Array(METRIC_HISTOGRAM_BOUNDS_MS.length + 1).fill(0) as number[];
    let bucket = METRIC_HISTOGRAM_BOUNDS_MS.findIndex((bound) => durationMs <= bound);
    if (bucket < 0) bucket = hist.length - 1;
    hist[bucket] = hist[bucket]! + 1;
    this.histograms.set(safeKind, hist);
  }

  snapshot(): MetricSnapshot {
    return Object.freeze({
      scope: "app" as const,
      counters: Object.freeze(Object.fromEntries(this.counters)),
      latencyMs: Object.freeze(Object.fromEntries([...this.histograms].map(([key, value]) => [key, Object.freeze([...value])]))),
      droppedSeries: this.droppedSeries,
    });
  }
}

/** Explicit opt-in helper for timing a DB operation owned by the caller. */
export async function observeDatabase<T>(metrics: MetricsRegistry, operation: "read" | "write" | "transaction", run: () => T | PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try { const result = await run(); metrics.record("db", "success", Math.max(0, performance.now() - started), operation); return result; }
  catch (error) { metrics.record("db", "error", Math.max(0, performance.now() - started), operation); throw error; }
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
const validTraceparent = /^00-[0-9a-f]{32}-[0-9a-f]{16}-0[0-9a-f]$/;

export function resolveCorrelationId(request: Request, runtime: ObservabilityRuntime): string {
  const incoming = runtime.options.trustIncomingCorrelationId ? request.headers.get("x-request-id") : null;
  return incoming && validId.test(incoming) ? incoming : randomUUID();
}

export function trustedTraceContext(request: Request, runtime: ObservabilityRuntime): Readonly<{ traceparent: string; tracestate?: string }> | undefined {
  if (!runtime.options.trustIncomingTraceContext) return undefined;
  const traceparent = request.headers.get("traceparent");
  if (!traceparent || !validTraceparent.test(traceparent)) return undefined;
  const traceId = traceparent.slice(3, 35);
  const spanId = traceparent.slice(36, 52);
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return undefined;
  const rawState = request.headers.get("tracestate");
  if (!rawState) return Object.freeze({ traceparent });
  const members = rawState.split(",");
  if (rawState.length > 512 || members.length > 32 || members.some((member) => {
    const match = /^[ \t]*([a-z0-9][_0-9a-z*./-]{0,255}(?:@[a-z0-9][_0-9a-z*./-]{0,13})?)=([^,=]+)[ \t]*$/.exec(member);
    return !match || !/^[\x20-\x7e]+$/.test(match[2]!);
  })) return undefined;
  return Object.freeze({ traceparent, tracestate: rawState });
}

export function emitHttpOutcome(runtime: ObservabilityRuntime, correlationId: string, routeId: string, statusCode: number, durationMs: number, outcome: HttpRequestOutcomeEvent["outcome"]): void {
  emitEvent(runtime, Object.freeze({ type: "http.request.outcome", correlationId, routeId, statusCode, durationMs, outcome }));
}

export function createObservabilityRuntime(options?: ObservabilityOptions): ObservabilityRuntime | undefined {
  return options ? { options, inFlight: 0, ...(options.metrics ? { metrics: new MetricsRegistry() } : {}) } : undefined;
}

/** @internal Bind callback execution to its mounted HTTP exchange. */
export function runWithMcpExchange<T>(context: ctx, routeId: string, runtime: ObservabilityRuntime | undefined, run: () => T): T {
  const request = context.req.request;
  const correlationId = context.correlationId ?? (runtime ? resolveCorrelationId(request, runtime) : randomUUID());
  context.correlationId = correlationId;
  if (runtime) context.traceContext = trustedTraceContext(request, runtime);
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
  if (!runtime) return;
  const event: McpToolOutcomeEvent = Object.freeze({
    type: "mcp.tool.outcome",
    correlationId: exchange.correlationId,
    routeId: exchange.routeId,
    toolName: validToolName.test(toolName) ? toolName : "<unlabelled>",
    durationMs: Math.max(0, performance.now() - started),
    outcome,
  });
  runtime.metrics?.record("mcp", outcome, event.durationMs);
  emitEvent(runtime, event);
}

function emitEvent(runtime: ObservabilityRuntime, event: ObservabilityEvent): void {
  if (event.type === "http.request.outcome") runtime.metrics?.record("http", event.outcome, event.durationMs);
  if (runtime.inFlight >= 64) return;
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
