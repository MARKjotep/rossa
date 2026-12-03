import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { loadBenchmarkRuntime } from "./candidate-package-runtime";
import { getFreePort } from "../helpers";
import { cpus, hostname, release } from "node:os";

const candidateRuntime = await loadBenchmarkRuntime();
const { McpController, Rossa, mcp, z } = candidateRuntime.exports as typeof import("../../src/index");

type ServerMode = "raw-bun-sdk" | "rossa-sdk-route";
const protocolVersion = "2025-06-18";
const connectionPolicy = "Connection: close";
const warmupRequests = positiveInt("BENCH_MCP_WARMUP_REQUESTS", 100);
const sampleRequests = positiveInt("BENCH_MCP_SAMPLE_REQUESTS", 1_000);
const concurrency = positiveInt("BENCH_MCP_CONCURRENCY", 8);
const samples = positiveInt("BENCH_MCP_SAMPLES", 3);
if (samples < 3) throw new Error("BENCH_MCP_SAMPLES must be at least 3");

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

function registerEchoTool(server: McpServer) {
  server.registerTool(
    "echo",
    { description: "Return the supplied value", inputSchema: z.object({ value: z.string() }) },
    async ({ value }) => ({ content: [{ type: "text", text: value }] }),
  );
}

function buildEchoServer() {
  const server = new McpServer({ name: "rossa-mcp-benchmark", version: "0.1.7" });
  registerEchoTool(server);
  return server;
}

@mcp("/mcp-benchmark")
class BenchmarkController extends McpController {
  build(server: McpServer) {
    registerEchoTool(server);
  }
}

function emit(record: Record<string, unknown>) {
  console.log(JSON.stringify(record));
}

async function runServer(mode: ServerMode): Promise<void> {
  const port = await getFreePort();
  const startupStarted = performance.now();
  let server: ReturnType<typeof Bun.serve>;
  if (mode === "raw-bun-sdk") {
    const handler = createMcpHandler(() => buildEchoServer());
    server = Bun.serve({
      hostname: "127.0.0.1",
      port,
      fetch(request) {
        if (new URL(request.url).pathname !== "/mcp-benchmark") return new Response("Not found", { status: 404 });
        return handler.fetch(request);
      },
    });
  } else {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(BenchmarkController);
    server = app.serve({ hostname: "127.0.0.1", port });
  }

  emit({ type: "ready", mode, port: server.port, startupMs: performance.now() - startupStarted });
  let stopping: Promise<void> | undefined;
  const stop = () => {
    stopping ??= (async () => {
      await server.stop(true);
      process.exitCode = 0;
    })();
    return stopping;
  };
  process.on("SIGTERM", () => { void stop(); });
  process.on("SIGINT", () => { void stop(); });

  const reader = Bun.stdin.stream().getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffered += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffered.indexOf("\n")) >= 0) {
        const line = buffered.slice(0, newline).trim();
        buffered = buffered.slice(newline + 1);
        if (!line) continue;
        const command = JSON.parse(line) as { type?: string; id?: string };
        if (command.type === "snapshot" && typeof command.id === "string") {
          const cpu = process.cpuUsage();
          emit({
            type: "metrics",
            id: command.id,
            cpuUserMs: cpu.user / 1_000,
            cpuSystemMs: cpu.system / 1_000,
            rssMiB: process.memoryUsage().rss / 1024 / 1024,
          });
        } else if (command.type === "stop") {
          await stop();
          return;
        } else {
          throw new Error(`Unknown server control command: ${line.slice(0, 200)}`);
        }
      }
      if (done) break;
    }
    await stop();
  } finally {
    reader.releaseLock();
  }
}

async function toolCall(url: string, id: number): Promise<number> {
  const started = performance.now();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": protocolVersion,
      connection: "close",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name: "echo", arguments: { value: "benchmark" } },
    }),
  });
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (response.status !== 200 || contentType !== "text/event-stream") {
    throw new Error(`MCP tools/call returned ${response.status} (${contentType ?? "no content type"})`);
  }
  const body = await response.text();
  const frames = body.split(/\r?\n\r?\n/).filter((frame) => frame.length > 0);
  const frame = frames.find((candidate) => candidate.split(/\r?\n/).includes("event: message"));
  const data = frame?.split(/\r?\n/).find((line) => line.startsWith("data: "))?.slice(6);
  if (!data) throw new Error("MCP tools/call returned no SSE message frame");
  const message = JSON.parse(data);
  if (message.jsonrpc !== "2.0" || message.id !== id || message.result?.content?.[0]?.text !== "benchmark") {
    throw new Error("MCP tools/call returned an unexpected response");
  }
  return performance.now() - started;
}

