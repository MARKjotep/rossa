import { Methods, Rossa, Websocket, route, wss } from "../../src/index";
import type { ctx } from "../../src/index";
import { cpus, hostname, release } from "node:os";
import { getFreePort } from "../helpers";

type ServerKind = "raw-bun" | "rossa";
type ClientTask = {
  server: ServerKind;
  sample: number;
  endpoint: string;
  sseClients: number;
  wssClients: number;
  rampConnectionsPerSecond: number;
  maxOpenConcurrency: number;
  connectionTimeoutMs: number;
  holdSeconds: number;
  heartbeatIntervalMs: number;
  httpIdleTimeoutSeconds: number;
  generatorFetchMaxHttpRequests: number;
  retries: number;
};

const mode = process.env.BENCH_MIXED_MODE ?? "both";
if (mode !== "both" && mode !== "raw-bun" && mode !== "rossa") {
  throw new Error("BENCH_MIXED_MODE must be both, raw-bun, or rossa");
}
const totalClients = positiveInt("BENCH_MIXED_TOTAL_CLIENTS", 5_000, 10_000);
const requestedSseClients = process.env.BENCH_MIXED_SSE_CLIENTS === undefined
  ? undefined
  : positiveInt("BENCH_MIXED_SSE_CLIENTS", 1, 10_000);
const requestedWssClients = process.env.BENCH_MIXED_WSS_CLIENTS === undefined
  ? undefined
  : positiveInt("BENCH_MIXED_WSS_CLIENTS", 1, 10_000);
const sseClients = requestedSseClients ?? (requestedWssClients === undefined ? Math.ceil(totalClients / 2) : totalClients - requestedWssClients);
const wssClients = requestedWssClients ?? totalClients - sseClients;
if (!Number.isSafeInteger(sseClients) || sseClients < 1 || sseClients > 10_000) throw new Error("BENCH_MIXED_SSE_CLIENTS must resolve to an integer between 1 and 10000");
if (!Number.isSafeInteger(wssClients) || wssClients < 1 || wssClients > 10_000) throw new Error("BENCH_MIXED_WSS_CLIENTS must resolve to an integer between 1 and 10000");
if (sseClients + wssClients !== totalClients) {
  throw new Error("BENCH_MIXED_SSE_CLIENTS + BENCH_MIXED_WSS_CLIENTS must equal BENCH_MIXED_TOTAL_CLIENTS");
}
const generatorFetchMaxHttpRequests = Math.max(256, sseClients);
if (!Number.isSafeInteger(generatorFetchMaxHttpRequests) || generatorFetchMaxHttpRequests > 65_535) {
  throw new Error("BUN_CONFIG_MAX_HTTP_REQUESTS for the SSE generator must be an integer between 256 and 65535 and at least the configured SSE client count");
}
const rampConnectionsPerSecond = positiveInt("BENCH_MIXED_RAMP_CONNECTIONS_PER_SECOND", 100, 1_000);
const maxOpenConcurrency = positiveInt("BENCH_MIXED_MAX_OPEN_CONCURRENCY", 200, 1_000);
const connectionTimeoutMs = positiveInt("BENCH_MIXED_CONNECTION_TIMEOUT_MS", 10_000, 60_000);
const holdSeconds = positiveInt("BENCH_MIXED_HOLD_SECONDS", 10, 3_600);
const heartbeatIntervalMs = positiveInt("BENCH_MIXED_SSE_HEARTBEAT_INTERVAL_MS", 30_000, 3_600_000);
const httpIdleTimeoutMarginMs = 10_000;
const minimumHttpIdleTimeoutSeconds = Math.ceil((heartbeatIntervalMs + httpIdleTimeoutMarginMs) / 1_000);
if (minimumHttpIdleTimeoutSeconds > 255) {
  throw new Error("BENCH_MIXED_SSE_HEARTBEAT_INTERVAL_MS must leave at least 10 seconds of margin within Bun's 255-second HTTP idle-timeout limit");
}
const httpIdleTimeoutSeconds = positiveInt(
  "BENCH_MIXED_HTTP_IDLE_TIMEOUT_SECONDS",
  Math.min(255, minimumHttpIdleTimeoutSeconds + 5),
  255,
);
if (httpIdleTimeoutSeconds * 1_000 < heartbeatIntervalMs + httpIdleTimeoutMarginMs) {
  throw new Error(`BENCH_MIXED_HTTP_IDLE_TIMEOUT_SECONDS must be at least ${minimumHttpIdleTimeoutSeconds} to exceed the SSE heartbeat by 10 seconds`);
}
const retries = boundedInt("BENCH_MIXED_CONNECTION_RETRIES", 1, 0, 3);
const samples = positiveInt("BENCH_MIXED_SAMPLES", 3, 20);
if (samples < 3) throw new Error("BENCH_MIXED_SAMPLES must be at least 3");

