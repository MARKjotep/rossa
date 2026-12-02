import { randomUUID } from "node:crypto";
import type { SQL } from "bun";
import type { SessionStore, SessionStoreMutation, SessionStoreRecord } from "../../src/auth/session/session-store";

/** Reference SQLite adapter. Keep the v2 namespace separate from legacy writers. */
export class SqliteSessionStore<TData extends Record<string, any>> implements SessionStore<TData> {
  constructor(private readonly db: SQL) {}

  async init(): Promise<void> {
    // Separate Bun SQL instances have separate SQLite connections. Wait for a
    // competing writer so the transaction can recheck its version and return
    // a logical conflict instead of leaking SQLITE_BUSY to the caller.
    await this.db`PRAGMA busy_timeout = 5000`;
    await this.db`CREATE TABLE IF NOT EXISTS sessions_v2 (
      sid TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      version TEXT NOT NULL,
      expires_at_ms INTEGER NOT NULL
    )`;
  }

  async load(sid: string): Promise<SessionStoreRecord<TData> | undefined> {
    const now = Date.now();
    const [row] = await this.db<{ data: string; version: string; expires_at_ms: number }[]>`
      SELECT data, version, expires_at_ms FROM sessions_v2 WHERE sid = ${sid} AND expires_at_ms > ${now}
    `;
    if (!row) return undefined;
    // TData is compile-time only. This reference adapter assumes application-
    // owned SQLite contents; validate here if loading from a less trusted store.
    return { data: JSON.parse(row.data) as Partial<TData>, version: row.version, expiresAtMs: Number(row.expires_at_ms) };
  }

  async commit(command: SessionStoreMutation<TData>): Promise<"applied" | "conflict"> {
    if (command.kind === "create" || command.kind === "rotate") {
      validateWrite(command.next);
    }
    if (command.kind === "update" && (!command.data || typeof command.data !== "object" || Array.isArray(command.data) || !Number.isFinite(command.ttlMs) || command.ttlMs <= 0)) {
      throw new Error("Invalid session store update.");
    }
    if ((command.kind === "update" || command.kind === "rotate" || command.kind === "revoke") &&
        (!command.expected.sid || !command.expected.version)) {
      throw new Error("Invalid session store reference.");
    }
    const deadline = Date.now() + 5_000;
    while (true) {
      let enteredTransaction = false;
      try {
        return await this.db.begin("immediate", async (tx) => {
          enteredTransaction = true;
          // Take the store clock after SQLite grants the writer transaction.
          const now = Date.now();
          if (command.kind === "create") {
            const next = command.next;
            const expiresAt = now + next.ttlMs;
            await tx`INSERT INTO sessions_v2 (sid, data, version, expires_at_ms)
          VALUES (${next.sid}, ${JSON.stringify(next.data)}, ${randomUUID()}, ${expiresAt})
          ON CONFLICT(sid) DO NOTHING`;
            const [result] = await tx<{ changes: number }[]>`SELECT changes() AS changes`;
            return Number(result?.changes) === 1 ? "applied" : "conflict";
          }

          const expected = command.expected;
          // BEGIN IMMEDIATE owns SQLite's writer slot before checking the expected
          // generation, without changing any row on a conflict.
          const [matched] = await tx<{ sid: string }[]>`SELECT sid FROM sessions_v2
        WHERE sid = ${expected.sid} AND version = ${expected.version} AND expires_at_ms > ${now}`;
          if (!matched) return "conflict";

          if (command.kind === "update") {
            const expiresAt = now + command.ttlMs;
            await tx`UPDATE sessions_v2 SET data = ${JSON.stringify(command.data)}, version = ${randomUUID()}, expires_at_ms = ${expiresAt}
          WHERE sid = ${expected.sid} AND version = ${expected.version} AND expires_at_ms > ${now}`;
          } else if (command.kind === "revoke") {
            await tx`DELETE FROM sessions_v2 WHERE sid = ${expected.sid} AND version = ${expected.version} AND expires_at_ms > ${now}`;
          } else {
            const [destination] = await tx<{ sid: string }[]>`SELECT sid FROM sessions_v2 WHERE sid = ${command.next.sid}`;
            if (destination) return "conflict";
            await tx`DELETE FROM sessions_v2 WHERE sid = ${expected.sid} AND version = ${expected.version} AND expires_at_ms > ${now}`;
            const next = command.next;
            await tx`INSERT INTO sessions_v2 (sid, data, version, expires_at_ms)
          VALUES (${next.sid}, ${JSON.stringify(next.data)}, ${randomUUID()}, ${now + next.ttlMs})`;
          }
          return "applied";
        });
      } catch (error) {
        // BEGIN IMMEDIATE can fail before the callback runs if another SQLite
        // connection currently owns the writer slot. Retrying only that
        // acquisition is safe: no transaction work or mutation has begun.
        // Never retry an error after entering the callback, since COMMIT may
        // have an ambiguous outcome.
        if (enteredTransaction || !isSqliteBusy(error)) throw error;
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw error;
        await new Promise((resolve) => setTimeout(resolve, Math.min(10, remaining)));
      }
    }
  }
}

function isSqliteBusy(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && (error as { code?: unknown }).code === "SQLITE_BUSY";
}

function validateWrite<TData extends Record<string, any>>(write: { sid: string; data: Partial<TData>; ttlMs: number }): void {
  if (!write.sid || !write.data || typeof write.data !== "object" || Array.isArray(write.data) ||
      !Number.isFinite(write.ttlMs) || write.ttlMs <= 0) {
    throw new Error("Invalid session store write.");
  }
}
