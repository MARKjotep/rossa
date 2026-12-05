import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DatabaseError,
  DbRepository,
  DbSchema,
  createSqliteDatabase,
  postgresDialect,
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
  test("validates transaction modes before entering unsupported callbacks", async () => {
    const connection = await createSqliteDatabase(temporaryDatabasePath());
    try {
      const entries = entryRepository(connection.db);
      let entered = false;
      await expect(
        entries.transaction(
          async () => {
            entered = true;
          },
          { sqliteMode: "exclusive" } as never,
        ),
      ).rejects.toThrow("Unsupported SQLite transaction mode");
      expect(entered).toBe(false);

      const otherDialect = new DbRepository<EntryRow>(
        {} as never,
        new DbSchema<EntryRow>(
          "entries",
          { id: t.serial().primary, label: t.text().notNull },
          postgresDialect,
        ),
      );
      await expect(
        otherDialect.transaction(
          async () => {
            entered = true;
          },
          { sqliteMode: "immediate" },
        ),
      ).rejects.toThrow("only by the SQLite dialect");
      expect(entered).toBe(false);
    } finally {
      await connection.close();
    }
  });

  test("tracks separate in-memory database connections independently", async () => {
    let first: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let second: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    try {
      first = await createSqliteDatabase(":memory:");
      second = await createSqliteDatabase(":memory:");
      const firstEntries = entryRepository(first.db);
      const secondEntries = entryRepository(second.db);
      await firstEntries.create();
      await secondEntries.create();

      let secondEntered = false;
      await firstEntries.transaction(async () => {
        await secondEntries.transaction(
          async () => {
            secondEntered = true;
          },
          { sqliteMode: "immediate" },
        );
      }, { sqliteMode: "immediate" });
      expect(secondEntered).toBe(true);
    } finally {
      await Promise.all([first?.close(), second?.close()]);
    }
  });

  test("serializes immediate count-then-seed callbacks for one WAL file", async () => {
    let first: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let second: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let releaseFirst!: () => void;
    const firstMayContinue = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let firstCounted!: () => void;
    const firstHasCounted = new Promise<void>((resolve) => { firstCounted = resolve; });
    let secondEntered = false;
    let firstCalls = 0;
    let secondCalls = 0;

    try {
      const filename = temporaryDatabasePath();
      first = await createSqliteDatabase(filename, { journalMode: "WAL", busyTimeoutMs: 150 });
      second = await createSqliteDatabase(filename, { journalMode: "WAL", busyTimeoutMs: 150 });
      const firstEntries = entryRepository(first.db);
      const secondEntries = entryRepository(second.db);
      await firstEntries.create();

      const firstRun = firstEntries.transaction(async (tx) => {
        firstCalls += 1;
        const existing = await tx.count();
        firstCounted();
        await firstMayContinue;
        if (existing === 0) {
          await tx.insert({ label: "sample-a" } as EntryRow);
          await tx.insert({ label: "sample-b" } as EntryRow);
        }
      }, { sqliteMode: "immediate" });

      await firstHasCounted;
      const secondRun = secondEntries.transaction(async (tx) => {
        secondCalls += 1;
        secondEntered = true;
        const existing = await tx.count();
        if (existing === 0) {
          await tx.insert({ label: "sample-a" } as EntryRow);
          await tx.insert({ label: "sample-b" } as EntryRow);
        }
      }, { sqliteMode: "immediate" });

      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(secondEntered).toBe(false);
      releaseFirst();
      await Promise.all([firstRun, secondRun]);

      expect(firstCalls).toBe(1);
      expect(secondCalls).toBe(1);
      expect((await firstEntries.findAll()).map((row) => row.label).sort()).toEqual([
        "sample-a", "sample-b",
      ]);
    } finally {
      releaseFirst?.();
      await Promise.all([first?.close(), second?.close()]);
    }
  }, 5000);

  test("releases the immediate queue after rollback and allows another file independently", async () => {
    let first: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let second: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let other: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let releaseFailure!: () => void;
    const failNow = new Promise<void>((resolve) => { releaseFailure = resolve; });
    let failureEntered!: () => void;
    const entered = new Promise<void>((resolve) => { failureEntered = resolve; });
    try {
      const sharedPath = temporaryDatabasePath();
      first = await createSqliteDatabase(sharedPath, { journalMode: "WAL" });
      second = await createSqliteDatabase(sharedPath, { journalMode: "WAL" });
      other = await createSqliteDatabase(temporaryDatabasePath(), { journalMode: "WAL" });
      const firstEntries = entryRepository(first.db);
      const secondEntries = entryRepository(second.db);
      const otherEntries = entryRepository(other.db);
      await firstEntries.create();
      await otherEntries.create();

      const failing = firstEntries.transaction(async (tx) => {
        await tx.count();
        failureEntered();
        await failNow;
        throw new Error("intentional rollback");
      }, { sqliteMode: "immediate" });
      await entered;
      const queued = secondEntries.transaction(async (tx) => {
        await tx.insert({ label: "after-rollback" } as EntryRow);
      }, { sqliteMode: "immediate" });
      // A different file acquires its own immediate lock while this file is owned.
      await otherEntries.transaction(async (tx) => {
        await tx.insert({ label: "independent" } as EntryRow);
      }, { sqliteMode: "immediate" });
      releaseFailure();
      await expect(failing).rejects.toThrow("intentional rollback");
      await queued;
      expect(await firstEntries.count()).toBe(1);
      expect(await otherEntries.count()).toBe(1);
    } finally {
      releaseFailure?.();
      await Promise.all([first?.close(), second?.close(), other?.close()]);
    }
  }, 5000);

  test("rejects same-file immediate reentrancy before nested callback entry", async () => {
    const connection = await createSqliteDatabase(temporaryDatabasePath());
    try {
      const entries = entryRepository(connection.db);
      await entries.create();
      let nestedEntered = false;
      await entries.transaction(async (tx) => {
        await expect(tx.transaction(async () => {
          nestedEntered = true;
        }, { sqliteMode: "immediate" })).rejects.toThrow("nested immediate transaction");
      }, { sqliteMode: "immediate" });
      expect(nestedEntered).toBe(false);
    } finally {
      await connection.close();
    }
  });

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