async function runLoadGenerator(url: string, requests: number, startId: number, workerCount: number) {
  let next = 0;
  let errors = 0;
  const latencies: number[] = [];
  const workers = Array.from({ length: Math.min(workerCount, requests) }, async () => {
    while (true) {
      const index = next++;
      if (index >= requests) return;
      try { latencies.push(await toolCall(url, startId + index)); } catch { errors += 1; }
    }
  });
  const started = performance.now();
  await Promise.all(workers);
  const elapsedMs = performance.now() - started;
  const percentile = (fraction: number) => {
    const sorted = [...latencies].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)] ?? null;
  };
  return {
    requests,
    errors,
    errorRate: errors / requests,
    elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
    requestsPerSecond: Number((requests / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: { p50: Number((percentile(0.5) ?? 0).toFixed(3)), p95: Number((percentile(0.95) ?? 0).toFixed(3)), p99: Number((percentile(0.99) ?? 0).toFixed(3)) },
  };
}

type BatchResult = Awaited<ReturnType<typeof runLoadGenerator>> & {
  processCpuMs: number;
  rssBeforeMiB: number;
  rssAfterMiB: number;
};

type ChildProcess = ReturnType<typeof Bun.spawn<"pipe", "pipe", "pipe">>;
type BatchProcess = ReturnType<typeof Bun.spawn<"ignore", "pipe", "pipe">>;
const diagnosticLimit = 8_000;
const startupTimeoutMs = 10_000;
const controlTimeoutMs = 5_000;

function appendTail(current: string, chunk: string): string {
  return `${current}${chunk}`.slice(-diagnosticLimit);
}

async function stopChild(child: ChildProcess | BatchProcess | undefined): Promise<number | null> {
  if (!child) return null;
  if (child.exitCode === null) {
    child.kill("SIGTERM");
    const forceTimer = setTimeout(() => { if (child.exitCode === null) child.kill("SIGKILL"); }, 2_000);
    try { return await child.exited; } finally { clearTimeout(forceTimer); }
  }
  return child.exitCode;
}

type ServerMetrics = { cpuUserMs: number; cpuSystemMs: number; rssMiB: number };
type ServerChild = {
  ready: Promise<{ port: number; startupMs: number }>;
  snapshot(): Promise<ServerMetrics>;
  stop(): Promise<number | null>;
  done: Promise<void>;
  diagnostics(): string;
};

function readServer(child: ChildProcess, mode: ServerMode): ServerChild {
  let stdoutTail = "";
  let stderrTail = "";
  let sequence = 0;
  let resolveReady!: (value: { port: number; startupMs: number }) => void;
  let rejectReady!: (error: Error) => void;
  const ready = new Promise<{ port: number; startupMs: number }>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  let readySettled = false;
  let failed: Error | undefined;
  let expectedStop = false;
  const pending = new Map<string, { resolve(value: ServerMetrics): void; reject(error: Error): void }>();
  const fail = (reason: string) => {
    failed ??= new Error(`${reason}; server diagnostics: ${stdoutTail.trim() || "<empty>"}; stderr: ${stderrTail.trim() || "<empty>"}`);
    if (!readySettled) {
      readySettled = true;
      rejectReady(failed);
    }
    for (const waiter of pending.values()) waiter.reject(failed);
    pending.clear();
  };

  const stderrDone = (async () => {
    const reader = child.stderr.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        stderrTail = appendTail(stderrTail, decoder.decode(value, { stream: true }));
      }
      stderrTail = appendTail(stderrTail, decoder.decode());
    } finally { reader.releaseLock(); }
  })();

  const stdoutDone = (async () => {
    const reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    let startupUrlSeen = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        const chunk = done ? decoder.decode() : decoder.decode(value, { stream: true });
        stdoutTail = appendTail(stdoutTail, chunk);
        buffered += chunk;
        let newline: number;
        while ((newline = buffered.indexOf("\n")) >= 0) {
          const line = buffered.slice(0, newline);
          buffered = buffered.slice(newline + 1);
          let record: Record<string, unknown>;
          try {
            record = JSON.parse(line) as Record<string, unknown>;
          } catch (error) {
            if (!readySettled && !startupUrlSeen && /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(line.trim())) {
              startupUrlSeen = true;
              continue;
            }
            throw new Error(`Unexpected server child output: ${line.slice(0, 500)}`, { cause: error });
          }
          if (record.type === "ready") {
            const port = Number(record.port);
            const startupMs = Number(record.startupMs);
            if (record.mode !== mode || !Number.isSafeInteger(port) || port < 1 || !Number.isFinite(startupMs) || startupMs < 0) {
              throw new Error(`Invalid server readiness record: ${line.slice(0, 500)}`);
            }
            if (!readySettled) { readySettled = true; resolveReady({ port, startupMs }); }
          } else if (record.type === "metrics" && typeof record.id === "string") {
            const waiter = pending.get(record.id);
            if (waiter) {
              pending.delete(record.id);
              const metrics = { cpuUserMs: Number(record.cpuUserMs), cpuSystemMs: Number(record.cpuSystemMs), rssMiB: Number(record.rssMiB) };
              if (Object.values(metrics).some((value) => !Number.isFinite(value) || value < 0)) throw new Error(`Invalid server metrics record: ${line.slice(0, 500)}`);
              waiter.resolve(metrics);
            }
          } else {
            throw new Error(`Unexpected server child record: ${line.slice(0, 500)}`);
          }
        }
        if (buffered.length > diagnosticLimit) throw new Error(`Server child emitted an unterminated control record over ${diagnosticLimit} bytes`);
        if (done) {
          if (buffered.trim()) throw new Error(`Incomplete server child record: ${buffered.slice(0, 500)}`);
          break;
        }
      }
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    } finally { reader.releaseLock(); }
  })();

  child.exited.then((code) => {
    if (code !== 0 && code !== null) fail(`Server child exited with code ${code}`);
    else if (code === 0 && !expectedStop) fail("Server child exited unexpectedly with code 0");
  });
  const withTimeout = async <T>(promise: Promise<T>, ms: number, action: string): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(`${action} timed out after ${ms}ms; ${diagnosticText()}`)), ms); }),
      ]);
    } finally { if (timer) clearTimeout(timer); }
  };
  const diagnosticText = () => `stdout: ${stdoutTail.trim() || "<empty>"}; stderr: ${stderrTail.trim() || "<empty>"}`;

  return {
    ready: withTimeout(ready, startupTimeoutMs, "Server startup"),
    snapshot: async () => {
      if (failed) throw failed;
      const id = String(++sequence);
      let resolve!: (value: ServerMetrics) => void;
      let reject!: (error: Error) => void;
      const response = new Promise<ServerMetrics>((res, rej) => { resolve = res; reject = rej; });
      pending.set(id, { resolve, reject });
      try {
        child.stdin.write(`${JSON.stringify({ type: "snapshot", id })}\n`);
        await child.stdin.flush();
        return await withTimeout(response, controlTimeoutMs, `Server metrics snapshot ${id}`);
      } catch (error) {
        pending.delete(id);
        throw error;
      }
    },
    stop: async () => {
      expectedStop = true;
      if (child.exitCode === null) {
        try {
          child.stdin.write(`${JSON.stringify({ type: "stop" })}\n`);
          await child.stdin.flush();
        } catch { /* Escalation below handles a child whose control pipe has closed. */ }
      }
      return stopChild(child);
    },
    done: Promise.all([stdoutDone, stderrDone]).then(() => undefined),
    diagnostics: diagnosticText,
  };
}

