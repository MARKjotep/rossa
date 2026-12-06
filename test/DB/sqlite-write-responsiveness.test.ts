import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createSqliteDatabase, DbRepository, DbSchema, sqliteDialect, SqliteAdmissionTimeoutError, t } from "@/db";

test("HTTP stays responsive during SQLite writer admission and maps timeout safely", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rossa-http-admission-"));
  const path = join(dir, "events.sqlite");
  const writer = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  const reader = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  const localHolder = await createSqliteDatabase(path, { busyTimeoutMs: 0 });
  let child: ReturnType<typeof spawn> | undefined;
  let server: ReturnType<typeof Bun.serve> | undefined;
  try {
    await writer.db`CREATE TABLE events (id TEXT PRIMARY KEY)`;
    const repo = new DbRepository(writer.db, new DbSchema<{ id: string }>("events", { id: t.text().primary }, sqliteDialect));
    let callbacks = 0;
    server = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/health") return new Response("ok");
      if (url.pathname === "/read") return Response.json(await reader.db`SELECT id FROM events`);
      try {
        await repo.transaction(async (_scoped, tx) => {
          callbacks++;
          await tx`INSERT INTO events (id) VALUES (${url.searchParams.get("id")!})`;
        }, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: Number(url.searchParams.get("budget")) } });
        return new Response("accepted");
      } catch (error) {
        if (error instanceof SqliteAdmissionTimeoutError) return new Response("temporarily unavailable", { status: 503 });
        throw error;
      }
    } });
    const base = server.url.origin;
    const timed = async (route: string) => { const start = performance.now(); const response = await fetch(base + route); const body = await response.text(); return { response, body, ms: performance.now() - start }; };
    const control = await timed("/health");
    const budget = Math.max(500, control.ms + 400); // generous loopback scheduling allowance
    const startHolder = async () => {
      child = spawn(process.execPath, [join(import.meta.dir, "../fixtures/sqlite-busy-lock-holder.ts"), path, "5000"], { stdio: ["pipe", "pipe", "pipe"] });
      const processChild = child;
      const lines = createInterface({ input: processChild.stdout! });
      const exited = new Promise<number | null>((resolve) => processChild.once("exit", resolve));
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("holder readiness timeout")), 3000);
        lines.once("line", (line) => { clearTimeout(timer); line === "READY" ? resolve() : reject(new Error(line)); });
        processChild.once("error", reject);
        processChild.once("exit", () => { clearTimeout(timer); reject(new Error("holder exited before READY")); });
      });
      return async () => { processChild.stdin!.end("release\n"); const timer = setTimeout(() => processChild.kill("SIGKILL"), 2000); expect(await exited).toBe(0); clearTimeout(timer); lines.close(); child = undefined; };
    };
    let release = await startHolder();
    const ingest = timed("/ingest?id=once&budget=2000");
    const health = await timed("/health"); const read = await timed("/read");
    expect(health.body).toBe("ok"); expect(JSON.parse(read.body)).toEqual([]);
    expect(health.ms).toBeLessThan(budget); expect(read.ms).toBeLessThan(budget);
    expect(callbacks).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(callbacks).toBe(0);
    await release();
    expect((await ingest).response.status).toBe(200); expect(callbacks).toBe(1);
    expect(await reader.db`SELECT id FROM events`).toEqual([{ id: "once" }]);
    release = await startHolder();
    const timeout = timed("/ingest?id=timeout&budget=100");
    expect((await timed("/health")).body).toBe("ok");
    expect(JSON.parse((await timed("/read")).body)).toEqual([{ id: "once" }]);
    const failed = await timeout;
    expect(failed.response.status).toBe(503); expect(failed.body).toBe("temporarily unavailable");
    expect(callbacks).toBe(1); expect(await reader.db`SELECT id FROM events`).toEqual([{ id: "once" }]);
    await release();
    await localHolder.db`BEGIN IMMEDIATE`;
    let released = false;
    const localRelease = new Promise<void>((resolve, reject) => setTimeout(() => { localHolder.db`ROLLBACK`.then(() => { released = true; resolve(); }, reject); }, 50));
    expect((await timed("/ingest?id=local&budget=1000")).response.status).toBe(200);
    await localRelease; expect(released).toBe(true); expect(callbacks).toBe(2);
    console.log(`loopback control ${control.ms.toFixed(1)}ms, locked health ${health.ms.toFixed(1)}ms, read ${read.ms.toFixed(1)}ms; allowance ${budget.toFixed(1)}ms`);
  } finally {
    child?.kill("SIGKILL"); server?.stop(true);
    await localHolder.close(); await reader.close(); await writer.close(); await rm(dir, { recursive: true, force: true });
  }
}, 15000);
