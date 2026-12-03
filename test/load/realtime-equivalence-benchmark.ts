import { loadBenchmarkRuntime } from "./candidate-package-runtime";
import { getFreePort } from "../helpers";
import { cpus, hostname, release } from "node:os";

const candidateRuntime = await loadBenchmarkRuntime();
const { Methods, Rossa, Websocket, route, wss } = candidateRuntime.exports as typeof import("../../src/index");
type ctx = import("../../src/index").ctx;
type wssMessage = import("../../src/index").wssMessage;

type ServerKind = "raw-bun" | "rossa";
type RealtimeWorkload = "sse" | "wss-echo" | "wss-broadcast";

const mode = process.env.BENCH_REALTIME_MODE ?? "both";
if (mode !== "both" && mode !== "raw-bun" && mode !== "rossa") {
  throw new Error("BENCH_REALTIME_MODE must be both, raw-bun, or rossa");
}
const sseClients = positiveInt("BENCH_REALTIME_SSE_CLIENTS", 5);
const sseIntervalMs = positiveInt("BENCH_REALTIME_SSE_INTERVAL_MS", 1_000);
const sseEventsPerClient = positiveInt("BENCH_REALTIME_SSE_EVENTS_PER_CLIENT", 2);
const sseWarmupEvents = positiveInt("BENCH_REALTIME_SSE_WARMUP_EVENTS", 1);
if (sseEventsPerClient < 2) throw new Error("BENCH_REALTIME_SSE_EVENTS_PER_CLIENT must be at least 2 to measure event intervals");
const wssClients = positiveInt("BENCH_REALTIME_WSS_CLIENTS", 20);
const wssDurationSeconds = positiveInt("BENCH_REALTIME_WSS_DURATION_SECONDS", 2);
const wssMessagesPerSecond = positiveInt("BENCH_REALTIME_WSS_MESSAGES_PER_SECOND", 50);
const wssWarmupMessages = positiveInt("BENCH_REALTIME_WSS_WARMUP_MESSAGES", wssMessagesPerSecond);
const deliveryTimeoutMs = positiveInt("BENCH_REALTIME_DELIVERY_TIMEOUT_MS", 15_000);
const samples = positiveInt("BENCH_REALTIME_SAMPLES", 3);
if (samples < 3) throw new Error("BENCH_REALTIME_SAMPLES must be at least 3");
if (wssClients < 2) throw new Error("BENCH_REALTIME_WSS_CLIENTS must be at least 2");

const measuredWssMessages = wssDurationSeconds * wssMessagesPerSecond;
const eventPayload = () => ({ kind: "tick" });

@route("/events")
class SseRoute extends Methods {
  event({ res }: ctx): Response {
    return res.event.eStream(() => ({ event: "tick", data: eventPayload() }), { interval: sseIntervalMs });
  }
}

@wss("/socket")
class EchoSocket extends Websocket {
  override message({ json }: wssMessage) {
    this.ws.send(JSON.stringify(json));
  }
}

@wss("/broadcast")
class BroadcastSocket extends Websocket {
  override open() {
    this.manager.subscribe("equivalence-room");
  }

