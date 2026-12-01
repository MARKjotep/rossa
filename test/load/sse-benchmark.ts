import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";
import { cpus, hostname, release } from "node:os";

const clientCount = positiveInt("BENCH_SSE_CLIENTS", 5);
const intervalMs = positiveInt("BENCH_SSE_INTERVAL_MS", 1_000);
const eventsPerClient = positiveInt("BENCH_SSE_EVENTS_PER_CLIENT", 2);
const warmupEvents = positiveInt("BENCH_SSE_WARMUP_EVENTS", 1);
const samples = positiveInt("BENCH_SSE_SAMPLES", 3);
if (samples < 3) throw new Error("BENCH_SSE_SAMPLES must be at least 3");
if (intervalMs < 1_000) throw new Error("eStream enforces a 1,000 ms minimum interval");

@route("/events")
class EventRoute extends Methods {
  event({ res }: ctx): Response {
    return res.event.eStream(
      () => ({ event: "tick", data: { sentAt: performance.now() } }),
      { interval: intervalMs },
    );
  }
}

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!;
}

async function openStream(url: string, controller: AbortController) {
  const response = await fetch(url, {
    headers: { accept: "text/event-stream" },
    signal: controller.signal,
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
    throw new Error(`SSE returned unexpected response: ${response.status}`);
  }
  return response.body.getReader();
}

async function nextEvent(reader: ReadableStreamDefaultReader<Uint8Array>, state: { buffer: string; decoder: TextDecoder }) {
  while (true) {
    const boundary = state.buffer.indexOf("\n\n");
    if (boundary >= 0) {
      const frame = state.buffer.slice(0, boundary);
      state.buffer = state.buffer.slice(boundary + 2);
      const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
      if (dataLine) return JSON.parse(dataLine.slice(6)) as { sentAt: number };
      continue;
    }
    const chunk = await reader.read();
    if (chunk.done) throw new Error("SSE stream ended before expected event count");
    state.buffer += state.decoder.decode(chunk.value, { stream: true });
  }
}

async function consume(url: string, count: number): Promise<number[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  const reader = await openStream(url, controller);
  const state = { buffer: "", decoder: new TextDecoder() };
  const latencies: number[] = [];
  try {
    for (let i = 0; i < count; i += 1) {
      const event = await nextEvent(reader, state);
      latencies.push(performance.now() - event.sentAt);
    }
  } finally {
    controller.abort();
    clearTimeout(timeout);
  }
  return latencies;
}

const results = [];
for (let sample = 0; sample < samples; sample += 1) {
  const port = await getFreePort();
  const startupStarted = performance.now();
  const app = new Rossa({ Encoding: "none" });
  app.register(EventRoute);
  const server = app.serve({ hostname: "127.0.0.1", port });
  const startupMs = performance.now() - startupStarted;
  const url = `http://127.0.0.1:${server.port}/events`;
  try {
    await consume(url, warmupEvents);
    const rssBefore = process.memoryUsage().rss;
    const cpuBefore = process.cpuUsage();
    const started = performance.now();
    const streams = await Promise.all(Array.from({ length: clientCount }, () => consume(url, eventsPerClient)));
    const elapsedMs = performance.now() - started;
    const cpu = process.cpuUsage(cpuBefore);
    const rssAfter = process.memoryUsage().rss;
    const latencies = streams.flat();
    const expectedEvents = clientCount * eventsPerClient;
    results.push({
      sample: sample + 1,
      startupMs: Number(startupMs.toFixed(3)),
      clients: clientCount,
      intervalMs,
      expectedEvents,
      receivedEvents: latencies.length,
      errors: expectedEvents - latencies.length,
      errorRate: (expectedEvents - latencies.length) / expectedEvents,
      elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
      eventsPerSecond: Number((latencies.length / (elapsedMs / 1_000)).toFixed(2)),
      eventLatencyMs: {
        p50: Number(percentile(latencies, 0.5).toFixed(3)),
        p95: Number(percentile(latencies, 0.95).toFixed(3)),
        p99: Number(percentile(latencies, 0.99).toFixed(3)),
      },
      processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
      rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
      rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    });
  } finally {
    await server.stop(true);
  }
}

console.log(JSON.stringify({
  metadata: {
    commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
    bun: Bun.version,
    os: `${process.platform}-${process.arch} ${release()}`,
    host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported",
    logicalCpuCount: cpus().length,
    workload: "Rossa eStream SSE endpoint, concurrent localhost clients, interval events then client abort.",
    clientCount,
    intervalMs,
    eventsPerClient,
    warmupEvents,
    samples,
    note: "Same-process localhost server and clients; this is a bounded stream delivery baseline, not a peer implementation comparison.",
  },
  results,
}, null, 2));

if (results.some((result) => result.errors > 0)) process.exitCode = 1;