@route("/events")
class CapacitySseRoute extends Methods {
  event({ res }: ctx): Response {
    let timer: ReturnType<typeof setInterval> | undefined;
    return res.event.readableStream((controller) => {
      controller.enqueue(new TextEncoder().encode(": connected\n\n"));
      timer = setInterval(() => controller.enqueue(new TextEncoder().encode(": heartbeat\n\n")), heartbeatIntervalMs);
    }, () => {
      if (timer) clearInterval(timer);
    });
  }
}

@wss("/socket")
class CapacitySocket extends Websocket {}

function positiveInt(name: string, fallback: number, maximum: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}`);
  }
  return value;
}

function boundedInt(name: string, fallback: number, minimum: number, maximum: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  return value;
}

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

function shouldRun(kind: ServerKind): boolean {
  return mode === "both" || mode === kind;
}

function startServer(kind: ServerKind, port: number) {
  const started = performance.now();
  if (kind === "raw-bun") {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port,
      idleTimeout: httpIdleTimeoutSeconds,
      fetch(request, nativeServer) {
        if (new URL(request.url).pathname === "/events") {
          let timer: ReturnType<typeof setInterval> | undefined;
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(": connected\n\n"));
              timer = setInterval(() => controller.enqueue(new TextEncoder().encode(": heartbeat\n\n")), heartbeatIntervalMs);
              request.signal.addEventListener("abort", () => {
                if (timer) clearInterval(timer);
                try { controller.close(); } catch {}
              }, { once: true });
            },
            cancel() { if (timer) clearInterval(timer); },
          });
          return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" } });
        }
        if (new URL(request.url).pathname === "/socket") {
          if (nativeServer.upgrade(request)) return;
          return new Response("WebSocket upgrade failed", { status: 400 });
        }
        return new Response("Not found", { status: 404 });
      },
      websocket: { message() {} },
    });
    return { server, startupMs: performance.now() - started };
  }

  const app = new Rossa({ Encoding: "none" });
  app.register(CapacitySseRoute);
  app.registerWSS(CapacitySocket);
  const server = app.serve({ hostname: "127.0.0.1", port, idleTimeout: httpIdleTimeoutSeconds });
  return { server, startupMs: performance.now() - started };
}

type OpenedClient = { protocol: "sse" | "wss"; wasDropped(): boolean; close(): Promise<void> };

async function openSse(url: string, timeoutMs: number): Promise<OpenedClient> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { headers: { accept: "text/event-stream" }, signal: controller.signal });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/event-stream") || !response.body) {
      throw new Error(`SSE returned unexpected response: ${response.status}`);
    }
    clearTimeout(timeout);
    const reader = response.body.getReader();
    let closed = false;
    let dropped = false;
    const readNext = async () => {
      try {
        while (!closed) {
          const result = await reader.read();
          if (result.done) { dropped = !closed; return; }
        }
      } catch { if (!closed) dropped = true; }
    };
    void readNext();
    return {
      protocol: "sse",
      wasDropped: () => dropped,
      async close() {
        if (closed) return;
        closed = true;
        controller.abort();
        await reader.cancel().catch(() => {});
      },
    };
  } catch (error) {
    clearTimeout(timeout);
    controller.abort();
    throw error;
  }
}

async function openWss(url: string, timeoutMs: number): Promise<OpenedClient> {
  return await new Promise<OpenedClient>((resolve, reject) => {
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Timed out opening benchmark WebSocket"));
    }, timeoutMs);
    socket.addEventListener("open", () => {
      clearTimeout(timeout);
      let closed = false;
      let dropped = false;
      socket.addEventListener("close", () => { if (!closed) dropped = true; });
      socket.addEventListener("error", () => { if (!closed) dropped = true; });
      resolve({
        protocol: "wss",
        wasDropped: () => dropped,
        async close() {
          if (closed) return;
          closed = true;
          if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
            await new Promise<void>((done) => {
              let finished = false;
              const finish = () => {
                if (finished) return;
                finished = true;
                clearTimeout(fallback);
                done();
              };
              const fallback = setTimeout(finish, 1_000);
              socket.addEventListener("close", finish, { once: true });
              socket.close();
            });
          }
        },
      });
    }, { once: true });
    socket.addEventListener("error", () => {
      clearTimeout(timeout);
      reject(new Error("Benchmark WebSocket handshake failed"));
    }, { once: true });
  });
}

async function openWithRetry(protocol: "sse" | "wss", url: string, task: ClientTask) {
  let attempts = 0;
  while (true) {
    attempts += 1;
    try {
      const client = protocol === "sse"
        ? await openSse(url, task.connectionTimeoutMs)
        : await openWss(url, task.connectionTimeoutMs);
      return { client, attempts };
    } catch (error) {
      if (attempts > task.retries) return { error: error instanceof Error ? error.message : String(error), attempts };
    }
  }
}

async function openRampBatch(protocol: "sse" | "wss", firstIndex: number, count: number, task: ClientTask, clients: OpenedClient[]) {
  let cursor = firstIndex;
  const outcomes: { protocol: "sse" | "wss"; opened: boolean; attempts: number; error?: string }[] = [];
  const worker = async () => {
    while (cursor < firstIndex + count) {
      const index = cursor++;
      const protocolEndpoint = protocol === "sse"
        ? task.endpoint + "/events"
        : task.endpoint.replace(/^http:/, "ws:").replace(/^https:/, "wss:") + "/socket";
      const result = await openWithRetry(protocol, protocolEndpoint, task);
      if (result.client) clients.push(result.client);
      outcomes.push({
        protocol,
        opened: Boolean(result.client),
        attempts: result.attempts,
        ...(result.error === undefined ? {} : { error: result.error }),
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(task.maxOpenConcurrency, count) }, worker));
  return outcomes;
}

async function runClient(task: ClientTask) {
  const clients: OpenedClient[] = [];
  const failedByProtocol = { sse: 0, wss: 0 };
  let retriesUsed = 0;
  const rampStarted = performance.now();
  const generatorRampCpuBefore = process.cpuUsage();
  const generatorRampRssBefore = process.memoryUsage().rss;
  console.log("__MIXED_RAMP_START__");
  const buckets = Math.ceil(Math.max(task.sseClients, task.wssClients) / task.rampConnectionsPerSecond);
  const outcomeRows: { protocol: "sse" | "wss"; opened: boolean; attempts: number; error?: string }[] = [];
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = performance.now();
    const sseFrom = bucket * task.rampConnectionsPerSecond;
    const wssFrom = bucket * task.rampConnectionsPerSecond;
    const [sseResults, wssResults] = await Promise.all([
      openRampBatch("sse", sseFrom, Math.max(0, Math.min(task.rampConnectionsPerSecond, task.sseClients - sseFrom)), task, clients),
      openRampBatch("wss", wssFrom, Math.max(0, Math.min(task.rampConnectionsPerSecond, task.wssClients - wssFrom)), task, clients),
    ]);
    outcomeRows.push(...sseResults, ...wssResults);
    const elapsed = performance.now() - start;
    if (bucket + 1 < buckets && elapsed < 1_000) await Bun.sleep(1_000 - elapsed);
  }
  const rampSeconds = (performance.now() - rampStarted) / 1_000;
  const generatorRampCpu = process.cpuUsage(generatorRampCpuBefore);
  const generatorRampRssAfter = process.memoryUsage().rss;
  for (const outcome of outcomeRows) {
    retriesUsed += outcome.attempts - 1;
    if (!outcome.opened) failedByProtocol[outcome.protocol] += 1;
  }
  const openedSse = outcomeRows.filter((row) => row.protocol === "sse" && row.opened).length;
  const openedWss = outcomeRows.filter((row) => row.protocol === "wss" && row.opened).length;
  console.log("__MIXED_PLATEAU_START__");
  const plateauStarted = performance.now();
  const generatorPlateauCpuBefore = process.cpuUsage();
  const generatorPlateauRssBefore = process.memoryUsage().rss;
  await Bun.sleep(task.holdSeconds * 1_000);
  const plateauSeconds = (performance.now() - plateauStarted) / 1_000;
  const generatorPlateauCpu = process.cpuUsage(generatorPlateauCpuBefore);
  const generatorPlateauRssAfter = process.memoryUsage().rss;
  console.log("__MIXED_PLATEAU_END__");
  const droppedSse = clients.filter((client) => client.protocol === "sse" && client.wasDropped()).length;
  const droppedWss = clients.filter((client) => client.protocol === "wss" && client.wasDropped()).length;
  const cleanupStarted = performance.now();
  await Promise.all(clients.map((client) => client.close()));
  const cleanupSeconds = (performance.now() - cleanupStarted) / 1_000;
  const closedSse = openedSse - droppedSse;
  const closedWss = openedWss - droppedWss;
  return {
    workload: "mixed-open-connections",
    server: task.server,
    sample: task.sample,
    configuredTotalClients: task.sseClients + task.wssClients,
    configuredSseClients: task.sseClients,
    configuredWssClients: task.wssClients,
    openedSse,
    openedWss,
    openedTotal: openedSse + openedWss,
    failedSse: failedByProtocol.sse,
    failedWss: failedByProtocol.wss,
    failedTotal: failedByProtocol.sse + failedByProtocol.wss,
    droppedSse,
    droppedWss,
    droppedTotal: droppedSse + droppedWss,
    exactTargetReached: openedSse === task.sseClients && openedWss === task.wssClients,
    retriesUsed,
    rampConnectionsPerSecond: task.rampConnectionsPerSecond,
    maxOpenConcurrency: task.maxOpenConcurrency,
    rampSeconds: round(rampSeconds, 3),
    plateauSeconds: round(plateauSeconds, 3),
    plateauOpenSse: openedSse - droppedSse,
    plateauOpenWss: openedWss - droppedWss,
    cleanupClosedSse: closedSse,
    cleanupClosedWss: closedWss,
    cleanupSeconds: round(cleanupSeconds, 3),
    generatorRampCpuMs: round((generatorRampCpu.user + generatorRampCpu.system) / 1_000, 2),
    generatorRampRssBeforeMiB: round(generatorRampRssBefore / 1024 / 1024, 2),
    generatorRampRssAfterMiB: round(generatorRampRssAfter / 1024 / 1024, 2),
    generatorPlateauCpuMs: round((generatorPlateauCpu.user + generatorPlateauCpu.system) / 1_000, 2),
    generatorPlateauRssBeforeMiB: round(generatorPlateauRssBefore / 1024 / 1024, 2),
    generatorPlateauRssAfterMiB: round(generatorPlateauRssAfter / 1024 / 1024, 2),
    heartbeatIntervalMs: task.heartbeatIntervalMs,
    httpIdleTimeoutSeconds: task.httpIdleTimeoutSeconds,
    generatorFetchMaxHttpRequests: task.generatorFetchMaxHttpRequests,
    applicationMessagesSent: 0,
    errors: outcomeRows.filter((row) => !row.opened).slice(0, 10).map((row) => `${row.protocol}: ${row.error ?? "open failed"}`),
  };
}

async function runClientProcess(task: ClientTask) {
  const child = Bun.spawn([process.execPath, import.meta.path, "--mixed-client", JSON.stringify(task)], {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, BUN_CONFIG_MAX_HTTP_REQUESTS: String(task.generatorFetchMaxHttpRequests) },
  });
  const reader = child.stdout.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let stdout = "";
  let rampStarted = false;
  let plateauStarted = false;
  let serverRampCpuBefore: ReturnType<typeof process.cpuUsage> | undefined;
  let serverRampRssBefore = 0;
  let serverRampCpuMs: number | undefined;
  let serverRampRssAfter = 0;
  let serverPlateauCpuBefore: ReturnType<typeof process.cpuUsage> | undefined;
  let serverPlateauRssBefore = 0;
  let serverPlateauCpuMs: number | undefined;
  let serverPlateauRssAfter = 0;
  let plateauEnded = false;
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
        if (line === "__MIXED_RAMP_START__" && !rampStarted) {
          rampStarted = true;
          serverRampCpuBefore = process.cpuUsage();
          serverRampRssBefore = process.memoryUsage().rss;
        }
        if (line === "__MIXED_PLATEAU_START__" && !plateauStarted) {
          plateauStarted = true;
          if (serverRampCpuBefore) {
            const rampCpu = process.cpuUsage(serverRampCpuBefore);
            serverRampCpuMs = round((rampCpu.user + rampCpu.system) / 1_000, 2);
          }
          serverRampRssAfter = process.memoryUsage().rss;
          serverPlateauCpuBefore = process.cpuUsage();
          serverPlateauRssBefore = process.memoryUsage().rss;
        }
        if (line === "__MIXED_PLATEAU_END__" && !plateauEnded && serverPlateauCpuBefore) {
          plateauEnded = true;
          const plateauCpu = process.cpuUsage(serverPlateauCpuBefore);
          serverPlateauCpuMs = round((plateauCpu.user + plateauCpu.system) / 1_000, 2);
          serverPlateauRssAfter = process.memoryUsage().rss;
        }
      }
    }
    if (pending === "__MIXED_RAMP_START__" && !rampStarted) {
      rampStarted = true;
      serverRampCpuBefore = process.cpuUsage();
      serverRampRssBefore = process.memoryUsage().rss;
    }
    if (pending === "__MIXED_PLATEAU_START__" && !plateauStarted) {
      plateauStarted = true;
      if (serverRampCpuBefore) {
        const rampCpu = process.cpuUsage(serverRampCpuBefore);
        serverRampCpuMs = round((rampCpu.user + rampCpu.system) / 1_000, 2);
      }
      serverRampRssAfter = process.memoryUsage().rss;
      serverPlateauCpuBefore = process.cpuUsage();
      serverPlateauRssBefore = process.memoryUsage().rss;
    }
    if (pending === "__MIXED_PLATEAU_END__" && !plateauEnded && serverPlateauCpuBefore) {
      plateauEnded = true;
      const plateauCpu = process.cpuUsage(serverPlateauCpuBefore);
      serverPlateauCpuMs = round((plateauCpu.user + plateauCpu.system) / 1_000, 2);
      serverPlateauRssAfter = process.memoryUsage().rss;
    }
    const exitCode = await child.exited;
    const stderr = await new Response(child.stderr).text();
    const resultLine = stdout.split("\n").find((line) => line.startsWith("__MIXED_RESULT__"));
    if (exitCode !== 0 || !rampStarted || !plateauStarted || !plateauEnded || !serverRampCpuBefore || !serverPlateauCpuBefore || !resultLine) {
      throw new Error(`Mixed realtime client exited ${exitCode}: ${stderr.trim() || stdout.trim()}`);
    }
    return {
      result: JSON.parse(resultLine.slice("__MIXED_RESULT__".length)),
      serverResources: {
        serverRampCpuMs,
        serverRampRssBeforeMiB: round(serverRampRssBefore / 1024 / 1024, 2),
        serverRampRssAfterMiB: round(serverRampRssAfter / 1024 / 1024, 2),
        serverPlateauCpuMs,
        serverPlateauRssBeforeMiB: round(serverPlateauRssBefore / 1024 / 1024, 2),
        serverPlateauRssAfterMiB: round(serverPlateauRssAfter / 1024 / 1024, 2),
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

async function runSample(kind: ServerKind, sample: number) {
  const port = await getFreePort();
  const { server, startupMs } = startServer(kind, port);
  const task: ClientTask = {
    server: kind,
    sample,
    endpoint: `http://127.0.0.1:${server.port}`,
    sseClients,
    wssClients,
    rampConnectionsPerSecond,
    maxOpenConcurrency,
    connectionTimeoutMs,
    holdSeconds,
    heartbeatIntervalMs,
    httpIdleTimeoutSeconds,
    generatorFetchMaxHttpRequests,
    retries,
  };
  try {
    const measured = await runClientProcess(task);
    return { ...measured.result, startupMs: round(startupMs, 3), ...measured.serverResources };
  } finally {
    await server.stop(true);
  }
}