async function runBatchChild(url: string, requests: number, startId: number, workerCount: number): Promise<void> {
  emit({ type: "batch-result", result: await runLoadGenerator(url, requests, startId, workerCount) });
}

async function spawnBatch(url: string, requests: number, startId: number): Promise<Awaited<ReturnType<typeof runLoadGenerator>>> {
  const child = Bun.spawn<"ignore", "pipe", "pipe">([
    process.execPath, Bun.main, "--load-generator", url, String(requests), String(startId), String(concurrency),
  ], { stdout: "pipe", stderr: "pipe", stdin: "ignore", env: process.env });
  let stdoutTail = "";
  let stderrTail = "";
  const stdoutDone = (async () => {
    const reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        stdoutTail = appendTail(stdoutTail, decoder.decode(value, { stream: true }));
      }
      stdoutTail = appendTail(stdoutTail, decoder.decode());
    } finally { reader.releaseLock(); }
  })();
  const stderrDone = (async () => {
    const reader = child.stderr.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        stderrTail = appendTail(stderrTail, decoder.decode(value, { stream: true }));
      }
      stderrTail = appendTail(stderrTail, decoder.decode());
    } finally { reader.releaseLock(); }
  })();
  let exitCode: number | null = null;
  try {
    exitCode = await child.exited;
    await Promise.all([stdoutDone, stderrDone]);
    if (exitCode !== 0) throw new Error(`Load-generator child exited with code ${exitCode}; stdout: ${stdoutTail.trim() || "<empty>"}; stderr: ${stderrTail.trim() || "<empty>"}`);
    const record = JSON.parse(stdoutTail.trim()) as { type?: string; result?: Awaited<ReturnType<typeof runLoadGenerator>> };
    if (record.type !== "batch-result" || !record.result || record.result.requests !== requests) {
      throw new Error(`Load-generator child returned an invalid result; stdout: ${stdoutTail.trim() || "<empty>"}; stderr: ${stderrTail.trim() || "<empty>"}`);
    }
    return record.result;
  } finally {
    await stopChild(child);
    await Promise.all([stdoutDone, stderrDone]);
  }
}

