import { resolve } from "node:path";
import { cpus, release } from "node:os";

const [directory, output, additionalSharedFile] = process.argv.slice(2);
if (!directory || !output) {
  throw new Error("Usage: bun scripts/bench/summarize-v020-http.ts <run-directory> <output.json> [additional-shared-client.json]");
}
const read = (name: string) => Bun.file(resolve(directory, name));
const digest = async (name: string) =>
  new Bun.CryptoHasher("sha256").update(await read(name).bytes()).digest("hex");

type Latency = { p50: number; p95: number; p99: number };
type Metrics = { rps: number; latency: Latency; requests: number; errors: number; warmupErrors: number; measuredMs: number };
type FixedRow = {
  variant: string;
  trial: number;
  measured: {
    completed: number; failed: number; dropped: number; unfinished: number;
    elapsedMs: number; requestsPerSecond: number; latencyMs: Latency;
    window: { sufficient: boolean };
  };
  warmup: { failed: number };
  server: { scoringEnabled: boolean; cpuMs: number | null; rssPeakBytes: number | null };
  connectionReuse: { measuredTraffic: { verified: boolean } };
};
type SharedRow = {
  round: number; framework: string; workload: string;
  warmup: { requests: number; errors: number };
  measured: { requests: number; errors: number; requestsPerSecond: number; latencyMs: Latency; elapsedSeconds: number };
};

function median(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[middle]!;
  return (sorted[middle - 1]! + sorted[middle]!) / 2;
}
function cv(values: number[]) {
  const mean = values.reduce((sum, n) => sum + n, 0) / values.length;
  return 100 * Math.sqrt(values.reduce((sum, n) => sum + (n - mean) ** 2, 0) / values.length) / mean;
}
function statistics(rows: Metrics[]) {
  const rps = rows.map(row => row.rps);
  const p50 = rows.map(row => row.latency.p50);
  const p95 = rows.map(row => row.latency.p95);
  const p99 = rows.map(row => row.latency.p99);
  return {
    rps: median(rps), p50Ms: median(p50), p95Ms: median(p95), p99Ms: median(p99),
    rpsCvPct: cv(rps), p95CvPct: cv(p95), p99CvPct: cv(p99),
  };
}

const fixed = [];
for (const session of [1, 2]) {
  const result = await read(`fixed-${session}-results.json`).json() as {
    status: string; generatedAt: string; results: FixedRow[];
  };
  if (result.status !== "complete" || result.results.length !== 25) {
    throw new Error(`Fixed JSON session ${session} is incomplete.`);
  }
  const rows = result.results.map(row => {
    const { measured, server } = row;
    return {
      id: row.variant, trial: row.trial, rps: measured.requestsPerSecond, latency: measured.latencyMs,
      requests: measured.completed, errors: measured.failed, warmupErrors: row.warmup.failed,
      dropped: measured.dropped, unfinished: measured.unfinished, measuredMs: measured.elapsedMs,
      windowSufficient: measured.window.sufficient, scoringEnabled: server.scoringEnabled,
      keepAliveVerified: row.connectionReuse.measuredTraffic.verified,
      cpuUs: server.cpuMs === null ? null : server.cpuMs * 1_000 / measured.completed,
      peakRssMiB: server.rssPeakBytes === null ? null : server.rssPeakBytes / 1_048_576,
    };
  });
  const stats = ["bun-a", "bun-b", "rossa", "elysia", "hono"].map(id => {
    const group = rows.filter(row => row.id === id);
    if (group.length !== 5 || new Set(group.map(row => row.trial)).size !== 5) {
      throw new Error(`Bad fixed JSON trial count for ${id} in session ${session}.`);
    }
    const cpu = group.flatMap(row => row.cpuUs === null ? [] : [row.cpuUs]);
    const rss = group.flatMap(row => row.peakRssMiB === null ? [] : [row.peakRssMiB]);
    return {
      id, ...statistics(group),
      cpuUs: cpu.length === group.length ? median(cpu) : null,
      peakRssMiB: rss.length === group.length ? median(rss) : null,
      allTrialsUsable: group.every(row => row.requests === 100_000 && row.errors === 0 &&
        row.warmupErrors === 0 && row.dropped === 0 && row.unfinished === 0 &&
        row.windowSufficient && row.scoringEnabled && row.keepAliveVerified),
    };
  });
  fixed.push({ session, startedAt: result.generatedAt, stats, rows });
}

const full = await read("shared-client.json").json() as {
  metadata: { cpu?: string; logicalCpuCount?: number; platform?: string; bun: string; node: string; startedAt: string };
  rows: SharedRow[];
};
const additional = additionalSharedFile
  ? await Bun.file(resolve(additionalSharedFile)).json() as { rows: typeof full.rows }
  : { rows: [] as typeof full.rows };
const allSharedRows = [...full.rows, ...additional.rows];
const sharedRows = allSharedRows.map(({ framework, workload, round, warmup, measured }) => ({
  framework, workload, round, rps: measured.requestsPerSecond, latency: measured.latencyMs,
  requests: measured.requests, errors: measured.errors, warmupRequests: warmup.requests,
  warmupErrors: warmup.errors, measuredMs: measured.elapsedSeconds * 1_000,
}));
if (sharedRows.length < 90 || new Set(sharedRows.map(row => `${row.framework}/${row.workload}/${row.round}`)).size !== sharedRows.length) {
  throw new Error("Shared-client trial matrix is incomplete or has duplicate round identities.");
}
const sharedStats = [...new Set(sharedRows.map(row => `${row.framework}/${row.workload}`))].map(id => {
  const group = sharedRows.filter(row => `${row.framework}/${row.workload}` === id);
  if (group.length < 3) throw new Error(`Bad shared-client trial count for ${id}.`);
  return { id, ...statistics(group) };
});
const hostChecks = (await read("host.log").text()).split("\n").filter(line => / logical_cpus=/.test(line));
const summary = {
  sourceBase: (await read("source-base.txt").text()).trim(),
  runtimeSha256: await digest("package/dist/index.js"),
  benchmarkTarballSha256: await digest("rossa-0.2.0.tgz"),
  sourceManifestSha256: await digest("source.sha256"),
  host: {
    cpu: full.metadata.cpu ?? cpus()[0]?.model,
    logicalCpuCount: full.metadata.logicalCpuCount ?? cpus().length,
    platform: full.metadata.platform ?? release(),
    bun: full.metadata.bun,
    node: full.metadata.node,
    checks: hostChecks,
  },
  fixed: { requestsPerTrial: 100_000, concurrency: 8, sessions: fixed },
  shared: { warmupPerTrial: 3_000, requestsPerTrial: 12_000, concurrency: 8, startedAt: full.metadata.startedAt, stats: sharedStats, rows: sharedRows },
};
await Bun.write(output, JSON.stringify(summary, null, 2) + "\n");
console.log(`Wrote ${output} with ${fixed.length * 25 + sharedRows.length} trial rows`);
