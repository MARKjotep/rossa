import { afterEach, describe, expect, test } from "bun:test";
import type { SQL as SQLClient } from "bun";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DatabaseError,
  DbRepository,
  DbSchema,
  createSqliteDatabase,
  sqliteDialect,
  t,
  UniqueConstraintError,
} from "@/db";

interface EntryRow {
  id: number;
  label: string;
}

type SqlWithSavepoint = SQLClient & {
  savepoint<T>(callback: (savepoint: SQLClient) => Promise<T>): Promise<T>;
};

function entryRepository(db: Awaited<ReturnType<typeof createSqliteDatabase>>["db"]) {
  return new DbRepository<EntryRow>(
    db,
    new DbSchema<EntryRow>(
      "entries",
      {
        id: t.serial().primary,
        label: t.text().notNull.unique,
      },
      sqliteDialect,
    ),
  );
}

let tempDirectories: string[] = [];

function temporaryDatabasePath(name: string): string {
  const directory = mkdtempSync(join(tmpdir(), "rossa-sqlite-qualification-"));
  tempDirectories.push(directory);
  return join(directory, name);
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("SQLite production qualification", () => {
  test("uses bound values, rejects unknown query identifiers, and enforces constraints", async () => {
    const connection = await createSqliteDatabase(temporaryDatabasePath("identifiers.db"), {
      journalMode: "WAL",
      synchronous: "FULL",
      busyTimeoutMs: 250,
    });
    try {
      const entries = entryRepository(connection.db);
      await entries.create();
      await connection.db`CREATE TABLE parents (id INTEGER PRIMARY KEY)`;
      await connection.db`CREATE TABLE children (id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL REFERENCES parents(id))`;

      const inserted = await entries.insert({
        label: "quoted ' value; DROP TABLE entries; --",
      } as EntryRow);
      expect(inserted?.label).toBe("quoted ' value; DROP TABLE entries; --");
      await expect(
        entries.findAll({ "label\"; DROP TABLE entries; --": "x" } as never),
      ).rejects.toThrow("Unknown column 'label\"; DROP TABLE entries; --'");
      await expect(
        entries.findMany({ where: { missing: "x" } as never }),
      ).rejects.toThrow("Unknown column 'missing'");
      await expect(
        entries.insert({ label: "quoted ' value; DROP TABLE entries; --" } as EntryRow),
      ).rejects.toBeInstanceOf(UniqueConstraintError);
      await expect(
        connection.db`INSERT INTO children (parent_id) VALUES (${909})`,
      ).rejects.toThrow(/FOREIGN KEY constraint failed/i);

      expect(await entries.count()).toBe(1);
      expect((await connection.db<{ journal_mode: string }[]>`PRAGMA journal_mode`)[0]?.journal_mode).toBe("wal");
      expect((await connection.db<{ synchronous: number }[]>`PRAGMA synchronous`)[0]?.synchronous).toBe(2);
      expect(connection.info.busyTimeoutMs).toBe(250);
      expect(connection.info.foreignKeys).toBe(true);
    } finally {
      await connection.close();
    }
  });

  test("rolls back callback errors and uses a savepoint for nested repository transactions", async () => {
    const connection = await createSqliteDatabase(temporaryDatabasePath("transactions.db"), {
      journalMode: "WAL",
      synchronous: "FULL",
      busyTimeoutMs: 250,
    });
    try {
      const entries = entryRepository(connection.db);
      await entries.create();

      await expect(entries.transaction(async (tx) => {
        await tx.insert({ label: "outer rollback" } as EntryRow);
        throw new Error("rollback outer");
      })).rejects.toThrow("rollback outer");
      expect(await entries.count()).toBe(0);

      await entries.transaction(async (outer, tx) => {
        await outer.insert({ label: "outer kept" } as EntryRow);
        await expect(
          outer.transaction(async () => undefined),
        ).rejects.toThrow("cannot call begin inside a transaction");
        await expect(
          (tx as SqlWithSavepoint).savepoint(async (savepoint) => {
            const nested = outer.withContext(savepoint);
            await nested.insert({ label: "inner rolled back" } as EntryRow);
            throw new Error("rollback savepoint");
          }),
        ).rejects.toThrow("rollback savepoint");
        expect(await outer.count()).toBe(1);
      });

      expect((await entries.findAll()).map((row) => row.label)).toEqual([
        "outer kept",
      ]);
    } finally {
      await connection.close();
    }
  });

  test("bounds a competing writer by busy_timeout and releases connections/data on close", async () => {
    const filename = temporaryDatabasePath("contention.db");
    const first = await createSqliteDatabase(filename, {
      journalMode: "WAL",
      synchronous: "FULL",
      busyTimeoutMs: 150,
    });
    const second = await createSqliteDatabase(filename, {
      journalMode: "WAL",
      synchronous: "FULL",
      busyTimeoutMs: 150,
    });
    try {
      const firstEntries = entryRepository(first.db);
      const secondEntries = entryRepository(second.db);
      await firstEntries.create();

      const startedAt = performance.now();
      await firstEntries.transaction(async (tx) => {
        await tx.insert({ label: "writer one" } as EntryRow);
        await expect(
          secondEntries.insert({ label: "writer two" } as EntryRow),
        ).rejects.toBeInstanceOf(DatabaseError);
      });
      const elapsedMs = performance.now() - startedAt;
      expect(elapsedMs).toBeGreaterThanOrEqual(100);
      expect(elapsedMs).toBeLessThan(1500);
      expect(await firstEntries.count()).toBe(1);
    } finally {
      await Promise.all([first.close(), second.close()]);
    }

    const reopened = await createSqliteDatabase(filename, {
      journalMode: "WAL",
      synchronous: "FULL",
      busyTimeoutMs: 150,
    });
    try {
      const [row] = await reopened.db<{ label: string }[]>`SELECT label FROM entries`;
      expect(row?.label).toBe("writer one");
      await reopened.close();
      expect(await Bun.file(filename).exists()).toBe(true);
    } finally {
      // close is idempotent for Bun SQL and keeps cleanup deterministic after assertions.
      await reopened.close();
    }
  });
});
