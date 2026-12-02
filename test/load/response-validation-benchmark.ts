import { arch, cpus, platform, release } from "node:os";
import { responseSchema, z } from "../../src";
import { markBufferedResponse } from "../../src/core/lifecycle";

const iterations = positiveInt(process.env.RESPONSE_BENCH_ITERATIONS, 2_000);
const warmupIterations = positiveInt(process.env.RESPONSE_BENCH_WARMUP, 500);
const trials = positiveInt(process.env.RESPONSE_BENCH_TRIALS, 5);

const value = {
  id: 123,
  active: true,
  label: "response validation benchmark",
  values: [1, 2, 3, 4, 5],
};
const bytes = new TextEncoder().encode(JSON.stringify(value));
const schema = z.object({
  id: z.number(),
  active: z.boolean(),
  label: z.string(),
  values: z.array(z.number()),
});
const guard = responseSchema({ 200: schema });
const context = null as any;

type Mode = "disabled" | "enabled";
type Trial = {
  mode: Mode;
  elapsedMs: number;
  operationsPerSecond: number;
  latencyMs: { p50: number; p95: number; p99: number };
  rssBeforeMiB: number;
  rssAfterMiB: number;
  rssDeltaMiB: number;
  processCpuMs: number;
};

function positiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new RangeError(`Expected a positive integer, got ${raw}`);
  }
  return parsed;
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * fraction) - 1] ?? sorted.at(-1)!;
}

function makeResponse(): Response {
  return markBufferedResponse(new Response(bytes.slice(), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  }));
}

async function run(mode: Mode): Promise<void> {
  const response = makeResponse();
  const result = mode === "enabled"
    ? await guard(context, () => response)
    : response;
  if (result.status !== 200) throw new Error(`${mode} returned ${result.status}`);
  await result.arrayBuffer();
}

async function measure(mode: Mode): Promise<Trial> {
  for (let index = 0; index < warmupIterations; index += 1) await run(mode);

  const latencies: number[] = [];
  const rssBefore = process.memoryUsage().rss;
  const cpuBefore = process.cpuUsage();
  const started = performance.now();
  for (let index = 0; index < iterations; index += 1) {
    const operationStarted = performance.now();
    await run(mode);
    latencies.push(performance.now() - operationStarted);
  }
  const elapsedMs = performance.now() - started;
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;

  return {
    mode,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    operationsPerSecond: Number((iterations / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: {
      p50: Number(percentile(latencies, 0.5).toFixed(6)),
      p95: Number(percentile(latencies, 0.95).toFixed(6)),
      p99: Number(percentile(latencies, 0.99).toFixed(6)),
    },
    rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
    rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    rssDeltaMiB: Number(((rssAfter - rssBefore) / 1024 / 1024).toFixed(2)),
    processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(3)),
  };
}

const results: Trial[] = [];
for (let index = 0; index < trials; index += 1) {
  const order: Mode[] = index % 2 === 0
    ? ["disabled", "enabled"]
    : ["enabled", "disabled"];
  for (const mode of order) results.push(await measure(mode));
}

console.log(JSON.stringify({
  benchmark: "Rossa responseSchema guard-level overhead",
  scope: "Local direct guard invocation; no listener, route dispatch, or external load generator",
  runtime: {
    bun: Bun.version,
    os: platform(),
    release: release(),
    arch: arch(),
    logicalCpuCount: cpus().length,
  },
  configuration: {
    iterationsPerTrial: iterations,
    warmupIterationsPerMode: warmupIterations,
    trialsPerMode: trials,
    responseStatus: 200,
    responseBytes: bytes.byteLength,
    responseBodyCapBytes: 1024 * 1024,
    modes: ["disabled", "enabled"],
  },
  results,
}, null, 2));
