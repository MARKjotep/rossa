import { DbRepository, DbSchema, createSqliteDatabase, sqliteDialect, t } from "../../src/index";
import type { SQL } from "bun";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

interface Entry { id: number; label: string }
type Durability = "NORMAL" | "FULL";

const warmupCycles = positiveInt("BENCH_SQL_WARMUP_CYCLES", 100);
const measuredCycles = positiveInt("BENCH_SQL_CYCLES", 500);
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

function repository(db: SQL): DbRepository<Entry> {
  return new DbRepository<Entry>(db, new DbSchema<Entry>("bench_entries", {
    id: t.serial().primary,
    label: t.text().notNull,
  }, sqliteDialect));
}

async function cycle(entries: DbRepository<Entry>, id: number): Promise<void> {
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

async function runSample(sample: number, durability: Durability) {
  const directory = mkdtempSync(join(tmpdir(), "rossa-sqlite-durability-"));
  const filename = join(directory, "benchmark.sqlite");
  let connection: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
  try {
    const startupStarted = performance.now();
    connection = await createSqliteDatabase(filename, {
      journalMode: "WAL",
      synchronous: durability,
      busyTimeoutMs: 250,
      foreignKeys: true,
    });
    const entries = repository(connection.db);
    await entries.create();
    const startupMs = performance.now() - startupStarted;

    for (let id = 0; id < warmupCycles; id += 1) await cycle(entries, id);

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
    const p50 = percentile(latenciesMs, 0.5);
    const p95 = percentile(latenciesMs, 0.95);
    const p99 = percentile(latenciesMs, 0.99);
    return {
      sample,
      durability,
      startupMs: Number(startupMs.toFixed(3)),
      configuration: connection.info,
      warmupCycles,
      cycles: measuredCycles,
      sqlOperationsPerCycle: 4,
      sqlOperations: measuredCycles * 4,
      errors,
      errorRate: errors / measuredCycles,
      elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
      cyclesPerSecond: Number((measuredCycles / (elapsedMs / 1_000)).toFixed(2)),
      latencyMs: {
        cycleP50: p50 === null ? null : Number(p50.toFixed(3)),
        cycleP95: p95 === null ? null : Number(p95.toFixed(3)),
        cycleP99: p99 === null ? null : Number(p99.toFixed(3)),
      },
    };
  } finally {
    await connection?.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

const results = [];
for (let sample = 0; sample < sampleCount; sample += 1) {
  const order: Durability[] = sample % 2 === 0 ? ["NORMAL", "FULL"] : ["FULL", "NORMAL"];
  for (const durability of order) results.push(await runSample(sample + 1, durability));
}

console.log(JSON.stringify({
  metadata: {
    bun: Bun.version,
    platform: process.platform,
    architecture: process.arch,
    workload: "Sequential Rossa DbRepository insert/find/update/delete cycles; one connection and fresh isolated temporary file database per run.",
    warmupCycles,
    measuredCycles,
    sampleCountPerMode: sampleCount,
    order: "NORMAL then FULL for odd-numbered samples; FULL then NORMAL for even-numbered samples.",
    settings: {
      journalMode: "WAL",
      busyTimeoutMs: 250,
      foreignKeys: true,
      comparedSynchronousModes: { NORMAL: 1, FULL: 2 },
    },
    note: "Bounded same-host diagnostic; results are specific to this workload, runtime, filesystem and machine and do not select a production default.",
  },
  results,
}, null, 2));

if (results.some((result) => result.errors > 0)) process.exitCode = 1;
