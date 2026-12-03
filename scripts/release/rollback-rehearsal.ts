#!/usr/bin/env bun
/**
 * Exercise a package-to-package session rollback against exact npm tarballs.
 * The 0.1.7 session service is subclassed using its published storage hooks;
 * 0.2.0 uses its published atomic store interface with a small SQLite adapter.
 */
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SQL } from "bun";

type Json = Record<string, unknown>;
type Sql = InstanceType<typeof SQL>;

const [priorArg, candidateArg] = Bun.argv.slice(2);
if (!priorArg || !candidateArg || Bun.argv.length !== 4) {
  console.error("Usage: bun run scripts/release/rollback-rehearsal.ts <rossa-0.1.7.tgz> <rossa-0.2.0.tgz>");
  process.exit(2);
}

const priorPath = resolve(priorArg);
const candidatePath = resolve(candidateArg);
const evidencePath = join("/private/tmp", `rossa-t485-evidence-${Date.now()}-${process.pid}.json`);
const stagingRoot = mkdtempSync(join("/private/tmp", "rossa-t485-stage-"));
const evidence: Json = {
  schema: "rossa.rollback-rehearsal.v1",
  startedAt: new Date().toISOString(),
  artifacts: {},
  checks: [],
  result: "running",
  stagingCleanup: "pending",
};

