import { describe, expect, test } from "bun:test";
import { sql } from "bun";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSqliteDatabase } from "@/db";

describe("SQLite backup snapshot", () => {
  test("opens and integrity-checks a VACUUM INTO snapshot", async () => {
    const directory = mkdtempSync(join(tmpdir(), "rossa-sqlite-backup-"));
    const sourcePath = join(directory, "source.db");
    const snapshotPath = join(directory, "snapshot.db");
    let source: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;
    let snapshot: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;

    try {
      source = await createSqliteDatabase(sourcePath);
      await source.db`CREATE TABLE records (id INTEGER PRIMARY KEY, value TEXT NOT NULL)`;
      await source.db`INSERT INTO records (id, value) VALUES (${1}, ${"first"}), (${2}, ${"second"})`;

      expect(existsSync(snapshotPath)).toBe(false);
      await source.db`VACUUM INTO ${snapshotPath}`;
      await source.close();
      source = undefined;

      snapshot = await createSqliteDatabase(snapshotPath);
      const integrity = await snapshot.db<{ integrity_check: string }[]>`
        ${sql.unsafe("PRAGMA integrity_check")}
      `;
      expect(integrity.map((row) => row.integrity_check)).toEqual(["ok"]);

      const rows = await snapshot.db<{ id: number; value: string }[]>`
        SELECT id, value FROM records ORDER BY id
      `;
      expect(Array.from(rows)).toEqual([
        { id: 1, value: "first" },
        { id: 2, value: "second" },
      ]);
    } finally {
      await snapshot?.close();
      await source?.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
