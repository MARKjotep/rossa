import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import { createSqliteDatabase, DbRepository, DbSchema, sqliteDialect, SqliteAdmissionTimeoutError, t } from "@/db";

const opts = { sqliteMode: "immediate" as const, sqliteBusyRetry: { timeoutMs: 500 } };

test("SQLite parent and transaction clients share the connection's busy timeout", async () => {
  const configured = await createSqliteDatabase(":memory:", { busyTimeoutMs: 0 });
  const direct = new SQL(":memory:");
  try {
    for (const db of [configured.db, direct]) {
      await db`PRAGMA busy_timeout = 0`;
      await db.begin("IMMEDIATE", async (tx) => {
        expect((await tx<{ timeout: number }[]>`PRAGMA busy_timeout`)[0]?.timeout).toBe(0);
        await tx`PRAGMA busy_timeout = 37`;
      });
      expect((await db<{ timeout: number }[]>`PRAGMA busy_timeout`)[0]?.timeout).toBe(37);
      await expect(db.reserve()).rejects.toThrow();
    }
  } finally { await direct.close(); await configured.close(); }
});
function repo(db: Awaited<ReturnType<typeof createSqliteDatabase>>["db"]) {
  return new DbRepository(db, new DbSchema<{ id: number; label: string }>("entries", { id: t.serial().primary, label: t.text().notNull }, sqliteDialect));
}

test("asynchronous admission retries a pre-callback busy result and commits once", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rossa-async-"));
  const path = join(dir, "db.sqlite");
  const blocker = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  const writer = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  try {
    const entries = repo(writer.db); await entries.create();
    await blocker.db`BEGIN IMMEDIATE`;
    let timerFired = false, calls = 0;
    const release = new Promise<void>((resolve, reject) => setTimeout(() => {
      timerFired = true; blocker.db`ROLLBACK`.then(() => resolve(), reject);
    }, 30));
    await entries.transaction(async (tx) => { calls++; await tx.insert({ id: 1, label: "ok" }); }, opts);
    await release;
    expect(timerFired).toBe(true); expect(calls).toBe(1); expect(await entries.count()).toBe(1);
  } finally { await writer.close(); await blocker.close(); await rm(dir, { recursive: true, force: true }); }
});

test("queue timeout and abort do not enter callbacks or obstruct subsequent writers", async () => {
  const connection = await createSqliteDatabase(":memory:", { busyTimeoutMs: 0 });
  try {
    const entries = repo(connection.db); await entries.create();
    let release!: () => void, entered!: () => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    const hold = new Promise<void>((resolve) => { release = resolve; });
    const first = entries.transaction(async () => { entered(); await hold; }, opts);
    await started;
    let calls = 0;
    const timeout = entries.transaction(async () => { calls++; }, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 25 } });
    const controller = new AbortController();
    const aborted = entries.transaction(async () => { calls++; }, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 500, signal: controller.signal } });
    controller.abort();
    await expect(aborted).rejects.toHaveProperty("name", "AbortError");
    await expect(timeout).rejects.toBeInstanceOf(SqliteAdmissionTimeoutError);
    const next = entries.transaction(async () => { calls++; }, opts);
    release(); await first; await next; expect(calls).toBe(1);
  } finally { await connection.close(); }
});

test("busy retry times out or aborts during backoff and rejects invalid configuration", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rossa-async-")); const path = join(dir, "db.sqlite");
  const blocker = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  const writer = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  const defaultWriter = await createSqliteDatabase(path);
  try {
    const entries = repo(writer.db); await entries.create();
    await expect(repo(defaultWriter.db).transaction(async () => {}, opts)).rejects.toThrow("busy_timeout of zero");
    await expect(entries.transaction(async () => {}, { sqliteBusyRetry: { timeoutMs: 10 } })).rejects.toThrow("requires the SQLite dialect");
    await expect(entries.transaction(async () => {}, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 0 } })).rejects.toThrow("positive safe integer");
    await blocker.db`BEGIN IMMEDIATE`;
    let calls = 0;
    await expect(entries.transaction(async () => { calls++; }, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 30 } })).rejects.toBeInstanceOf(SqliteAdmissionTimeoutError);
    const controller = new AbortController(); setTimeout(() => controller.abort(), 15);
    await expect(entries.transaction(async () => { calls++; }, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 500, signal: controller.signal } })).rejects.toHaveProperty("name", "AbortError");
    await blocker.db`ROLLBACK`;
    await entries.transaction(async () => { calls++; }, opts); expect(calls).toBe(1);
  } finally { await defaultWriter.close(); await writer.close(); await blocker.close(); await rm(dir, { recursive: true, force: true }); }
});

test("callback failures are not replayed", async () => {
  const connection = await createSqliteDatabase(":memory:", { busyTimeoutMs: 0 });
  try {
    const entries = repo(connection.db); await entries.create(); let calls = 0;
    await expect(entries.transaction(async (tx) => { calls++; await tx.insert({ id: 1, label: "rollback" }); throw Object.assign(new Error("busy callback"), { code: "SQLITE_BUSY", errno: 5 }); }, opts)).rejects.toThrow();
    expect(calls).toBe(1); expect(await entries.count()).toBe(0);
  } finally { await connection.close(); }
});
