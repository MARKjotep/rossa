import { arch, cpus, hostname, platform, release } from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
import { Methods, Rossa, route } from "../../src";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

const routeCounts = [1, 10, 100, 500] as const;
const samples = positiveInt("BENCH_ROUTE_SAMPLES", 3);
const requestsPerPath = positiveInt("BENCH_ROUTE_REQUESTS", 100);
const warmupPerPath = positiveInt("BENCH_ROUTE_WARMUP", 15);
const concurrency = positiveInt("BENCH_ROUTE_CONCURRENCY", 4);
if (samples < 3) throw new Error("BENCH_ROUTE_SAMPLES must be at least 3");

type RouteCase = {
  index: number;
  kind: "static" | "dynamic";
  definition: string;
  requestPath: string;
  expected: string;
};
type Mode = "bun-native-routes" | "rossa-decorated-routes";
type ServerHandle = { url: string; stop: () => Promise<void> };

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RangeError(`${name} must be a positive integer`);
  }
  return value;
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1] ?? sorted.at(-1)!;
}

function routeCase(index: number): RouteCase {
  const kind = index % 2 === 0 ? "dynamic" : "static";
  const id = `v${index}`;
  const definition = kind === "static" ? `/routes/${index}` : `/items${index}/:id`;
  const requestPath = kind === "static" ? definition : `/items${index}/${id}`;
  const expected = JSON.stringify({ routeIndex: index, param: kind === "dynamic" ? id : null });
  return { index, kind, definition, requestPath, expected };
}

function selectedCases(count: number): Array<{ position: string; route: RouteCase }> {
  const indexes = [...new Set([0, Math.floor((count - 1) / 2), count - 1])];
  return indexes.map((index, position) => ({
    position: indexes.length === 1 ? "early-middle-late" : ["early", "middle", "late"][position]!,
    route: routeCase(index),
  }));
}

function makeController(routeInfo: RouteCase): typeof Methods {
  class BenchmarkController extends Methods {
    get({ params, res }: ctx): Response {
      return res.text(JSON.stringify({
        routeIndex: routeInfo.index,
        param: routeInfo.kind === "dynamic" ? params.id : null,
      }));
    }
  }
  // Invoke the standard class decorator directly for a generated class.
  (route(routeInfo.definition) as any)(BenchmarkController, { kind: "class" });
  return BenchmarkController;
}

async function makeServer(mode: Mode, count: number): Promise<{
  server: ServerHandle;
  routeTableBuildMs: number;
  registrationMs: number;
  serverStartMs: number;
}> {
  const port = await getFreePort();
  const buildStarted = performance.now();
  const definitions = Array.from({ length: count }, (_, index) => routeCase(index));
  let routeTableBuildMs = 0;
  let registrationMs = 0;

  if (mode === "bun-native-routes") {
    const nativeRoutes: Record<string, (request: Request & { params: Record<string, string> }) => Response> = {};
    for (const routeInfo of definitions) {
      nativeRoutes[routeInfo.definition] = (request) => new Response(JSON.stringify({
        routeIndex: routeInfo.index,
        param: routeInfo.kind === "dynamic" ? request.params.id : null,
      }), { headers: { "content-type": "text/plain;charset=utf-8" } });
    }
    routeTableBuildMs = performance.now() - buildStarted;
    const serveStarted = performance.now();
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port,
      routes: nativeRoutes as any,
      fetch() { return new Response("Not Found", { status: 404 }); },
    });
    return {
      server: { url: server.url.href, stop: async () => { await server.stop(true); } },
      routeTableBuildMs,
      registrationMs: 0,
      serverStartMs: performance.now() - serveStarted,
    };
  }

  const app = new Rossa({ Encoding: "none" });
  const controllers = definitions.map(makeController);
  routeTableBuildMs = performance.now() - buildStarted;
  const registerStarted = performance.now();
  app.register(...controllers);
  registrationMs = performance.now() - registerStarted;
  const serveStarted = performance.now();
  const server = app.serve({ hostname: "127.0.0.1", port });
  return {
    server: { url: server.url.href, stop: async () => { await server.stop(true); } },
    routeTableBuildMs,
    registrationMs,
    serverStartMs: performance.now() - serveStarted,
  };
}

async function requestOnce(url: string, requestPath: string, expectedStatus: number, expectedBody?: string): Promise<number> {
  const started = performance.now();
  const response = await fetch(`${url}${requestPath}`);
  const body = await response.text();
  const elapsedMs = performance.now() - started;
  if (response.status !== expectedStatus || (expectedBody !== undefined && body !== expectedBody)) {
    throw new Error(`${requestPath}: expected ${expectedStatus} ${expectedBody ?? ""}; got ${response.status} ${body}`);
  }
  return elapsedMs;
}