  override message({ json }: wssMessage) {
    this.manager.broadcast(["equivalence-room"], JSON.stringify(json));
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

function shouldRun(kind: ServerKind): boolean {
  return mode === "both" || mode === kind;
}

function startServer(kind: ServerKind, workload: RealtimeWorkload, port: number) {
  const started = performance.now();
  if (kind === "raw-bun") {
    const rawBroadcastPeers = new Set<{ send(data: string): unknown }>();
    const server = workload === "sse"
      ? Bun.serve({
        hostname: "127.0.0.1",
        port,
        fetch(request) {
          if (new URL(request.url).pathname !== "/events") return new Response("Not found", { status: 404 });
          let timer: ReturnType<typeof setInterval> | undefined;
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              timer = setInterval(() => {
                const data = JSON.stringify(eventPayload());
                controller.enqueue(new TextEncoder().encode(`event: tick\ndata: ${data}\n\n`));
              }, sseIntervalMs);
              request.signal.addEventListener("abort", () => {
                if (timer) clearInterval(timer);
                try { controller.close(); } catch {}
              }, { once: true });
            },
            cancel() { if (timer) clearInterval(timer); },
          });
          return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" } });
        },
      })
      : Bun.serve({
        hostname: "127.0.0.1",
        port,
        fetch(request, nativeServer) {
          const pathname = new URL(request.url).pathname;
          if (pathname === (workload === "wss-echo" ? "/socket" : "/broadcast")) {
            if (nativeServer.upgrade(request)) return;
            return new Response("WebSocket upgrade failed", { status: 400 });
          }
          return new Response("Not found", { status: 404 });
        },
        websocket: {
          open(socket) {
            if (workload === "wss-broadcast") rawBroadcastPeers.add(socket);
          },
          close(socket) {
            rawBroadcastPeers.delete(socket);
          },
          message(socket, message) {
            const text = typeof message === "string" ? message : new TextDecoder().decode(message);
            const payload = JSON.stringify(JSON.parse(text));
            if (workload === "wss-echo") socket.send(payload);
            else for (const peer of rawBroadcastPeers) if (peer !== socket) peer.send(payload);
          },
        } });
    return { server, startupMs: performance.now() - started };
  }

  const app = new Rossa({ Encoding: "none" });
  if (workload === "sse") app.register(SseRoute);
  else if (workload === "wss-echo") app.registerWSS(EchoSocket);
  else app.registerWSS(BroadcastSocket);
  const server = app.serve({ hostname: "127.0.0.1", port });
  return { server, startupMs: performance.now() - started };
}

async function openSse(url: string, controller: AbortController) {
  const response = await fetch(url, { headers: { accept: "text/event-stream" }, signal: controller.signal });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
    throw new Error(`SSE returned unexpected response: ${response.status}`);
  }
  return response.body.getReader();
}

async function readSseEvent(reader: ReadableStreamDefaultReader<Uint8Array>, state: { buffer: string; decoder: TextDecoder }): Promise<number> {
  while (true) {
    const boundary = state.buffer.indexOf("\n\n");
    if (boundary >= 0) {
      const frame = state.buffer.slice(0, boundary);
      state.buffer = state.buffer.slice(boundary + 2);
      const eventLine = frame.split("\n").find((line) => line.startsWith("event: "));
      const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
      if (eventLine !== "event: tick" || !dataLine) throw new Error(`Unexpected SSE frame: ${frame}`);
      if (dataLine.slice(6) !== '{"kind":"tick"}') throw new Error(`Unexpected SSE event bytes: ${dataLine}`);
      return performance.now();
    }
    const chunk = await reader.read();
    if (chunk.done) throw new Error("SSE stream ended before expected event count");
    state.buffer += state.decoder.decode(chunk.value, { stream: true });
  }
}

async function consumeSse(url: string, count: number): Promise<number[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), deliveryTimeoutMs);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    reader = await openSse(url, controller);
    const state = { buffer: "", decoder: new TextDecoder() };
    const arrivals: number[] = [];
    for (let i = 0; i < count; i += 1) {
      arrivals.push(await readSseEvent(reader, state));
    }
    return arrivals;
  } finally {
    controller.abort();
    await reader?.cancel().catch(() => {});
    clearTimeout(timeout);
  }
}

