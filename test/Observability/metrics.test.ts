import { describe, expect, test } from "bun:test";
import { createObservabilityRuntime, emitHttpOutcome, MetricsRegistry, METRIC_HISTOGRAM_BOUNDS_MS, observeDatabase } from "../../src/observability";
import { WSSMAN } from "../../src/wss/config.wss";
import { Methods, Rossa, route } from "../../src";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../free-port";

@route("/metrics-shutdown")
class MetricsShutdownRoute extends Methods {
  get({ res }: ctx): Response { return res.text("ok"); }
}

describe("bounded metrics", () => {
  test("uses fixed histogram bounds and never retains caller supplied identifiers", () => {
    const metrics = new MetricsRegistry();
    for (let i = 0; i < 10_000; i++) metrics.record("http", "success", i, undefined);
    const snapshot = metrics.snapshot();
    expect(snapshot.scope).toBe("app");
    expect(snapshot.counters).toEqual({ "http.success": 10_000 });
    expect(snapshot.latencyMs.http).toHaveLength(METRIC_HISTOGRAM_BOUNDS_MS.length + 1);
    expect(Object.keys(snapshot.counters)).toEqual(["http.success"]);
    expect(snapshot.droppedSeries).toBe(0);
  });

  test("records explicit DB operations and preserves result and failure", async () => {
    const metrics = new MetricsRegistry();
    const value = await observeDatabase(metrics, "read", () => 42);
    expect(value).toBe(42);
    await expect(observeDatabase(metrics, "transaction", () => { throw new Error("secret SQL text"); })).rejects.toThrow("secret SQL text");
    const snapshot = metrics.snapshot();
    expect(snapshot.counters["db.read.success"]).toBe(1);
    expect(snapshot.counters["db.transaction.error"]).toBe(1);
    expect(JSON.stringify(snapshot)).not.toContain("secret SQL text");
  });

  test("caps pending sink work at 64 without throwing from event recording", async () => {
    let calls = 0;
    const pending: Array<() => void> = [];
    const runtime = createObservabilityRuntime({ sink: () => {
      calls++;
      return new Promise<void>((resolve) => pending.push(resolve));
    } })!;
    for (let i = 0; i < 100; i++) {
      expect(() => emitHttpOutcome(runtime, `id-${i}`, "/registered", 200, 1, "success")).not.toThrow();
    }
    expect(calls).toBe(64);
    expect(runtime.inFlight).toBe(64);
    for (const resolve of pending) resolve();
    await Promise.resolve();
    expect(runtime.inFlight).toBe(0);
  });

  test("collects HTTP duration buckets and marks WSS values process-wide", () => {
    const runtime = createObservabilityRuntime({ metrics: true, sink: () => undefined })!;
    emitHttpOutcome(runtime, "correlation-is-not-a-label", "/items/:itemId", 200, 12, "success");
    const app = runtime.metrics!.snapshot();
    expect(app.counters).toEqual({ "http.success": 1 });
    expect(app.latencyMs.http?.reduce((sum, count) => sum + count, 0)).toBe(1);
    const wss = WSSMAN.metricsSnapshot();
    expect(wss.scope).toBe("process");
    expect(Object.keys(wss).sort()).toEqual(["activeConnections", "queuedHistorySaves", "rooms", "scope"]);
  });

  test("does not wait for pending sink promises during shutdown", async () => {
    let finishSink: (() => void) | undefined;
    let sinkCalls = 0;
    const app = new Rossa({ observability: { metrics: true, sink: () => {
      sinkCalls++;
      return new Promise<void>((resolve) => { finishSink = resolve; });
    } } });
    app.register(MetricsShutdownRoute);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    const response = await fetch(new URL("/metrics-shutdown", server.url));
    expect(await response.text()).toBe("ok");
    expect(sinkCalls).toBe(1);
    await app.lifecycle.shutdown();
    expect(app.getMetrics()?.app.counters["http.success"]).toBe(1);
    finishSink?.();
  });

  test("leaves disabled metrics absent and DB work uninstrumented", async () => {
    const app = new Rossa();
    expect(app.getMetrics()).toBeUndefined();
    expect(await app.observeDatabase("read", () => "value")).toBe("value");
    expect(app.getMetrics()).toBeUndefined();
  });
});