function check(name: string, ok: boolean, details?: Json): void {
  const item = { name, passed: ok, ...(details ? { details } : {}) };
  (evidence.checks as unknown[]).push(item);
  if (!ok) throw new Error(`Rehearsal check failed: ${name}`);
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function run(command: string, args: string[]): Promise<void> {
  const proc = Bun.spawn([command, ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`${command} ${args.join(" ")} exited ${code}: ${stderr || stdout}`);
}

function sqlite(path: string): Sql {
  return new SQL(`sqlite://${path}`, { max: 1 });
}

async function integrity(db: Sql, phase: string): Promise<void> {
  const rows = await db<{ integrity_check: string }[]>`PRAGMA integrity_check`;
  const value = rows[0]?.integrity_check;
  check(`sqlite integrity ${phase}`, value === "ok", { result: value ?? null });
}

async function stagePackage(tarball: string, label: string, packageJson: Json): Promise<string> {
  const consumer = join(stagingRoot, label);
  const nodeModules = join(consumer, "node_modules");
  const packageDir = join(nodeModules, "rossa");
  mkdirSync(packageDir, { recursive: true });
  await run("tar", ["-xzf", tarball, "-C", packageDir, "--strip-components=1"]);

  // Resolve declared runtime dependencies from this already-installed checkout.
  // The archived package itself remains the exact extracted tarball.
  const sourceModules = resolve("node_modules");
  for (const dep of Object.keys((packageJson.dependencies ?? {}) as Json)) {
    const source = join(sourceModules, dep);
    const dest = join(nodeModules, dep);
    try {
      readFileSync(join(source, "package.json"));
    } catch {
      throw new Error(`Required package dependency is not installed locally: ${dep}`);
    }
    mkdirSync(join(dest, ".."), { recursive: true });
    symlinkSync(source, dest, "dir");
  }
  return join(packageDir, "dist", "index.js");
}

async function main(): Promise<void> {
  const priorHash = sha256(priorPath);
  const candidateHash = sha256(candidatePath);
  const priorPackage = JSON.parse((await runText("tar", ["-xOf", priorPath, "package/package.json"]))) as Json;
  const candidatePackage = JSON.parse((await runText("tar", ["-xOf", candidatePath, "package/package.json"]))) as Json;
  check("prior archive identity", priorPackage.version === "0.1.7", { version: priorPackage.version, sha256: priorHash });
  check("candidate archive identity", candidatePackage.version === "0.2.0", { version: candidatePackage.version, sha256: candidateHash });
  evidence.artifacts = {
    prior: { path: priorPath, name: priorPackage.name, version: priorPackage.version, sha256: priorHash },
    candidate: { path: candidatePath, name: candidatePackage.name, version: candidatePackage.version, sha256: candidateHash },
  };

  const priorModulePath = await stagePackage(priorPath, "prior-consumer", priorPackage);
  const candidateModulePath = await stagePackage(candidatePath, "candidate-consumer", candidatePackage);
  const prior = await import(priorModulePath);
  const candidate = await import(candidateModulePath);
  check("prior package API loaded", typeof prior.SessionAuthInterface === "function");
  check("candidate package API loaded", typeof candidate.SessionAuthInterface === "function");
  // The prior package is loaded from a runtime tarball path, so TypeScript
  // cannot resolve its historical constructor declaration in this workspace.
  const PriorSessionAuth = prior.SessionAuthInterface as new (...args: any[]) => any;

  const base = join(stagingRoot, "state");
  mkdirSync(base);
  const database = join(base, "live.sqlite");
  const backup = join(base, "online-backup.sqlite");
  const rollbackDbPath = join(base, "rollback-restored.sqlite");
  const db = sqlite(database);
  await db`CREATE TABLE app_data (id INTEGER PRIMARY KEY, value TEXT NOT NULL)`;
  await db`CREATE TABLE legacy_sessions (sid TEXT PRIMARY KEY, data TEXT NOT NULL, expiration TEXT NOT NULL)`;
  await db`INSERT INTO app_data (id, value) VALUES (1, 'preserved-through-rollback')`;

  class PriorAuth extends PriorSessionAuth {
    async fetchData(sid: string): Promise<unknown> {
      const [row] = await db<{ data: string; expiration: string }[]>`SELECT data, expiration FROM legacy_sessions WHERE sid = ${sid}`;
      return row ? { data: JSON.parse(row.data), expiration: new Date(row.expiration) } : undefined;
    }
    async saveSession(session: { sid: string; data: unknown }, _headers: Headers): Promise<void> {
      await db`INSERT INTO legacy_sessions (sid, data, expiration) VALUES (${session.sid}, ${JSON.stringify(session.data)}, ${new Date(Date.now() + 86400000).toISOString()})
        ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expiration = excluded.expiration`;
    }
    async deleteSession(session: { sid: string }): Promise<void> {
      await db`DELETE FROM legacy_sessions WHERE sid = ${session.sid}`;
    }
  }
  const priorAuth = new PriorAuth({ COOKIE_SECURE: false }, "t485 published prior archive test secret");
  const oldSession = priorAuth.new({});
  const oldSid = oldSession.sid;
  oldSession.accountId = 41;
  oldSession.role = "admin";
  await priorAuth.saveSession(oldSession, new Headers());
  const priorLoaded = await priorAuth.openSession(oldSid);
  check("0.1.7 package persists and loads legacy session", priorLoaded.accountId === 41 && priorLoaded.role === "admin");

  await db`CREATE TRIGGER fence_legacy_session_writes BEFORE INSERT ON legacy_sessions
    BEGIN SELECT RAISE(ABORT, 'legacy session writer fenced'); END`;
  let fenced = false;
  try {
    priorLoaded.role = "late-write";
    await priorAuth.saveSession(priorLoaded, new Headers());
  } catch (error) {
    fenced = String(error).includes("legacy session writer fenced");
  }
  check("legacy package writes fenced during upgrade", fenced);

  // VACUUM INTO creates a transactionally consistent SQLite backup while the
  // live connection is open. It deliberately contains the old credential.
  await db`VACUUM INTO ${backup}`;
  const backupProbe = sqlite(backup);
  const [backupLegacy] = await backupProbe<{ sid: string }[]>`SELECT sid FROM legacy_sessions WHERE sid = ${oldSid}`;
  check("online backup contains the exact old signed credential", backupLegacy?.sid === oldSid);
  await backupProbe.close();
  evidence.sqliteBackup = { method: "VACUUM INTO", sha256: sha256(backup), containsLegacyCredential: backupLegacy?.sid === oldSid };

  const store = {
    async load(sid: string) {
      const [row] = await db<{ data: string; version: string; expires_at_ms: number }[]>`SELECT data, version, expires_at_ms FROM sessions_v2 WHERE sid = ${sid} AND expires_at_ms > ${Date.now()}`;
      return row ? { data: JSON.parse(row.data), version: row.version, expiresAtMs: Number(row.expires_at_ms) } : undefined;
    },
    async commit(command: any): Promise<"applied" | "conflict"> {
      if (command.kind === "create") {
        const sid = command.next.sid;
        const [result] = await db<{ changes: number }[]>`INSERT INTO sessions_v2 (sid, data, version, expires_at_ms) VALUES (${sid}, ${JSON.stringify(command.next.data)}, ${randomUUID()}, ${Date.now() + command.next.ttlMs}) ON CONFLICT(sid) DO NOTHING RETURNING changes()`;
        return result ? "applied" : "conflict";
      }
      const current = await this.load(command.expected.sid);
      if (!current || current.version !== command.expected.version) return "conflict";
      if (command.kind === "revoke") {
        await db`DELETE FROM sessions_v2 WHERE sid = ${command.expected.sid} AND version = ${command.expected.version}`;
        return "applied";
      }
      if (command.kind === "update") {
        await db`UPDATE sessions_v2 SET data = ${JSON.stringify(command.data)}, version = ${randomUUID()}, expires_at_ms = ${Date.now() + command.ttlMs} WHERE sid = ${command.expected.sid} AND version = ${command.expected.version}`;
        return "applied";
      }
      return "conflict";
    },
  };
  await db`CREATE TABLE sessions_v2 (sid TEXT PRIMARY KEY, data TEXT NOT NULL, version TEXT NOT NULL, expires_at_ms INTEGER NOT NULL)`;
  const upgradedAuth = new candidate.SessionAuthInterface({ COOKIE_SECURE: false }, "t485 published candidate archive test secret", store);
  const upgradedStale = await upgradedAuth.openSession(oldSid);
  check("0.2.0 rejects old package credential after upgrade", upgradedStale.isFound === false && upgradedStale.accountId === undefined);

  const freshSid = upgradedAuth.generate();
  check("reauthentication issues a different credential", freshSid !== oldSid);
  check("0.2.0 package store accepts reauthenticated session", await store.commit({ kind: "create", next: { sid: freshSid, data: { accountId: 41, role: "user" }, ttlMs: 60000 } }) === "applied");
  const fresh = await upgradedAuth.openSession(freshSid);
  check("0.2.0 package API loads reauthenticated session", fresh.accountId === 41 && fresh.role === "user");
  const active = await store.load(freshSid);
  check("0.2.0 revokes reauthenticated credential", !!active && await store.commit({ kind: "revoke", expected: { sid: freshSid, version: active.version } }) === "applied");
  const revoked = await upgradedAuth.openSession(freshSid);
  check("revoked 0.2.0 credential is rejected", revoked.isFound === false && revoked.accountId === undefined);

  // Simulate rollback restore from the online backup, then scrub all session
  // rows before the older package is allowed to read the restored database.
  // This prevents stale credential resurrection from the pre-upgrade snapshot.
  await db.close();
  copyFileSync(backup, rollbackDbPath);
  const restored = sqlite(rollbackDbPath);
  await restored`DELETE FROM legacy_sessions`;
  await restored`DROP TRIGGER IF EXISTS fence_legacy_session_writes`;
  const restoredSessions = await restored<{ count: number }[]>`SELECT COUNT(*) AS count FROM legacy_sessions`;
  const appRows = await restored<{ id: number; value: string }[]>`SELECT id, value FROM app_data ORDER BY id`;
  check("rollback restore scrubs stale legacy credentials", Number(restoredSessions[0]?.count) === 0);
  check("application data survives SQLite restore", JSON.stringify(appRows.map((row) => ({ id: row.id, value: row.value }))) === JSON.stringify([{ id: 1, value: "preserved-through-rollback" }]), { rows: appRows });
  await integrity(restored, "after rollback restore and credential scrub");
  class RestoredPriorAuth extends PriorSessionAuth {
    async fetchData(sid: string): Promise<unknown> {
      const [row] = await restored<{ data: string; expiration: string }[]>`SELECT data, expiration FROM legacy_sessions WHERE sid = ${sid}`;
      return row ? { data: JSON.parse(row.data), expiration: new Date(row.expiration) } : undefined;
    }
    async saveSession(session: { sid: string; data: unknown }, _headers: Headers): Promise<void> {
      await restored`INSERT INTO legacy_sessions (sid, data, expiration) VALUES (${session.sid}, ${JSON.stringify(session.data)}, ${new Date(Date.now() + 86400000).toISOString()})`;
    }
    async deleteSession(session: { sid: string }): Promise<void> { await restored`DELETE FROM legacy_sessions WHERE sid = ${session.sid}`; }
  }
  const rollbackAuth = new RestoredPriorAuth({ COOKIE_SECURE: false }, "t485 published prior archive test secret");
  const rollbackStale = await rollbackAuth.openSession(oldSid);
  check("rolled-back 0.1.7 package rejects scrubbed prior credential", rollbackStale.isFound === false && rollbackStale.accountId === undefined);
  const rollbackLogin = rollbackAuth.new({});
  rollbackLogin.accountId = 41;
  await rollbackAuth.saveSession(rollbackLogin, new Headers());
  const rollbackAuthenticated = await rollbackAuth.openSession(rollbackLogin.sid);
  check("rolled-back package accepts reauthentication", rollbackAuthenticated.accountId === 41, { sidChanged: rollbackLogin.sid !== oldSid });
  const rollbackData = await restored<{ id: number; value: string }[]>`SELECT id, value FROM app_data ORDER BY id`;
  check("application data remains after rollback login", rollbackData.length === 1 && rollbackData[0]?.value === "preserved-through-rollback");
  await integrity(restored, "after rollback package execution");
  await restored.close();

  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
}

async function runText(command: string, args: string[]): Promise<string> {
  const proc = Bun.spawn([command, ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`${command} ${args.join(" ")} exited ${code}: ${stderr}`);
  return stdout;
}

try {
  await main();
} catch (error) {
  evidence.result = "FAIL";
  evidence.error = String(error);
  evidence.finishedAt = new Date().toISOString();
  process.exitCode = 1;
} finally {
  evidence.stagingCleanup = "removed";
  rmSync(stagingRoot, { recursive: true, force: true });
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({ result: evidence.result, evidence: evidencePath, artifacts: evidence.artifacts, checks: (evidence.checks as unknown[]).length }, null, 2));
}
