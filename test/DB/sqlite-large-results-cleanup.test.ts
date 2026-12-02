import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DbRepository,
  DbSchema,
  createSqliteDatabase,
  sqliteDialect,
  t,
} from "@/db";

interface ResultRow {
  id: number;
  value: string;
}

describe("SQLite bounded large reads and cleanup", () => {
  test("returns 1,200 ordered rows and supports immediate close/reopen use", async () => {
    const directory = mkdtempSync(join(tmpdir(), "rossa-sqlite-large-read-"));
    const filename = join(directory, "results.db");
    let connection: Awaited<ReturnType<typeof createSqliteDatabase>> | undefined;

    try {
      connection = await createSqliteDatabase(filename);
      const rows = new DbRepository(
        connection.db,
        new DbSchema<ResultRow>(
          "large_results",
          {
            id: t.serial().primary,
            value: t.text().notNull,
          },
          sqliteDialect,
        ),
      );
      await rows.create();
      await rows.transaction(async (tx) => {
        for (let index = 0; index < 1_200; index += 1) {
          await tx.insert({ value: `row-${index}` } as ResultRow);
        }
      });

      const result = await rows.findMany({
        orderBy: { column: "id", direction: "asc" },
      });
      expect(result).toHaveLength(1_200);
      expect(result[0]).toMatchObject({ id: 1, value: "row-0" });
      expect(result[599]).toMatchObject({ id: 600, value: "row-599" });
      expect(result[1_199]).toMatchObject({ id: 1_200, value: "row-1199" });
      expect(result.every((row, index) => row.id === index + 1)).toBe(true);

      await connection.close();
      connection = undefined;

      connection = await createSqliteDatabase(filename);
      const reopenedRows = new DbRepository(
        connection.db,
        new DbSchema<ResultRow>(
          "large_results",
          {
            id: t.serial().primary,
            value: t.text().notNull,
          },
          sqliteDialect,
        ),
      );
      expect(await reopenedRows.count()).toBe(1_200);
      expect(await reopenedRows.find({ id: 1_200 })).toMatchObject({
        id: 1_200,
        value: "row-1199",
      });
    } finally {
      await connection?.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