async function runSseClient(kind: ServerKind, sample: number, url: string) {
    const warmupExpectedEvents = sseClients * sseWarmupEvents;
    const warmupStreams = await Promise.allSettled(
      Array.from({ length: sseClients }, () => consumeSse(url, sseWarmupEvents)),
    );
    const warmupReceivedEvents = warmupStreams.reduce(
      (total, result) => total + (result.status === "fulfilled" ? result.value.length : 0),
      0,
    );
    const warmupErrors = warmupStreams.filter((result) => result.status === "rejected").length;
    if (warmupErrors || warmupReceivedEvents !== warmupExpectedEvents) {
      throw new Error(kind + " SSE warm-up: expected " + warmupExpectedEvents + ", received " + warmupReceivedEvents + ", errors=" + warmupErrors);
    }
    const rssBefore = process.memoryUsage().rss;
    const cpuBefore = process.cpuUsage();
    console.log("__REALTIME_MEASURE_START__");
    const started = performance.now();
    const streams = await Promise.all(Array.from({ length: sseClients }, () => consumeSse(url, sseEventsPerClient)));
    const elapsedMs = performance.now() - started;
    const cpu = process.cpuUsage(cpuBefore);
    const rssAfter = process.memoryUsage().rss;
    const arrivals = streams.flat();
    const interEventIntervals = streams.flatMap((stream) => stream.slice(1).map((arrival, index) => arrival - stream[index]!));
    const expectedEvents = sseClients * sseEventsPerClient;
    if (arrivals.length !== expectedEvents || interEventIntervals.length !== sseClients * (sseEventsPerClient - 1)) {
      throw new Error(`${kind} SSE received ${arrivals.length}/${expectedEvents} events`);
    }
    return {
      workload: "sse" as const, server: kind, sample, clients: sseClients,
      intervalMs: sseIntervalMs, warmupEventsPerClient: sseWarmupEvents,
      warmupExpectedEvents, warmupReceivedEvents, warmupErrors, expectedEvents,
      receivedEvents: arrivals.length, errors: 0, elapsedSeconds: round(elapsedMs / 1_000, 3),
      eventsPerSecond: round(arrivals.length / (elapsedMs / 1_000), 2),
      interEventIntervalMs: latencyStats(interEventIntervals), generatorCpuMs: round((cpu.user + cpu.system) / 1_000, 2),
      generatorRssBeforeMiB: round(rssBefore / 1024 / 1024, 2), generatorRssAfterMiB: round(rssAfter / 1024 / 1024, 2),
    };
}

async function runSse(kind: ServerKind, sample: number) {
  const port = await getFreePort();
  const { server, startupMs } = startServer(kind, "sse", port);
  try {
    const client = await runClientProcess({ workload: "sse", server: kind, sample, endpoint: `http://127.0.0.1:${server.port}/events` });
    return { ...client.result, startupMs: round(startupMs, 3), ...client.serverResources };
  } finally { await server.stop(true); }
}

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error("Timed out opening benchmark socket")), deliveryTimeoutMs);
    socket.addEventListener("open", () => { clearTimeout(timeoutId); resolve(); }, { once: true });
    socket.addEventListener("error", () => { clearTimeout(timeoutId); reject(new Error("Benchmark WebSocket handshake failed")); }, { once: true });
  });
}

