import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { hostname, platform, release, arch, cpus } from "node:os";
import { getFreePort } from "../../../free-port";

type Mode = "disabled" | "enabled";
const workloadConfig = JSON.parse(await readFile(resolve(import.meta.dir, "workload.json"), "utf8"));
const routePath: string = workloadConfig.path;
const bodyExpected = (await readFile(resolve(import.meta.dir, "response.json"), "utf8")).trimEnd();
const modeArg = process.argv[2] ?? "";
const packageRoot = resolve(process.argv[3] ?? "");
const outputPath = process.argv[4] ? resolve(process.argv[4]) : undefined;
if (!(["--smoke", "--timed"] as string[]).includes(modeArg) || !process.argv[3]) {
  throw new Error("Usage: bun run paired-observability.ts --smoke|--timed <extracted-package-root> [output.json]");
}

const isSmoke = modeArg === "--smoke";
const settings = isSmoke ? workloadConfig.smoke : workloadConfig.timed;
const sampleCount: number = settings.samples ?? 1;
if (!Number.isSafeInteger(sampleCount) || sampleCount < 1 || sampleCount > 20) throw new Error("samples must be an integer from 1 through 20");
const candidatePackage = JSON.parse(await readFile(resolve(packageRoot, "package.json"), "utf8"));
const archivePath = process.env.ROSSA_CANDIDATE_TARBALL;
if (!archivePath) throw new Error("Set ROSSA_CANDIDATE_TARBALL to the exact candidate archive");
const [archiveBytes, configBytes, lockBytes, fixtureBytes, harnessBytes] = await Promise.all([
  readFile(archivePath), readFile(resolve(import.meta.dir, "workload.json")),
  readFile(resolve(import.meta.dir, "../../../..", "bun.lock")), readFile(resolve(import.meta.dir, "response.json")),
  readFile(resolve(import.meta.dir, "paired-observability.ts")),
]);
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const candidate = await import(resolve(packageRoot, "dist/index.js"));
function percentile(values: number[], fraction: number): number {
  const sorted = values.slice().sort((a, b) => a - b);
  return Number((sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)] ?? 0).toFixed(3));
}

async function oneMode(mode: Mode) {
  let accepted = 0;
  let dropped = 0;
  const seenSockets = new Set<string>();
  const startedAt = performance.now();
  const app = new candidate.Rossa(mode === "enabled" ? {
    observability: { metrics: true, sink: () => { accepted++; } },
  } : {});
  class BenchRoute extends candidate.Methods {
    get(ctx: any) {
      const ip = ctx.req.ip;
      if (ip) seenSockets.add(`${ip.address}:${ip.port}`);
      return ctx.res.json({ ok: true, version: 1, items: [1, 2, 3, 4] });
    }
  }
  candidate.route(routePath)(BenchRoute, { kind: "class", name: "BenchRoute" });
  app.register(BenchRoute);
  const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
  const startupMs = performance.now() - startedAt;
  const errors: string[] = [];
  const latencies: number[] = [];
  let completed = 0;
  let next = 0;
  const runWindow = async (count: number, timed: boolean) => {
    next = 0;
    const workers = Array.from({ length: settings.concurrency }, async () => {
    while (true) {
      const index = next++;
      if (index >= count) return;
      try {
        const requestStarted = performance.now();
        const response = await fetch(new URL(routePath, server.url), { headers: { "connection": "keep-alive" } });
        const text = await response.text();
        if (response.status !== 200 || text !== bodyExpected) errors.push(`mismatch at ${index}: ${response.status}/${text}`);
        else { completed++; if (timed) latencies.push(performance.now() - requestStarted); }
      } catch (error) { errors.push(String(error)); }
    }
    });
    await Promise.all(workers);
  };
  await runWindow(settings.warmup, false);
  const cpuStart = process.cpuUsage();
  const rssBeforeBytes = process.memoryUsage().rss;
  const measuredBegan = performance.now();
  await runWindow(settings.requests, true);
  const elapsedMs = performance.now() - measuredBegan;
  const cpu = process.cpuUsage(cpuStart);
  const rssAfterBytes = process.memoryUsage().rss;
  const metrics = app.getMetrics()?.app;
  const emitted = mode === "enabled" ? settings.warmup + settings.requests : 0;
  if (mode === "enabled") dropped = emitted - accepted;
  const result = {
    mode, startupMs, warmupRequests: settings.warmup, measuredRequests: settings.requests,
    completed: completed - settings.warmup, failed: errors.length, errors: errors.slice(0, 5),
    elapsedMs, requestsPerSecond: Math.round(settings.requests / elapsedMs * 1000),
    latencyMs: { p50: percentile(latencies, .5), p95: percentile(latencies, .95), p99: percentile(latencies, .99) },
    bodySha256: createHash("sha256").update(bodyExpected).digest("hex"),
    combinedProcessCpuMs: (cpu.user + cpu.system) / 1000, combinedProcessRssBeforeBytes: rssBeforeBytes, combinedProcessRssAfterBytes: rssAfterBytes,
    connectionReuse: { distinctClientSockets: seenSockets.size, reused: seenSockets.size < completed },
    telemetry: { emitted, accepted, dropped, metricHttpSuccess: metrics?.counters["http.success"] ?? 0 },
  };
  await app.lifecycle.shutdown();
  server.stop(true);
  if (result.completed !== settings.requests) throw new Error(`${mode} completion count ${result.completed}/${settings.requests}`);
  if (errors.length) throw new Error(`${mode} had ${errors.length} response errors`);
  if (mode === "enabled" && (accepted !== emitted || dropped !== 0 || result.telemetry.metricHttpSuccess !== emitted)) {
    throw new Error(`telemetry accounting mismatch: ${JSON.stringify(result.telemetry)}`);
  }
  return result;
}

const results = [];
for (let trial = 1; trial <= sampleCount; trial++) {
  const modes: readonly Mode[] = trial % 2 === 0 ? ["enabled", "disabled"] : ["disabled", "enabled"];
  for (const mode of modes) results.push({ trial, ...(await oneMode(mode)) });
}
if (results.some((row) => row.bodySha256 !== createHash("sha256").update(bodyExpected).digest("hex"))) throw new Error("body parity failure");
if (results.some((row) => !row.connectionReuse.reused)) throw new Error("keep-alive reuse was not observed");
const record = {
  schemaVersion: 1, status: "complete", smoke: isSmoke, workload: { ...workloadConfig, responseBody: bodyExpected, selected: settings },
  candidate: { name: candidatePackage.name, version: candidatePackage.version, archive: resolve(archivePath), archiveSha256: sha(archiveBytes), packageRoot, packageJsonSha256: sha(await readFile(resolve(packageRoot, "package.json"))) },
  provenance: { configSha256: sha(configBytes), fixtureSha256: sha(fixtureBytes), harnessSha256: sha(harnessBytes), lockSha256: sha(lockBytes), host: hostname(), platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, bun: Bun.version, node: process.version },
  results,
};
if (outputPath) await Bun.write(outputPath, JSON.stringify(record, null, 2) + "\n");
console.log(JSON.stringify(record, null, 2));