if (process.argv[2] === "--mixed-client") {
  const task = JSON.parse(process.argv[3] ?? "{}") as ClientTask;
  const result = await runClient(task);
  console.log(`__MIXED_RESULT__${JSON.stringify(result)}`);
} else {
  const rows: any[] = [];
  for (const kind of ["raw-bun", "rossa"] as const) {
    if (!shouldRun(kind)) continue;
    for (let sample = 1; sample <= samples; sample += 1) rows.push(await runSample(kind, sample));
  }
  console.log(JSON.stringify({
    metadata: {
      schemaVersion: 1,
      commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
      bun: Bun.version,
      os: `${process.platform}-${process.arch} ${release()}`,
      host: hostname(),
      cpu: cpus()[0]?.model ?? "unreported",
      logicalCpuCount: cpus().length,
      mode,
      samples,
      config: { totalClients, sseClients, wssClients, rampConnectionsPerSecond, maxOpenConcurrency, connectionTimeoutMs, retries, holdSeconds, heartbeatIntervalMs, httpIdleTimeoutSeconds, generatorFetchMaxHttpRequests },
      notes: [
        "The 50/50 protocol split is an initial balanced assumption supplied to make the 5,000 combined-connection target executable; it is not a measured production mix. Override either protocol count and the other defaults to the remaining combined total; an explicit total and protocol counts must agree.",
        "Each raw Bun or Rossa server runs in the parent; a child owns the concurrent SSE and WSS clients. Generator CPU/RSS describe the child; separately named server ramp and plateau CPU/RSS fields describe the parent.",
        "The child-only BUN_CONFIG_MAX_HTTP_REQUESTS setting is at least 256 and at least the configured SSE target, addressing Bun's default fetch generator concurrency ceiling. It does not raise operating-system or server connection limits.",
        "This is an open-connections profile: WSS sends no application messages. SSE emits no application events during the default 10-second plateau; a low-rate comment heartbeat is configured at 30 seconds to keep longer holds observable. Both server peers use the same HTTP idle timeout, which defaults to 15 seconds longer than the heartbeat when within the supported range and preserves at least a 10-second margin at the 255-second HTTP limit; the separate WSS idle-timeout configuration is unchanged.",
        "Connection openings are ramped in one-second buckets with a configured per-protocol rate, bounded in-flight opens, per-connection timeouts, and at most the configured retry count. The local loopback profile does not establish production capacity or a production traffic mix.",
      ],
    },
    results: rows,
  }, null, 2));
  const failed = rows.some((row) =>
    !row.exactTargetReached || row.failedTotal > 0 || row.droppedTotal > 0 ||
    row.plateauSeconds < holdSeconds - 0.05 ||
    row.cleanupClosedSse !== row.openedSse - row.droppedSse ||
    row.cleanupClosedWss !== row.openedWss - row.droppedWss,
  );
  if (failed) process.exitCode = 1;
}
