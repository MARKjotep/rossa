import { afterAll, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import { SessionAuthInterface } from "../../../src/auth/session/auth-interface";
import { Signator } from "../../../src/auth/session/signator";
import { SqliteSessionStore } from "../../../examples/login/sqlite-session-store";

type Data = { accountId?: number; role?: string };
const directory = mkdtempSync(join(tmpdir(), "rossa-t478-rollback-"));
const databasePath = join(directory, "rehearsal.sqlite");
const db = new SQL(`sqlite://${databasePath}`, { max: 1 });
const store = new SqliteSessionStore<Data>(db);
const auth = new SessionAuthInterface<Data>({}, "t478 rehearsal secret 32 bytes minimum", store);

afterAll(async () => {
  await db.close();
  rmSync(directory, { recursive: true, force: true });
});

describe("release migration and rollback rehearsal", () => {
  it("requires reauthentication across clean namespaces and preserves app data", async () => {
    await store.init();
    await db`CREATE TABLE app_data (id INTEGER PRIMARY KEY, value TEXT NOT NULL)`;
    await db`CREATE TABLE legacy_sessions_snapshot (sid TEXT PRIMARY KEY, data TEXT NOT NULL)`;
    await db`CREATE TABLE legacy_sessions_rollback (sid TEXT PRIMARY KEY, data TEXT NOT NULL)`;
    await db`INSERT INTO app_data (id, value) VALUES (1, 'kept')`;

    const legacySid = new Signator("salty").sign("legacy-account-session");
    await db`INSERT INTO legacy_sessions_snapshot (sid, data) VALUES (${legacySid}, '{"accountId":7,"role":"admin"}')`;
    await db`CREATE TRIGGER fence_legacy_session_writes
      BEFORE INSERT ON legacy_sessions_snapshot
      BEGIN SELECT RAISE(ABORT, 'legacy session writer fenced'); END`;
    await expect(db`INSERT INTO legacy_sessions_snapshot (sid, data) VALUES ('late-writer', '{}')`).rejects.toThrow("legacy session writer fenced");
    const preMigration = await auth.openSession(legacySid);
    expect(preMigration.accountId).toBeUndefined();
    expect(await store.load(legacySid)).toBeUndefined();

    const newSid = auth.generate();
    expect(await store.commit({ kind: "create", next: { sid: newSid, data: { accountId: 7, role: "admin" }, ttlMs: 60_000 } })).toBe("applied");
    const reauthenticated = await auth.openSession(newSid);
    expect(reauthenticated.accountId).toBe(7);
    expect(reauthenticated.role).toBe("admin");

    const active = await store.load(newSid);
    expect(active).toBeDefined();
    expect(await store.commit({ kind: "revoke", expected: { sid: newSid, version: active!.version } })).toBe("applied");
    const revoked = await auth.openSession(newSid);
    expect(revoked.accountId).toBeUndefined();
    expect(await store.load(newSid)).toBeUndefined();

    // Rollback deliberately targets an empty legacy namespace. Do not restore
    // the stale snapshot: it would resurrect credentials revoked in v2.
    const legacyRows = await db<{ count: number }[]>`SELECT COUNT(*) AS count FROM legacy_sessions_rollback`;
    const appRows = await db<{ id: number; value: string }[]>`SELECT id, value FROM app_data ORDER BY id`;
    const integrity = await db<{ integrity_check: string }[]>`PRAGMA integrity_check`;
    expect(Number(legacyRows[0]?.count)).toBe(0);
    expect(Array.from(appRows, ({ id, value }) => ({ id, value }))).toEqual([{ id: 1, value: "kept" }]);
    expect(integrity[0]?.integrity_check).toBe("ok");
    expect(await store.load(newSid)).toBeUndefined();
    const staleSnapshot = await db<{ count: number }[]>`SELECT COUNT(*) AS count FROM legacy_sessions_snapshot`;
    expect(Number(staleSnapshot[0]?.count)).toBe(1);
  });
});