async function runWssClient(kind: ServerKind, workload: "wss-echo" | "wss-broadcast", sample: number, endpoint: string) {
  const sockets: WebSocket[] = [];
  const warmupExpected = new Map<string, Set<number>>();
  const warmupReceived = new Map<string, Set<number>>();
  const expected = new Map<string, Set<number>>();
  const received = new Map<string, Set<number>>();
  const latencies: number[] = [];
  const warmupErrors: string[] = [];
  const errors: string[] = [];
  let resolveWarmupDelivery!: () => void;
  const allWarmupDelivered = new Promise<void>((resolve) => { resolveWarmupDelivery = resolve; });
  let resolveDelivery!: () => void;
  const allDelivered = new Promise<void>((resolve) => { resolveDelivery = resolve; });
  const warmupExpectedDeliveries = wssWarmupMessages * (workload === "wss-echo" ? 1 : wssClients - 1);
  const expectedDeliveries = measuredWssMessages * (workload === "wss-echo" ? 1 : wssClients - 1);
  let warmupReceivedDeliveries = 0;
  let receivedDeliveries = 0;
  let warmupTimedOut = false;
  let measuredStarted = false;
  let timedOut = false;
  try {
    const clients = await Promise.all(Array.from({ length: wssClients }, async () => {
      const socket = new WebSocket(endpoint);
      sockets.push(socket);
      await waitForOpen(socket);
      return socket;
    }));
    clients.forEach((socket, recipient) => {
      socket.addEventListener("message", (event) => {
        const text = String(event.data);
        let phase: "warmup" | "measured";
        try {
          phase = JSON.parse(text).phase === "warmup" ? "warmup" : "measured";
        } catch {
          (measuredStarted ? errors : warmupErrors).push("Received an unexpected payload");
          return;
        }
        const phaseExpected = phase === "warmup" ? warmupExpected : expected;
        const phaseReceived = phase === "warmup" ? warmupReceived : received;
        const phaseErrors = phase === "warmup" ? warmupErrors : errors;
        const expectedRecipients = phaseExpected.get(text);
        if (!expectedRecipients) { phaseErrors.push("Received an unexpected payload"); return; }
        const recipients = phaseReceived.get(text) ?? new Set<number>();
        phaseReceived.set(text, recipients);
        if (!expectedRecipients.has(recipient) || recipients.has(recipient)) {
          phaseErrors.push("Payload reached an unexpected recipient or arrived more than once");
          return;
        }
        recipients.add(recipient);
        if (phase === "warmup") {
          warmupReceivedDeliveries += 1;
          if (warmupReceivedDeliveries >= warmupExpectedDeliveries) resolveWarmupDelivery();
        } else {
          receivedDeliveries += 1;
          const sentAt = JSON.parse(text).sentAt as number;
          latencies.push(performance.now() - sentAt);
          if (receivedDeliveries >= expectedDeliveries) resolveDelivery();
        }
      });
    });
    const delayMs = 1_000 / wssMessagesPerSecond;
    for (let id = 0; id < wssWarmupMessages; id += 1) {
      const sender = id % clients.length;
      const payload = JSON.stringify({ phase: "warmup", id, sentAt: performance.now() });
      const recipients = workload === "wss-echo"
        ? [sender]
        : clients.map((_, index) => index).filter((index) => index !== sender);
      warmupExpected.set(payload, new Set(recipients));
      clients[sender]!.send(payload);
      await Bun.sleep(delayMs);
    }
    const warmupDelivered = await completesBeforeTimeout(allWarmupDelivered);
    warmupTimedOut = !warmupDelivered;
    if (!warmupTimedOut) {
      for (const [payload, recipients] of warmupExpected) {
        const actual = warmupReceived.get(payload);
        if (!actual || actual.size !== recipients.size || [...recipients].some((recipient) => !actual.has(recipient))) {
          warmupErrors.push("Incorrect delivery set for warm-up message " + JSON.parse(payload).id);
        }
      }
    }
    if (warmupTimedOut || warmupErrors.length || warmupReceivedDeliveries !== warmupExpectedDeliveries) {
      throw new Error(kind + " " + workload + " warm-up: expected " + warmupExpectedDeliveries + ", received " + warmupReceivedDeliveries + ", timedOut=" + warmupTimedOut + ", errors=" + warmupErrors.slice(0, 3).join("; "));
    }
    const rssBefore = process.memoryUsage().rss;
    const cpuBefore = process.cpuUsage();
    const started = performance.now();
    measuredStarted = true;
    console.log("__REALTIME_MEASURE_START__");
    for (let id = 0; id < measuredWssMessages; id += 1) {
      const sender = id % clients.length;
      const payload = JSON.stringify({ phase: "measured", id, sentAt: performance.now() });
      const recipients = workload === "wss-echo"
        ? [sender]
        : clients.map((_, index) => index).filter((index) => index !== sender);
      expected.set(payload, new Set(recipients));
      clients[sender]!.send(payload);
      await Bun.sleep(delayMs);
    }
    const delivered = await completesBeforeTimeout(allDelivered);
    timedOut = !delivered;
    const elapsedMs = performance.now() - started;
    const cpu = process.cpuUsage(cpuBefore);
    const rssAfter = process.memoryUsage().rss;
    if (!timedOut) {
      for (const [payload, recipients] of expected) {
        const actual = received.get(payload);
        if (!actual || actual.size !== recipients.size || [...recipients].some((recipient) => !actual.has(recipient))) {
          errors.push(`Incorrect delivery set for message ${JSON.parse(payload).id}`);
        }
      }
    }
    if (timedOut || errors.length || warmupErrors.length || receivedDeliveries !== expectedDeliveries) {
      throw new Error(`${kind} ${workload}: expected ${expectedDeliveries}, received ${receivedDeliveries}, timedOut=${timedOut}, errors=${errors.slice(0, 3).join("; ")}, warmupErrors=${warmupErrors.slice(0, 3).join("; ")}`);
    }
    return {
      workload, server: kind, sample, clients: wssClients,
      durationSeconds: wssDurationSeconds, targetMessagesPerSecond: wssMessagesPerSecond,
      warmupMessages: wssWarmupMessages, warmupExpectedDeliveries, warmupReceivedDeliveries, warmupErrors: warmupErrors.length,
      sentMessages: measuredWssMessages, senderIncluded: workload === "wss-echo",
      expectedDeliveries, receivedDeliveries, errors: errors.length,
      elapsedSeconds: round(elapsedMs / 1_000, 3), deliveriesPerSecond: round(receivedDeliveries / (elapsedMs / 1_000), 2),
      latencyMs: latencyStats(latencies), generatorCpuMs: round((cpu.user + cpu.system) / 1_000, 2),
      generatorRssBeforeMiB: round(rssBefore / 1024 / 1024, 2), generatorRssAfterMiB: round(rssAfter / 1024 / 1024, 2),
    };
  } finally {
    for (const socket of sockets) socket.close();
  }
}