async function measuredBatch(server: ServerChild, url: string, requests: number, startId: number): Promise<BatchResult> {
  const before = await server.snapshot();
  const result = await spawnBatch(url, requests, startId);
  const after = await server.snapshot();
  return {
    ...result,
    processCpuMs: Number((after.cpuUserMs + after.cpuSystemMs - before.cpuUserMs - before.cpuSystemMs).toFixed(2)),
    rssBeforeMiB: Number(before.rssMiB.toFixed(2)),
    rssAfterMiB: Number(after.rssMiB.toFixed(2)),
  };
}

async function runSample(mode: ServerMode, sample: number) {
  const child = Bun.spawn<"pipe", "pipe", "pipe">([process.execPath, Bun.main, "--server", mode], {
    stdin: "pipe", stdout: "pipe", stderr: "pipe", env: process.env,
  });
  const server = readServer(child, mode);
  let primaryError: unknown;
  try {
    const { port, startupMs } = await server.ready;
    const url = `http://127.0.0.1:${port}/mcp-benchmark`;
    const warmupResult = await measuredBatch(server, url, warmupRequests, -warmupRequests);
    const result = await measuredBatch(server, url, sampleRequests, sample * sampleRequests);
    return { mode, sample, startupMs: Number(startupMs.toFixed(3)), warmupErrors: warmupResult.errors, result };
  } catch (error) {
    primaryError = error;
    throw error;
  } finally {
    try {
      const exitCode = await server.stop();
      await server.done;
      if (exitCode !== 0) throw new Error(`Server child exited with code ${exitCode}; ${server.diagnostics()}`);
    } catch (cleanupError) {
      if (primaryError) {
        throw new Error(`${primaryError instanceof Error ? primaryError.message : String(primaryError)}; cleanup failed: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`);
      }
      throw cleanupError;
    }
  }
}

async function runMain(): Promise<void> {
  const reports = [];
  for (let sample = 0; sample < samples; sample += 1) {
    const modes = sample % 2 === 0 ? ["raw-bun-sdk", "rossa-sdk-route"] as const : ["rossa-sdk-route", "raw-bun-sdk"] as const;
    for (const mode of modes) reports.push(await runSample(mode, sample + 1));
  }

  emit({
    metadata: {
      commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
      bun: Bun.version,
      os: `${process.platform}-${process.arch} ${release()}`,
      host: hostname(),
      cpu: cpus()[0]?.model ?? "unreported",
      logicalCpuCount: cpus().length,
      protocolVersion,
      configuration: { warmupRequests, sampleRequests, samples, concurrency, freshServerPerSample: true, connectionPolicy },
      workload: "Same @modelcontextprotocol/server SDK handler, echo tool schema and Streamable HTTP tools/call request for direct Bun routing and Rossa mounted route; handcrafted client and SSE JSON-RPC response framing.",
      processPlacement: "Each peer server and its load generator run in separate Bun child processes. Server CPU and RSS snapshots exclude the load-generator process; warm-up uses a separate load-generator child.",
      clientFetch: "Short-lived load-generator requests send Connection: close to disable connection reuse. This reproducibility profile is not production-representative.",
      limitation: "This compares raw Bun routing with the Rossa route/context wrapper, not different MCP implementations or independent-client performance. Server CPU is sampled as a process CPU delta around each load-generator batch; RSS records before/after points.",
      ...candidateRuntime.metadata,
    },
    reports,
  });
  if (reports.length !== samples * 2 || reports.some((report) => report.warmupErrors > 0 || report.result.errors > 0)) process.exitCode = 1;
}

const internalMode = process.argv[2];
if (internalMode === "--server") {
  const mode = process.argv[3];
  if (mode !== "raw-bun-sdk" && mode !== "rossa-sdk-route") throw new Error("Server child mode must be raw-bun-sdk or rossa-sdk-route");
  await runServer(mode);
} else if (internalMode === "--load-generator") {
  const [url, requestsRaw, startIdRaw, workerCountRaw] = process.argv.slice(3);
  const parseArgument = (name: string, value: string | undefined) => {
    const parsed = Number(value);
    if (!value || !Number.isSafeInteger(parsed) || parsed < 1) throw new Error(`Load-generator ${name} must be a positive safe integer`);
    return parsed;
  };
  if (!url || !/^https?:\/\//.test(url)) throw new Error("Load-generator URL is invalid");
  const startId = Number(startIdRaw);
  if (!Number.isSafeInteger(startId)) throw new Error("Load-generator start ID must be a safe integer");
  await runBatchChild(url, parseArgument("request count", requestsRaw), startId, parseArgument("concurrency", workerCountRaw));
} else {
  await runMain();
}
