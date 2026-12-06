import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createSqliteDatabase } from "@/db";

async function holder(filename: string, releaseAfter?: number) {
  const child = spawn(process.execPath, [join(import.meta.dir, "../fixtures/sqlite-busy-lock-holder.ts"), filename, String(releaseAfter ?? 10000)], { stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => { stderr += chunk; });
  const lines = createInterface({ input: child.stdout });
  const ready = new Promise<void>((resolve, reject) => {
    const watchdog = setTimeout(() => reject(new Error("holder readiness watchdog expired")), 5000);
    lines.once("line", (line) => {
      clearTimeout(watchdog);
      if (line === "READY") resolve();
      else reject(new Error(`unexpected holder marker: ${line}`));
    });
    child.once("error", reject);
    child.once("exit", (code) => { clearTimeout(watchdog); reject(new Error(`holder exited ${code}: ${stderr}`)); });
  });
  const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
  try { await ready; } catch (error) { child.kill(); await exited; lines.close(); throw error; }
  return {
    async close() {
      if (releaseAfter === undefined && child.exitCode === null && child.signalCode === null) {
        child.stdin.end();
      }
      const watchdog = setTimeout(() => child.kill("SIGKILL"), 2000);
      const code = await exited;
      clearTimeout(watchdog);
      lines.close();
      expect(code).toBe(0);
    },
  };
}

test("qualifies IMMEDIATE admission under an external WAL writer", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rossa-busy-admission-"));
  const filename = join(dir, "db.sqlite");
  const connections: Awaited<ReturnType<typeof createSqliteDatabase>>[] = [];
  let lock: Awaited<ReturnType<typeof holder>> | undefined;
  try {
    const setup = await createSqliteDatabase(filename); connections.push(setup);
    await setup.db`CREATE TABLE records (id INTEGER PRIMARY KEY)`;
    const defaultWriter = await createSqliteDatabase(filename); connections.push(defaultWriter);
    const zeroWriter = await createSqliteDatabase(filename, { busyTimeoutMs: 0 }); connections.push(zeroWriter);
    const reader = await createSqliteDatabase(filename, { busyTimeoutMs: 0 }); connections.push(reader);
    expect(defaultWriter.info.journalMode).toBe("wal");
    expect(defaultWriter.info.busyTimeoutMs).toBe(5000);
    expect(zeroWriter.info.busyTimeoutMs).toBe(0);

    lock = await holder(filename);
    let entries = 0;
    const failure = await zeroWriter.db.begin("IMMEDIATE", async () => { entries++; }).then(() => undefined, (error: unknown) => error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).toHaveProperty("code", "SQLITE_BUSY");
    expect(failure).toHaveProperty("errno", 5);
    expect(entries).toBe(0);
    expect(await reader.db`SELECT * FROM records`).toHaveLength(0);
    await lock.close(); lock = undefined;
    await zeroWriter.db.begin("IMMEDIATE", async (tx) => { entries++; await tx`INSERT INTO records DEFAULT VALUES`; });
    expect(entries).toBe(1);

    lock = await holder(filename, 300);
    let timerFired = false;
    const timer = setTimeout(() => { timerFired = true; }, 20);
    const started = performance.now();
    try {
      await defaultWriter.db.begin("IMMEDIATE", async () => undefined);
      const elapsed = performance.now() - started;
      const firedAtAdmission = timerFired;
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(timerFired).toBe(true);
      console.log(`native wait diagnostic: ${elapsed.toFixed(1)}ms, timer at admission=${firedAtAdmission}`);
    } finally { clearTimeout(timer); }
    await lock.close(); lock = undefined;
  } finally {
    if (lock) await lock.close();
    for (const connection of connections.reverse()) await connection.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);

test("zero native wait permits an in-process release timer to run", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rossa-busy-local-"));
  const filename = join(dir, "db.sqlite");
  const connections: Awaited<ReturnType<typeof createSqliteDatabase>>[] = [];
  try {
    const blocker = await createSqliteDatabase(filename, { busyTimeoutMs: 0 }); connections.push(blocker);
    const contender = await createSqliteDatabase(filename, { busyTimeoutMs: 0 }); connections.push(contender);
    await blocker.db`BEGIN IMMEDIATE`;
    let released = false;
    const release = new Promise<void>((resolve, reject) => setTimeout(() => {
      blocker.db`ROLLBACK`.then(() => { released = true; resolve(); }, reject);
    }, 30));
    let entries = 0;
    const error = await contender.db.begin("IMMEDIATE", async () => { entries++; }).then(() => undefined, (failure: unknown) => failure);
    expect(error).toHaveProperty("code", "SQLITE_BUSY");
    expect(entries).toBe(0);
    await release;
    expect(released).toBe(true);
    await contender.db.begin("IMMEDIATE", async () => { entries++; });
    expect(entries).toBe(1);
  } finally {
    for (const connection of connections.reverse()) await connection.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 5000);
