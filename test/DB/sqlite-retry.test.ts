import { afterEach, describe, expect, test } from "bun:test";
import { SQL } from "bun";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSqliteDatabase } from "@/db";
import { withSqliteBusyRetry } from "../../examples/sqlite-retry/retry";

const directories: string[] = [];

function databasePath(): string {
  const directory = mkdtempSync(join(tmpdir(), "rossa-sqlite-retry-"));
  directories.push(directory);
  return join(directory, "retry.sqlite");
}

function busyError(): Error & { code: "SQLITE_BUSY" } {
  return Object.assign(new Error("database is locked"), { code: "SQLITE_BUSY" as const });
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("application-owned SQLite busy retry example", () => {
  test("Bun 1.4.5 exposes structured SQLITE_BUSY under real SQLite contention", async () => {
    const filename = databasePath();
    const blocker = new SQL({ filename: pathToFileURL(filename), max: 1 });
    const reader = new SQL({ filename: pathToFileURL(filename), max: 1 });
    try {
      await blocker`PRAGMA journal_mode = DELETE`;
      await reader`PRAGMA busy_timeout = 0`;
      await blocker`CREATE TABLE records (id INTEGER PRIMARY KEY)`;
      await blocker`BEGIN EXCLUSIVE`;

      const failure = await reader`SELECT id FROM records`.then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(failure).toBeInstanceOf(Error);
      expect(failure).toHaveProperty("code", "SQLITE_BUSY");
      expect(failure).toHaveProperty("errno", 5);
    } finally {
      await blocker`ROLLBACK`.catch(() => undefined);
      await blocker.close();
      await reader.close();
    }
  });

  test("recovers from transient busy errors using deterministic capped jitter", async () => {
    let calls = 0;
    let clock = 0;
    const delays: number[] = [];
    const value = await withSqliteBusyRetry(async () => {
      calls += 1;
      if (calls < 3) throw busyError();
      return "row";
    }, {
      maxAttempts: 4,
      timeBudgetMs: 100,
      baseDelayMs: 10,
      maxDelayMs: 15,
      now: () => clock,
      random: () => 1,
      wait: async (milliseconds) => {
        delays.push(milliseconds);
        clock += milliseconds;
      },
    });

    expect(value).toBe("row");
    expect(calls).toBe(3);
    expect(delays).toEqual([10, 15]);
  });

  test("returns the final busy driver error when the attempt cap is exhausted", async () => {
    const lastBusy = busyError();
    let calls = 0;
    await expect(withSqliteBusyRetry(async () => {
      calls += 1;
      throw calls === 2 ? lastBusy : busyError();
    }, {
      maxAttempts: 2,
      now: () => 0,
      wait: async () => undefined,
    })).rejects.toBe(lastBusy);
    expect(calls).toBe(2);
  });

  test("returns the last busy error when the monotonic scheduling budget expires", async () => {
    const lastBusy = busyError();
    let calls = 0;
    let clock = 0;
    await expect(withSqliteBusyRetry(async () => {
      calls += 1;
      throw lastBusy;
    }, {
      maxAttempts: 4,
      timeBudgetMs: 8,
      baseDelayMs: 10,
      now: () => clock,
      random: () => 1,
      wait: async (milliseconds) => {
        clock += milliseconds;
      },
    })).rejects.toBe(lastBusy);
    expect(calls).toBe(1);
  });

  test("does not schedule another attempt when an injected wait overshoots the deadline", async () => {
    const lastBusy = busyError();
    let calls = 0;
    let clock = 0;
    await expect(withSqliteBusyRetry(async () => {
      calls += 1;
      throw lastBusy;
    }, {
      maxAttempts: 4,
      timeBudgetMs: 8,
      baseDelayMs: 4,
      now: () => clock,
      random: () => 1,
      wait: async (milliseconds) => {
        clock += milliseconds + 5;
      },
    })).rejects.toBe(lastBusy);
    expect(calls).toBe(1);
  });

  test("honors cancellation between attempts", async () => {
    const controller = new AbortController();
    const cancellation = new Error("request cancelled");
    let calls = 0;
    await expect(withSqliteBusyRetry(async () => {
      calls += 1;
      throw busyError();
    }, {
      signal: controller.signal,
      random: () => 0,
      wait: async () => controller.abort(cancellation),
    })).rejects.toBe(cancellation);
    expect(calls).toBe(1);
  });

  test("propagates nonretryable failures unchanged", async () => {
    const failure = Object.assign(new Error("constraint failed"), { code: "SQLITE_CONSTRAINT" });
    let calls = 0;
    await expect(withSqliteBusyRetry(async () => {
      calls += 1;
      throw failure;
    }, { wait: async () => undefined })).rejects.toBe(failure);
    expect(calls).toBe(1);
  });

  test("preserves startup failures and permits a clean close/reopen afterward", async () => {
    const filename = databasePath();
    writeFileSync(filename, "not a sqlite database");
    const setupFailure = await createSqliteDatabase(filename).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(setupFailure).toBeInstanceOf(Error);
    rmSync(filename, { force: true });

    const reopened = await createSqliteDatabase(filename);
    try {
      expect(reopened.info.busyTimeoutMs).toBe(5000);
      await reopened.db`CREATE TABLE recovered (id INTEGER PRIMARY KEY)`;
    } finally {
      await reopened.close();
    }
  });
});
