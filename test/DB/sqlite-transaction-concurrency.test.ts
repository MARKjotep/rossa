import { afterEach, describe, expect, test } from "bun:test";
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
} from "@/db";

interface EntryRow {
  id: number;
  label: string;
}

function entryRepository(
  db: Awaited<ReturnType<typeof createSqliteDatabase>>["db"],
): DbRepository<EntryRow> {
  return new DbRepository(
    db,
    new DbSchema<EntryRow>(
      "entries",
      {
        id: t.serial().primary,
        label: t.text().notNull,
      },
      sqliteDialect,
    ),
  );
}

let temporaryDirectories: string[] = [];

function temporaryDatabasePath(): string {
  const directory = mkdtempSync(join(tmpdir(), "rossa-sqlite-concurrency-"));
  temporaryDirectories.push(directory);
  return join(directory, "transactions.db");
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("SQLite transactions across independent connections", () => {
  test("commits one complete writer while a competing transaction rolls back", async () => {
    let first: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let second: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;

    let markFirstWriteStarted!: () => void;
    const firstWriteStarted = new Promise<void>((resolve) => {
      markFirstWriteStarted = resolve;
    });
    let markSecondCallbackStarted!: () => void;
    const secondCallbackStarted = new Promise<void>((resolve) => {
      markSecondCallbackStarted = resolve;
    });
    let markSecondWriteAttempted!: () => void;
    const secondWriteAttempted = new Promise<void>((resolve) => {
      markSecondWriteAttempted = resolve;
    });
    let releaseFirstTransaction!: () => void;
    const firstTransactionReleased = new Promise<void>((resolve) => {
      releaseFirstTransaction = resolve;
    });

    try {
      const filename = temporaryDatabasePath();
      first = await createSqliteDatabase(filename, {
        journalMode: "WAL",
        synchronous: "FULL",
        busyTimeoutMs: 150,
      });
      second = await createSqliteDatabase(filename, {
        journalMode: "WAL",
        synchronous: "FULL",
        busyTimeoutMs: 150,
      });

      const firstEntries = entryRepository(first.db);
      const secondEntries = entryRepository(second.db);
      await firstEntries.create();

      const firstTransaction = firstEntries.transaction(async (tx) => {
        await tx.insert({ label: "first-start" } as EntryRow);
        markFirstWriteStarted();

        // Keep the first SQLite write transaction open until the other
        // connection has reached its competing write.
        await firstTransactionReleased;
        await tx.insert({ label: "first-finish" } as EntryRow);
      });

      await firstWriteStarted;
      const secondTransaction = secondEntries.transaction(async (tx) => {
        markSecondCallbackStarted();
        markSecondWriteAttempted();
        await tx.insert({ label: "second-partial" } as EntryRow);
        await tx.insert({ label: "second-finish" } as EntryRow);
      });

      await secondCallbackStarted;
      await secondWriteAttempted;
      // Keep the first writer open until the second connection has exhausted
      // its configured busy timeout and its transaction has rolled back.
      await expect(secondTransaction).rejects.toBeInstanceOf(DatabaseError);
      releaseFirstTransaction();
      await firstTransaction;

      expect((await firstEntries.findAll()).map((row) => row.label)).toEqual([
        "first-start",
        "first-finish",
      ]);
      expect(await secondEntries.count()).toBe(2);
    } finally {
      await Promise.all([first?.close(), second?.close()]);
    }
  }, 5000);
});
