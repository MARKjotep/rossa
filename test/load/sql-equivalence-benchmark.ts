import { loadBenchmarkRuntime } from "./candidate-package-runtime";
import type { DbRepository as DbRepositoryType } from "../../src/index";
import type { SQL } from "bun";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir, cpus, hostname, release } from "node:os";
import { join } from "node:path";

const candidateRuntime = await loadBenchmarkRuntime();
const { DbRepository, DbSchema, createSqliteDatabase, sqliteDialect, t } = candidateRuntime.exports as typeof import("../../src/index");

interface Entry { id: number; label: string }
type Mode = "repository" | "rawSql";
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

function percentile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!;
}

function repository(db: SQL): DbRepositoryType<Entry> {
  return new DbRepository<Entry>(db, new DbSchema<Entry>("bench_entries", {
    id: t.serial().primary,
    label: t.text().notNull,
  }, sqliteDialect));
}

async function repositoryCycle(entries: DbRepositoryType<Entry>, id: number): Promise<void> {
  const label = `entry-${id}`;
  const inserted = await entries.insert({ label } as Entry);
  if (inserted?.id === undefined || inserted.label !== label) throw new Error("insert returned unexpected row");
  const found = await entries.find({ id: inserted.id });
  if (!found || found.id !== inserted.id || found.label !== label) throw new Error("find returned unexpected row");
  const updatedLabel = `updated-${id}`;
  const updated = await entries.update({ id: inserted.id }, { label: updatedLabel });
  if (updated[0]?.id !== inserted.id || updated[0]?.label !== updatedLabel) throw new Error("update returned unexpected row");
  const deleted = await entries.delete({ id: inserted.id });
  if (deleted.length !== 1 || deleted[0]?.id !== inserted.id || deleted[0]?.label !== updatedLabel) {
    throw new Error("delete did not remove the expected row");
  }
}

async function rawSqlCycle(db: SQL, id: number): Promise<void> {
  const label = `entry-${id}`;
  const [inserted] = await db<Entry[]>`INSERT INTO bench_entries (label) VALUES (${label}) RETURNING id, label`;
  if (!inserted || inserted.id === undefined || inserted.label !== label) throw new Error("insert returned unexpected row");
  const [found] = await db<Entry[]>`SELECT id, label FROM bench_entries WHERE id = ${inserted.id} LIMIT 1`;
  if (!found || found.id !== inserted.id || found.label !== label) throw new Error("find returned unexpected row");
  const updatedLabel = `updated-${id}`;
  const [updated] = await db<Entry[]>`UPDATE bench_entries SET label = ${updatedLabel} WHERE id = ${inserted.id} RETURNING id, label`;
  if (!updated || updated.id !== inserted.id || updated.label !== updatedLabel) throw new Error("update returned unexpected row");
  const deleted = await db<Entry[]>`DELETE FROM bench_entries WHERE id = ${inserted.id} RETURNING id, label`;
  if (deleted.length !== 1 || deleted[0]?.id !== inserted.id || deleted[0]?.label !== updatedLabel) {
    throw new Error("delete did not remove the expected row");
  }
}

async function runSample(sample: number, mode: Mode) {
  const directory = mkdtempSync(join(tmpdir(), "rossa-sql-equivalence-"));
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
    const entries = mode === "repository" ? repository(connection.db) : undefined;
    if (entries) await entries.create();
    else await connection.db`CREATE TABLE bench_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL)`;
    startupMs = performance.now() - startupStarted;

    const cycle = mode === "repository"
      ? (id: number) => repositoryCycle(entries!, id)
      : (id: number) => rawSqlCycle(connection!.db, id);
    for (let id = 0; id < warmupCycles; id += 1) await cycle(id);

    const rssBefore = process.memoryUsage().rss;
    const cpuBefore = process.cpuUsage();
    const latenciesMs: number[] = [];
    let errors = 0;
    const started = performance.now();
    for (let id = warmupCycles; id < warmupCycles + measuredCycles; id += 1) {
      const cycleStarted = performance.now();
      try {
        await cycle(id);
        latenciesMs.push(performance.now() - cycleStarted);
      } catch {
        errors += 1;
      }
    }
    const elapsedMs = performance.now() - started;
    const cpu = process.cpuUsage(cpuBefore);
    const rssAfter = process.memoryUsage().rss;
    return {
      sample,
      mode,
      startupMs: Number(startupMs.toFixed(3)),
      configuration: connection.info,
      cycles: measuredCycles,
      sqlOperationsPerCycle: 4,
      sqlOperations: measuredCycles * 4,
      errors,
      errorRate: errors / measuredCycles,
      elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
      cyclesPerSecond: Number((measuredCycles / (elapsedMs / 1_000)).toFixed(2)),
      latencyMs: {
        cycleP50: percentile(latenciesMs, 0.5) === null ? null : Number(percentile(latenciesMs, 0.5)!.toFixed(3)),
        cycleP95: percentile(latenciesMs, 0.95) === null ? null : Number(percentile(latenciesMs, 0.95)!.toFixed(3)),
        cycleP99: percentile(latenciesMs, 0.99) === null ? null : Number(percentile(latenciesMs, 0.99)!.toFixed(3)),
      },
      processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
      rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
      rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    };
  } finally {
    await connection?.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const results = [];
for (let sample = 0; sample < sampleCount; sample += 1) {
  const order: Mode[] = sample % 2 === 0 ? ["repository", "rawSql"] : ["rawSql", "repository"];
  for (const mode of order) results.push(await runSample(sample + 1, mode));
}

console.log(JSON.stringify({
  metadata: {
    commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
    bun: Bun.version,
    os: `${process.platform}-${process.arch} ${release()}`,
    host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported",
    logicalCpuCount: cpus().length,
    workload: "Matched Rossa DbRepository and parameterized Bun SQL SQLite insert/find/update/delete cycles; one connection and isolated temporary database per run.",
    warmupCycles,
    measuredCycles,
    sampleCount,
    peerOrder: "Alternates repository-first and raw-SQL-first by sample.",
    driver: "Bun.SQL with its bundled SQLite driver; identical SQLite engine and connection settings for both peers.",
    note: "Local SQLite peer comparison only; does not claim cross-engine, remote database, or equal server/resource costs.",
    ...candidateRuntime.metadata,
  },
  results,
}, null, 2));

if (results.some((result) => result.errors > 0)) process.exitCode = 1;
