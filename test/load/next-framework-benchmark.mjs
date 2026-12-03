import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cpus, hostname, release } from "node:os";
import { runHttpGenerator } from "./node-http-generator.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const depsDir = resolve(process.env.BENCH_DEPS_DIR ?? join(here, "bench-deps/next"));
const nextBin = join(depsDir, "node_modules", "next", "dist", "bin", "next");
const buildIdPath = join(depsDir, ".next", "BUILD_ID");

const warmupRequests = positiveInt("BENCH_HTTP_WARMUP_REQUESTS", 1_000);
const sampleRequests = positiveInt("BENCH_HTTP_SAMPLE_REQUESTS", 5_000);
const concurrency = positiveInt("BENCH_HTTP_CONCURRENCY", 8);
const samples = positiveInt("BENCH_HTTP_SAMPLES", 3);
const startTimeoutMs = positiveInt("BENCH_NEXT_START_TIMEOUT_MS", 60_000);
if (samples < 3) throw new Error("BENCH_HTTP_SAMPLES must be at least 3");

const httpConnectionPolicy = {
  requestHeader: "Connection: close",
  reuse: false,
  profile: "reproducibility; not production-representative",
};

const payload = { ok: true, id: "123", value: 42 };
const payloadText = JSON.stringify(payload);
const workloads = [
  { name: "plain-text", path: "/plain", expected: "ok", expectedContentType: "text/plain; charset=utf-8" },
  { name: "json-fixed-route", path: "/json", expected: payloadText, expectedContentType: "application/json" },
  {
    name: "dynamic-json-route",
    path: "/items/123",
    expected: '{"id":"123","value":42}',
    expectedContentType: "application/json",
  },
];

const resultPath = resolve(
  process.env.BENCH_RESULT_PATH ?? join(here, "results", "2026-12-03", "next-framework.json"),
);

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

async function freePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not determine an available TCP port");
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return address.port;
}

async function assertBuildPresent() {
  try {
    await readFile(buildIdPath, "utf8");
  } catch {
    throw new Error(
      `Missing Next.js production build at ${join(depsDir, ".next")}. ` +
        `Run: bun install --cwd=${depsDir} --ignore-scripts && ` +
        `(cd ${depsDir} && NEXT_TELEMETRY_DISABLED=1 ./node_modules/.bin/next build)`,
    );
  }
}

function waitForExit(child) {
  return new Promise((resolveExit) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolveExit({ code: child.exitCode, signal: child.signalCode });
      return;
    }
    child.once("exit", (code, signal) => resolveExit({ code, signal }));
  });
}

