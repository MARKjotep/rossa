import { McpController, McpServer, Rossa, mcp, z } from "../../src/index";
import { getFreePort } from "../helpers";
import { cpus, hostname, release } from "node:os";

const protocolVersion = "2025-06-18";
const warmupRequests = positiveInt("BENCH_MCP_WARMUP_REQUESTS", 100);
const sampleRequests = positiveInt("BENCH_MCP_SAMPLE_REQUESTS", 1_000);
const concurrency = positiveInt("BENCH_MCP_CONCURRENCY", 8);
const samples = positiveInt("BENCH_MCP_SAMPLES", 3);
if (samples < 3) throw new Error("BENCH_MCP_SAMPLES must be at least 3");

@mcp("/mcp-benchmark")
class BenchmarkController extends McpController {
  build(server: McpServer) {
    server.registerTool(
      "echo",
      { description: "Return the supplied value", inputSchema: z.object({ value: z.string() }) },
      async ({ value }) => ({ content: [{ type: "text", text: value }] }),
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

async function toolCall(url: string, id: number): Promise<number> {
  const started = performance.now();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": protocolVersion,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name: "echo", arguments: { value: "benchmark" } },
    }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`MCP tools/call returned ${response.status}`);
  const data = body.split("\n").find((line) => line.startsWith("data: "))?.slice(6);
  const message = data ? JSON.parse(data) : JSON.parse(body);
  if (message.id !== id || message.result?.content?.[0]?.text !== "benchmark") {
    throw new Error("MCP tools/call returned an unexpected response");
  }
  return performance.now() - started;
}

async function runBatch(url: string, requests: number, startId: number) {
  let next = 0;
  let errors = 0;
  const latencies: number[] = [];
  const workers = Array.from({ length: Math.min(concurrency, requests) }, async () => {
    while (true) {
      const index = next++;
      if (index >= requests) return;
      try { latencies.push(await toolCall(url, startId + index)); } catch { errors += 1; }
    }
  });
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  const started = performance.now();
  await Promise.all(workers);
  const elapsedMs = performance.now() - started;
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;
  return {
    requests,
    errors,
    errorRate: errors / requests,
    elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
    requestsPerSecond: Number((requests / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: {
      p50: Number(percentile(latencies, 0.5).toFixed(3)),
      p95: Number(percentile(latencies, 0.95).toFixed(3)),
      p99: Number(percentile(latencies, 0.99).toFixed(3)),
    },
    processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
    rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
    rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
  };
}

const reports = [];
for (let sample = 0; sample < samples; sample += 1) {
  const port = await getFreePort();
  const startupStarted = performance.now();
  const app = new Rossa({ Encoding: "none" });
  app.registerMCP(BenchmarkController);
  const server = app.serve({ hostname: "127.0.0.1", port });
  const startupMs = performance.now() - startupStarted;
  const url = `http://127.0.0.1:${server.port}/mcp-benchmark`;
  try {
    await runBatch(url, warmupRequests, -warmupRequests);
    reports.push({
      sample: sample + 1,
      startupMs: Number(startupMs.toFixed(3)),
      result: await runBatch(url, sampleRequests, sample * sampleRequests),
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
    workload: "Rossa MCP tools/call echo over Streamable HTTP with SSE JSON-RPC response framing.",
    protocolVersion,
    warmupRequests,
    sampleRequests,
    concurrency,
    samples,
    note: "Handcrafted HTTP/JSON-RPC load client; no independent MCP client comparison is claimed.",
  },
  reports,
}, null, 2));

if (reports.some((report) => report.result.errors > 0)) process.exitCode = 1;
