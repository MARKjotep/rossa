import { cpus, loadavg, release } from "node:os";
import { resolve } from "node:path";
import { getFreePort } from "../../free-port";
import { runGeneratorChildFromArgv, runHttpGenerator, type Workload } from "../bun-http-generator";

if (process.argv[2] === "--http-generator-child") {
  await runGeneratorChildFromArgv();
  process.exit(0);
}

const { createPeerFixture, peerWorkloadScenarios } = await import("./peer-fixture");
const output = process.argv[2];
if (!output) throw new Error("Pass an output path for the peer results.");
const nextDir = resolve("test/load/bench-deps/next");
const nextBin = resolve(nextDir, "node_modules/next/dist/bin/next");
if (!(await Bun.file(resolve(nextDir, ".next/BUILD_ID")).exists())) {
  throw new Error("Build the pinned Next.js benchmark fixture before running this comparison.");
}

const workloads = [
  { name: "plain-text", path: "/plain", expectedBody: "ok" },
  { name: "fixed-json", path: "/json", expectedBody: '{"ok":true,"id":"123","value":42}' },
  { name: "dynamic-json", path: "/items/123", expectedBody: '{"id":"123","value":42}' },
] as const;

const frameworks = ["raw-bun-fetch", "rossa", "elysia", "hono", "next-app-router", "raw-bun-native"] as const;
type Framework = typeof frameworks[number];
const requestedSamples = Number(process.env.ROSSA_SHARED_SAMPLES ?? 5);
const sampleOffset = Number(process.env.ROSSA_SHARED_SAMPLE_OFFSET ?? 0);
if (!Number.isSafeInteger(requestedSamples) || requestedSamples < 1 || requestedSamples > 20) {
  throw new Error("ROSSA_SHARED_SAMPLES must be an integer from 1 through 20.");
}
if (!Number.isSafeInteger(sampleOffset) || sampleOffset < 0) {
  throw new Error("ROSSA_SHARED_SAMPLE_OFFSET must be a non-negative integer.");
}
const configuration = { concurrency: 8, warmupRequests: 3_000, requests: 12_000, samples: requestedSamples, sampleOffset, connectionPolicy: "keep-alive" } as const;

async function startNext() {
  const host = "127.0.0.1";
  const port = await getFreePort();
  const url = new URL(`http://${host}:${port}`);
  const child = Bun.spawn(["node", nextBin, "start", "-H", host, "-p", String(port)], {
    cwd: nextDir,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdout: "ignore",
    stderr: "inherit",
  });
  async function stop() {
    if (child.exitCode !== null) return;
    child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 5_000);
    try { await child.exited; } finally { clearTimeout(timer); }
  }
  try {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline && child.exitCode === null) {
      try {
        const response = await fetch(new URL("/plain", url), {
          headers: { connection: "close" },
          signal: AbortSignal.timeout(1_000),
        });
        if (response.status === 200 && await response.text() === "ok") return { url, stop };
      } catch {}
      await Bun.sleep(50);
    }
    throw new Error(`Next.js failed readiness (exit ${child.exitCode})`);
  } catch (error) {
    await stop();
    throw error;
  }
}

function start(framework: Framework) {
  if (framework === "next-app-router") return startNext();
  return createPeerFixture(framework, peerWorkloadScenarios.fixed)
    .then(fixture => fixture.listen());
}

async function generate(url: URL, workload: Workload, total: number) {
  const { concurrency, connectionPolicy } = configuration;
  const { clientRecords, ...result } = await runHttpGenerator(url.href, workload, total, concurrency, 45_000, connectionPolicy);
  if (clientRecords.length !== total) throw new Error("Incomplete generator records");
  const firstError = clientRecords.find(record => record.error)?.error;
  return { ...result, ...(firstError === undefined ? {} : { firstError }) };
}

const metadata = {
  configuration,
  cpu: cpus()[0]?.model,
  logicalCpuCount: cpus().length,
  platform: `${process.platform}-${process.arch} ${release()}`,
  bun: Bun.version,
  node: Bun.spawnSync(["node", "--version"]).stdout.toString().trim(),
  startedAt: new Date().toISOString(),
};
const rows = [];
for (let round = 0; round < configuration.samples; round++) {
  const absoluteRound = round + configuration.sampleOffset;
  const orderOffset = absoluteRound % frameworks.length;
  for (const framework of [...frameworks.slice(orderOffset), ...frameworks.slice(0, orderOffset)]) {
    const startLoad = loadavg();
    const server = await start(framework);
    try {
      for (const { name, ...workload } of workloads) {
        const input = { ...workload, method: "GET", expectedStatus: 200 } as const;
        const warmup = await generate(server.url, input, configuration.warmupRequests);
        const measured = await generate(server.url, input, configuration.requests);
        rows.push({ round: absoluteRound + 1, framework, workload: name, warmup, measured, startLoad, endLoad: loadavg() });
      }
    } finally {
      await server.stop();
    }
    await Bun.write(output, JSON.stringify({ metadata, rows }, null, 2) + "\n");
    console.log(`Round ${absoluteRound + 1}: ${framework}`);
  }
}
if (rows.some(({ warmup, measured }) => warmup.errors || measured.errors)) process.exitCode = 1;
