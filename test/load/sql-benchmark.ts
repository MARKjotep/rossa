import { DbRepository, DbSchema, createSqliteDatabase, sqliteDialect, t } from "../../src/index";
import type { SQL } from "bun";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir, cpus, hostname, release } from "node:os";
import { join } from "node:path";

interface Entry { id: number; label: string }
const warmupCycles = positiveInt("BENCH_SQL_WARMUP_CYCLES", 100);
const measuredCycles = positiveInt("BENCH_SQL_CYCLES", 1_000);
const sampleCount = positiveInt("BENCH_SQL_SAMPLES", 3);
if (sampleCount < 3) throw new Error("BENCH_SQL_SAMPLES must be at least 3");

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

function repository(db: SQL): DbRepository<Entry> {
  return new DbRepository<Entry>(db, new DbSchema<Entry>("bench_entries", {
    id: t.serial().primary,
    label: t.text().notNull,
  }, sqliteDialect));
}

async function cycle(entries: DbRepository<Entry>, id: number): Promise<void> {
  const inserted = await entries.insert({ label: `entry-${id}` } as Entry);
  if (inserted?.id === undefined) throw new Error("insert did not return an id");
  const found = await entries.find({ id: inserted.id });
  if (!found || found.label !== `entry-${id}`) throw new Error("find returned unexpected row");
  const updated = await entries.update({ id: inserted.id }, { label: `updated-${id}` });
  if (updated[0]?.label !== `updated-${id}`) throw new Error("update returned unexpected row");
  const deleted = await entries.delete({ id: inserted.id });
  if (deleted.length !== 1) throw new Error("delete did not remove exactly one row");
}

const results = [];
for (let sample = 0; sample < sampleCount; sample += 1) {
  const directory = mkdtempSync(join(tmpdir(), "rossa-sql-bench-"));
  const filename = join(directory, "benchmark.sqlite");
  let connection: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
  let startupMs = 0;
  try {
    const startupStarted = performance.now();
    connection = await createSqliteDatabase(filename, {
      journalMode: "WAL",
      synchronous: "NORMAL",
      busyTimeoutMs: 250,
      foreignKeys: true,
    });
    const entries = repository(connection.db);
    await entries.create();
    startupMs = performance.now() - startupStarted;

    for (let id = 0; id < warmupCycles; id += 1) await cycle(entries, id);
    const rssBefore = process.memoryUsage().rss;
    const cpuBefore = process.cpuUsage();
    const latenciesMs: number[] = [];
    let errors = 0;
    const started = performance.now();
    for (let id = warmupCycles; id < warmupCycles + measuredCycles; id += 1) {
      const cycleStarted = performance.now();
      try {
        await cycle(entries, id);
        latenciesMs.push(performance.now() - cycleStarted);
      } catch {
        errors += 1;
      }
    }
    const elapsedMs = performance.now() - started;
    const cpu = process.cpuUsage(cpuBefore);
    const rssAfter = process.memoryUsage().rss;
    results.push({
      sample: sample + 1,
      startupMs: Number(startupMs.toFixed(3)),
      configuration: connection.info,
      cycles: measuredCycles,
      sqlOperations: measuredCycles * 4,
      errors,
      errorRate: errors / measuredCycles,
      elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
      cyclesPerSecond: Number((measuredCycles / (elapsedMs / 1_000)).toFixed(2)),
      latencyMs: {
        cycleP50: Number(percentile(latenciesMs, 0.5).toFixed(3)),
        cycleP95: Number(percentile(latenciesMs, 0.95).toFixed(3)),
        cycleP99: Number(percentile(latenciesMs, 0.99).toFixed(3)),
      },
      processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
      rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
      rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    });
  } finally {
    await connection?.close();
    rmSync(directory, { recursive: true, force: true });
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
    workload: "Rossa DbRepository SQLite insert/find/update/delete cycle; one connection, sequential cycles, isolated temporary database per sample.",
    warmupCycles,
    measuredCycles,
    sampleCount,
    note: "SQLite-only local baseline; no cross-engine or remote-database equivalence is claimed.",
  },
  results,
}, null, 2));

if (results.some((result) => result.errors > 0)) process.exitCode = 1;