async function runRequests(url: string, requestPath: string, expectedStatus: number, expectedBody: string | undefined, total: number) {
  let next = 0;
  let errors = 0;
  let firstError: string | null = null;
  const latencies: number[] = [];
  const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
    while (true) {
      const index = next++;
      if (index >= total) return;
      try {
        latencies.push(await requestOnce(url, requestPath, expectedStatus, expectedBody));
      } catch (error) {
        errors += 1;
        firstError ??= error instanceof Error ? error.message : String(error);
      }
    }
  });
  const started = performance.now();
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  await Promise.all(workers);
  const elapsedMs = performance.now() - started;
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;
  return {
    requests: total,
    errors,
    firstError,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    requestsPerSecond: Number((total / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: latencies.length === 0 ? null : {
      p50: Number(percentile(latencies, 0.5).toFixed(3)),
      p95: Number(percentile(latencies, 0.95).toFixed(3)),
      p99: Number(percentile(latencies, 0.99).toFixed(3)),
    },
    processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(3)),
    rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
    rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
  };
}

const results: Array<Record<string, unknown>> = [];
for (const count of routeCounts) {
  const cases = selectedCases(count);
  for (let sample = 0; sample < samples; sample += 1) {
    const modes: Mode[] = sample % 2 === 0
      ? ["bun-native-routes", "rossa-decorated-routes"]
      : ["rossa-decorated-routes", "bun-native-routes"];
    for (const mode of modes) {
      const setup = await makeServer(mode, count);
      const sampleResult: Record<string, unknown> = {
        routeCount: count,
        sample: sample + 1,
        mode,
        routeTableBuildMs: Number(setup.routeTableBuildMs.toFixed(3)),
        registrationMs: Number(setup.registrationMs.toFixed(3)),
        serverStartMs: Number(setup.serverStartMs.toFixed(3)),
        warmupPerPath: warmupPerPath,
        requestsPerPath: requestsPerPath,
        paths: [],
      };
      const pathResults: Array<Record<string, unknown>> = [];
      try {
        for (const { position, route: item } of cases) {
          const warmup = await runRequests(setup.server.url, item.requestPath, 200, item.expected, warmupPerPath);
          if (warmup.errors > 0) {
            throw new Error(`${mode} warmup failed for ${item.requestPath}: ${warmup.firstError}`);
          }
          const measured = await runRequests(setup.server.url, item.requestPath, 200, item.expected, requestsPerPath);
          pathResults.push({ position, routeIndex: item.index, kind: item.kind, measured });
        }
        const missingPath = `/missing/route/${count}`;
        const missingWarmup = await runRequests(setup.server.url, missingPath, 404, undefined, warmupPerPath);
        if (missingWarmup.errors > 0) {
          throw new Error(`${mode} missing-path warmup failed for ${missingPath}: ${missingWarmup.firstError}`);
        }
        const missing = await runRequests(setup.server.url, missingPath, 404, undefined, requestsPerPath);
        pathResults.push({ position: "missing", routeIndex: null, kind: "missing", measured: missing });
      } finally {
        await setup.server.stop();
      }
      sampleResult.paths = pathResults;
      results.push(sampleResult);
    }
  }
}

const output = {
  metadata: {
    benchmark: "Rossa decorated route dispatch vs Bun native routes",
    bun: Bun.version,
    os: `${platform()}-${arch()} ${release()}`,
    host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported",
    logicalCpuCount: cpus().length,
    commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
    note: "Loopback client and server share this process. CPU and RSS are process-wide, not server-only. Timing is comparative evidence for this host/runtime/configuration, not an isolated router microbenchmark.",
  },
  configuration: {
    routeCounts,
    samplesPerModeAndCount: samples,
    warmupPerPathPerModeAndSample: warmupPerPath,
    requestsPerPathPerSample: requestsPerPath,
    concurrency,
    selectedSuccessfulPositions: ["early", "middle", "late"],
    includesMissingPath: true,
    modes: ["bun-native-routes", "rossa-decorated-routes"],
  },
  results,
};

const outputPath = process.env.BENCH_ROUTE_OUTPUT ?? ".ai/logs/T080/route-indexing.json";
mkdirSync(outputPath.slice(0, outputPath.lastIndexOf("/")), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);
console.log(JSON.stringify(output, null, 2));

if (results.some((result) => (result.paths as Array<{ measured: { errors: number } }>).some((path) => path.measured.errors > 0))) {
  process.exitCode = 1;
}