async function runWss(kind: ServerKind, workload: "wss-echo" | "wss-broadcast", sample: number) {
  const port = await getFreePort();
  const { server, startupMs } = startServer(kind, workload, port);
  const endpoint = `ws://127.0.0.1:${server.port}${workload === "wss-echo" ? "/socket" : "/broadcast"}`;
  try {
    const client = await runClientProcess({ workload, server: kind, sample, endpoint });
    return { ...client.result, startupMs: round(startupMs, 3), ...client.serverResources };
  } finally { await server.stop(true); }
}

type RealtimeClientTask = { workload: RealtimeWorkload; server: ServerKind; sample: number; endpoint: string };

async function runClientProcess(task: RealtimeClientTask) {
  const child = Bun.spawn([process.execPath, import.meta.path, "--realtime-client", JSON.stringify(task)], {
    stdout: "pipe", stderr: "pipe",
  });
  const reader = child.stdout.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let started = false;
  let serverCpuBefore: ReturnType<typeof process.cpuUsage> | undefined;
  let serverRssBefore = 0;
  let stdout = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const text = decoder.decode(chunk.value, { stream: true });
      stdout += text;
      pending += text;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (line === "__REALTIME_MEASURE_START__" && !started) {
          started = true;
          serverCpuBefore = process.cpuUsage();
          serverRssBefore = process.memoryUsage().rss;
        }
      }
    }
    if (pending === "__REALTIME_MEASURE_START__" && !started) {
      started = true;
      serverCpuBefore = process.cpuUsage();
      serverRssBefore = process.memoryUsage().rss;
    }
    const exitCode = await child.exited;
    const stderr = await new Response(child.stderr).text();
    if (exitCode !== 0) throw new Error(`Realtime client exited ${exitCode}: ${stderr.trim() || stdout.trim()}`);
    const resultLine = stdout.split("\n").find((line) => line.startsWith("__REALTIME_RESULT__"));
    if (!started || !serverCpuBefore || !resultLine) throw new Error(`Realtime client did not complete measurement protocol: ${stderr.trim() || stdout.trim()}`);
    const serverCpu = process.cpuUsage(serverCpuBefore);
    return {
      result: JSON.parse(resultLine.slice("__REALTIME_RESULT__".length)),
      serverResources: {
        serverCpuMs: round((serverCpu.user + serverCpu.system) / 1_000, 2),
        serverRssBeforeMiB: round(serverRssBefore / 1024 / 1024, 2),
        serverRssAfterMiB: round(process.memoryUsage().rss / 1024 / 1024, 2),
      },
    };
  } catch (error) {
    child.kill();
    await child.exited;
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

function latencyStats(values: number[]) {
  return { p50: round(percentile(values, 0.5), 3), p95: round(percentile(values, 0.95), 3), p99: round(percentile(values, 0.99), 3) };
}

async function completesBeforeTimeout(promise: Promise<void>): Promise<boolean> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.then(() => true),
      new Promise<boolean>((resolve) => { timeout = setTimeout(() => resolve(false), deliveryTimeoutMs); }),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

if (process.argv[2] === "--realtime-client") {
  const task = JSON.parse(process.argv[3] ?? "{}") as RealtimeClientTask;
  const result = task.workload === "sse"
    ? await runSseClient(task.server, task.sample, task.endpoint)
    : await runWssClient(task.server, task.workload, task.sample, task.endpoint);
  console.log(`__REALTIME_RESULT__${JSON.stringify(result)}`);
} else {
  const resultRows: Awaited<ReturnType<typeof runSse>>[] | any[] = [];
  for (const workload of ["sse", "wss-echo", "wss-broadcast"] as const) {
    for (const kind of ["raw-bun", "rossa"] as const) {
      if (!shouldRun(kind)) continue;
      for (let sample = 1; sample <= samples; sample += 1) {
        resultRows.push(workload === "sse" ? await runSse(kind, sample) : await runWss(kind, workload, sample));
      }
    }
  }

console.log(JSON.stringify({
  metadata: {
    schemaVersion: 2,
    commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
    bun: Bun.version, os: `${process.platform}-${process.arch} ${release()}`, host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported", logicalCpuCount: cpus().length, mode, samples,
    config: { sseClients, sseIntervalMs, sseEventsPerClient, sseWarmupEvents, wssClients, wssDurationSeconds, wssMessagesPerSecond, wssWarmupMessages, deliveryTimeoutMs },
    notes: [
      "Each raw Bun or Rossa server runs in the parent; a child process owns all realtime clients and protocol measurements.",
      "generatorCpuMs and generatorRss*MiB cover the child client process; serverCpuMs and serverRss*MiB cover the parent server process around the measured client interval. Neither process metric includes the other process. Schema version 2 replaces the former combined processCpuMs/rss fields with these separately labeled metrics.",
      "SSE peers emit identical event bytes (event: tick, data: {\"kind\":\"tick\"}), interval and per-client warmup/measured counts; inter-event intervals are measured directly from client arrival times, without claiming server-to-client latency.",
      "WSS echo sends each message only to its sender; broadcast sends to every other connected client and excludes the sender.",
      "Raw Bun uses native ServerWebSocket.send for echo and sender-excluding broadcast; Rossa routes preserve the received JSON text and use its topic broadcast API.",
      "Each sample starts a fresh server and client set. WSS warm-up defaults to one second of target messages, is delivered before measurement, and is excluded from measured counters and resource samples.",
    ],
    ...candidateRuntime.metadata,
  }, results: resultRows,
}, null, 2));
}
