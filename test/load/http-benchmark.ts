import { Rossa, Methods, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";
import { cpus, hostname, release } from "node:os";

const warmupRequests = positiveInt("BENCH_HTTP_WARMUP_REQUESTS", 1_000);
const sampleRequests = positiveInt("BENCH_HTTP_SAMPLE_REQUESTS", 5_000);
const concurrency = positiveInt("BENCH_HTTP_CONCURRENCY", 8);
const samples = positiveInt("BENCH_HTTP_SAMPLES", 3);
if (samples < 3) throw new Error("BENCH_HTTP_SAMPLES must be at least 3");

const payload = { ok: true, id: "123", value: 42 };
const payloadText = JSON.stringify(payload);
@route("/plain")
class PlainRoute extends Methods {
  get({ res }: ctx): Response { return res.text("ok"); }
}

@route("/json")
class JsonRoute extends Methods {
  get({ res }: ctx): Response { return res.json(payload); }
}

@route("/items/:id")
class DynamicRoute extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ id: params.id, value: 42 });
  }
}

type Workload = { name: string; path: string; expected: string };
const workloads: Workload[] = [
  { name: "plain-text", path: "/plain", expected: "ok" },
  { name: "json-fixed-route", path: "/json", expected: payloadText },
  { name: "dynamic-json-route", path: "/items/123", expected: '{"id":"123","value":42}' },
];

type Framework = "raw-bun-serve" | "rossa";
type ServerHandle = { url: string; stop: () => Promise<void> };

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

async function makeServer(framework: Framework): Promise<ServerHandle> {
  const port = await getFreePort();
  if (framework === "raw-bun-serve") {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port,
      fetch(request) {
        const url = new URL(request.url);
        if (url.pathname === "/plain") return new Response("ok", { headers: { "content-type": "text/plain;charset=utf-8" } });
        if (url.pathname === "/json") return Response.json(payload);
        const item = /^\/items\/([^/]+)$/.exec(url.pathname);
        if (item) return Response.json({ id: item[1], value: 42 });
        return new Response("Not Found", { status: 404 });
      },
    });
    return { url: server.url.href, stop: async () => { await server.stop(true); } };
  }

  const app = new Rossa({ Encoding: "none" });
  app.register(PlainRoute, JsonRoute, DynamicRoute);
  const server = app.serve({ hostname: "127.0.0.1", port });
  return { url: server.url.href, stop: async () => { await server.stop(true); } };
}

async function requestOnce(url: string, workload: Workload): Promise<number> {
  const started = performance.now();
  const response = await fetch(`${url}${workload.path}`);
  const body = await response.text();
  const elapsed = performance.now() - started;
  const expected = workload.expected;
  if (!response.ok || body !== expected) {
    throw new Error(`${workload.name} returned ${response.status} with unexpected response: ${body}`);
  }
  return elapsed;
}

async function runRequests(url: string, workload: Workload, total: number) {
  let next = 0;
  let errors = 0;
  const latencies: number[] = [];
  const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
    while (true) {
      const index = next++;
      if (index >= total) return;
      try {
        latencies.push(await requestOnce(url, workload));
      } catch {
        errors += 1;
      }
    }
  });
  const startedAt = performance.now();
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  await Promise.all(workers);
  const elapsedMs = performance.now() - startedAt;
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;
  return {
    requests: total,
    errors,
    errorRate: errors / total,
    elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
    requestsPerSecond: Number((total / (elapsedMs / 1_000)).toFixed(2)),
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
for (const framework of ["raw-bun-serve", "rossa"] as const) {
  for (const workload of workloads) {
    const trialResults = [];
    let startupMs = 0;
    for (let sample = 0; sample < samples; sample += 1) {
      const startupStarted = performance.now();
      const server = await makeServer(framework);
      startupMs += performance.now() - startupStarted;
      try {
        await runRequests(server.url, workload, warmupRequests);
        const result = await runRequests(server.url, workload, sampleRequests);
        trialResults.push(result);
      } finally {
        await server.stop();
      }
    }
    reports.push({
      framework,
      workload: workload.name,
      configuration: { warmupRequests, requestsPerSample: sampleRequests, samples, concurrency },
      startupMsMean: Number((startupMs / samples).toFixed(3)),
      results: trialResults,
    });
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
    note: "Same-process localhost load generator and server; raw Bun.serve baseline is equivalent handler work. No external peer framework is installed or compared.",
  },
  reports,
}, null, 2));

if (reports.some((report) => report.results.some((result) => result.errors > 0))) process.exitCode = 1;