async function startServer() {
  const port = await freePort();
  const child = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: depsDir,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + startTimeoutMs;
  let exited = false;
  child.once("exit", () => { exited = true; });

  while (Date.now() < deadline) {
    if (exited) {
      throw new Error(
        `Next.js server exited before becoming ready (code ${child.exitCode}, signal ${child.signalCode})` +
          `${stderr.trim() ? `; stderr: ${stderr.trim()}` : ""}`,
      );
    }
    try {
      const response = await fetch(`${url}/plain`, { headers: { connection: "close" } });
      const body = await response.text();
      if (response.status === 200 && body === "ok") {
        return {
          url,
          stop: async () => {
            if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
            const timer = setTimeout(() => {
              if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
            }, 5_000);
            await waitForExit(child);
            clearTimeout(timer);
          },
        };
      }
    } catch {
      // Server not accepting connections yet; retry until the bounded deadline.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
  }

  child.kill("SIGKILL");
  await waitForExit(child);
  throw new Error(
    `Next.js server did not become ready within ${startTimeoutMs} ms` +
      `${stderr.trim() ? `; stderr: ${stderr.trim()}` : ""}`,
  );
}

async function packageVersion(name) {
  const manifest = JSON.parse(await readFile(join(depsDir, "node_modules", name, "package.json"), "utf8"));
  return manifest.version;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function coefficientOfVariation(values) {
  if (values.length === 0) return null;
  const mean = values.reduce((total, value) => total + value, 0) / values.length;
  if (mean === 0) return null;
  const variance = values.reduce((total, value) => total + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

await assertBuildPresent();

const versions = {
  next: await packageVersion("next"),
  react: await packageVersion("react"),
  reactDom: await packageVersion("react-dom"),
};

const reports = [];
for (const workload of workloads) {
  const trialResults = [];
  let startupMs = 0;
  for (let sample = 0; sample < samples; sample += 1) {
    const startupStarted = performance.now();
    const server = await startServer();
    startupMs += performance.now() - startupStarted;
    try {
      const warmup = await runHttpGenerator({ url: server.url, workload, total: warmupRequests, concurrency });
      trialResults.push({
        ...(await runHttpGenerator({ url: server.url, workload, total: sampleRequests, concurrency })),
        warmup: { requests: warmup.requests, errors: warmup.errors, clientRecords: warmup.clientRecords },
      });
    } finally {
      await server.stop();
    }
  }
  const throughputs = trialResults.map((result) => result.requestsPerSecond);
  reports.push({
    framework: "next-app-router",
    workload: workload.name,
    configuration: {
      warmupRequests,
      requestsPerSample: sampleRequests,
      samples,
      concurrency,
      startTimeoutMs,
      httpConnectionPolicy,
    },
    startupMsMean: Number((startupMs / samples).toFixed(3)),
    throughputCv: coefficientOfVariation(throughputs),
    results: trialResults,
  });
}

let revision = "unavailable";
try {
  const { execFileSync } = await import("node:child_process");
  revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  // Benchmark output remains useful in source archives without .git metadata.
}

const output = {
  metadata: {
    benchmark: "next-framework",
    commit: revision,
    node: process.version,
    runtime: "node",
    buildMode: "next build + next start (no dev server)",
    os: `${process.platform}-${process.arch} ${release()}`,
    host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported",
    logicalCpuCount: cpus().length,
    frameworkVersions: versions,
    benchmarkVersion: 1,
    depsDir,
    resultPath,
    measurement:
      "A fresh Next.js production server is spawned as a child for each sample; each warm-up and measured localhost client batch runs in a separate generator child. Latency records and CPU/RSS cover the generator child only; server CPU/RSS are not measured.",
    runtimeNote:
      "Node.js-run Next.js results are reported separately from Bun-runtime comparisons. Cross-runtime equivalence is not claimed.",
    fetchNote:
      "Each short-lived request sends Connection: close; connection reuse is disabled. This is a reproducibility profile, not production-representative.",
    httpConnectionPolicy,
  },
  reports,
};

await mkdir(dirname(resultPath), { recursive: true });
await writeFile(resultPath, `${JSON.stringify(output, null, 2)}\n`);

console.log(`Next.js framework benchmark (Node ${process.version}, Next ${versions.next})`);
for (const report of reports) {
  const throughputs = report.results.map((result) => result.requestsPerSecond);
  const p50s = report.results.map((result) => result.latencyMs.p50);
  const p95s = report.results.map((result) => result.latencyMs.p95);
  const p99s = report.results.map((result) => result.latencyMs.p99);
  const errors = report.results.reduce((total, result) => total + result.errors + result.warmup.errors, 0);
  console.log(
    `${report.workload}: ${median(throughputs).toFixed(2)} req/s, ` +
      `p50 ${median(p50s).toFixed(3)} ms, p95 ${median(p95s).toFixed(3)} ms, p99 ${median(p99s).toFixed(3)} ms, ` +
      `errors ${errors}, throughput CV ${(report.throughputCv * 100).toFixed(2)}%`,
  );
}
console.log(`Wrote ${resultPath}`);

if (reports.some((report) => report.results.some((result) => result.errors > 0 || result.warmup.errors > 0))) {
  process.exitCode = 1;
}
