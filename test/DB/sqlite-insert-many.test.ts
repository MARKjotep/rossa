import { afterEach, describe, expect, test } from "bun:test";
import { SQL, type SQL as SQLClient } from "bun";
import { DatabaseError, DbRepository, DbSchema, ForeignKeyError, UniqueConstraintError, sqliteDialect, t } from "@/db";

interface BatchRow {
  id: number;
  label: string;
  note: string | null;
  rank: number;
}

const schema = (table = 'main."batch rows"') => new DbSchema<BatchRow>(
  table,
  {
    id: t.serial().primary,
    label: t.text().notNull.unique,
    note: t.text(),
    rank: t.int().notNull.default(7),
  },
  sqliteDialect,
);

let databases: SQLClient[] = [];
function repository(table?: string) {
  const db = new SQL(":memory:", { max: 1 });
  databases.push(db);
  return new DbRepository(db, schema(table));
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.close()));
});

describe("DbRepository.insertMany", () => {
  test("inserts one batch with defaults, reordered keys, NULL, bound values, and quoted schema identifiers", async () => {
    const rows = repository();
    await rows.create();
    const hostile = "x'); DROP TABLE \"batch rows\"; --";
    expect(await rows.insertMany([
      { label: hostile, note: null },
      { note: "second", label: "second" },
    ])).toBe(2);
    const stored = await rows.findMany({ orderBy: { column: "id" } });
    expect(stored.map(({ label, note, rank }) => [label, note, rank])).toEqual([
      [hostile, null, 7],
      ["second", "second", 7],
    ]);
    expect(await rows.count()).toBe(2);
  });

  test("returns zero for empty input and rejects invalid batches before writes", async () => {
    const rows = repository();
    await rows.create();
    expect(await rows.insertMany([])).toBe(0);
    const invalid: unknown[] = [
      [, { label: "sparse" }],
      [null],
      [[]],
      [new Date()],
      [{ label: "one" }, { note: "mixed" }],
      [{ missing: "unknown" }],
      [{ label: undefined }],
      [Object.defineProperty({}, "label", { enumerable: true, get: () => "getter" })],
    ];
    for (const batch of invalid) {
      await expect(rows.insertMany(batch as Partial<BatchRow>[])).rejects.toBeInstanceOf(TypeError);
    }
    expect(await rows.count()).toBe(0);
  });

  test("accepts exactly 999 binds and rejects above the cap, including multiple columns", async () => {
    const rows = repository("bind_limit");
    await rows.create();
    expect(await rows.insertMany(Array.from({ length: 999 }, (_, i) => ({ label: `row-${i}` })))).toBe(999);
    await expect(rows.insertMany(Array.from({ length: 1000 }, (_, i) => ({ label: `over-${i}` })))).rejects.toBeInstanceOf(RangeError);
    await expect(rows.insertMany(Array.from({ length: 500 }, (_, i) => ({ label: `two-${i}`, note: null })))).rejects.toBeInstanceOf(RangeError);
    expect(await rows.count()).toBe(999);
  });

  test("rolls back late unique, foreign key, ignore-default and trigger-skip failures", async () => {
    const rows = repository("batch_failures");
    await rows.create();
    await rows.insert({ label: "existing" } as BatchRow);
    await expect(rows.insertMany([{ label: "new" }, { label: "existing" }])).rejects.toBeInstanceOf(UniqueConstraintError);
    expect(await rows.count()).toBe(1);

    const db = (rows as unknown as { db: SQLClient }).db;
    await db`PRAGMA foreign_keys = ON`;
    await db`CREATE TABLE parents (id INTEGER PRIMARY KEY)`;
    await db`CREATE TABLE children (name TEXT, parent_id INTEGER REFERENCES parents(id))`;
    const children = new DbRepository<{ name: string; parent_id: number }>(
      db,
      new DbSchema("children", { name: t.text(), parent_id: t.int() }, sqliteDialect),
    );
    await expect(children.insertMany([{ name: "ok", parent_id: 1 }, { name: "bad", parent_id: 999 }])).rejects.toBeInstanceOf(ForeignKeyError);
    expect(await children.count()).toBe(0);

    await db`CREATE TABLE ignores (value TEXT UNIQUE ON CONFLICT IGNORE)`;
    await db`INSERT INTO ignores VALUES ('taken')`;
    const ignores = new DbRepository<{ value: string }>(db, new DbSchema("ignores", { value: t.text() }, sqliteDialect));
    await expect(ignores.insertMany([{ value: "new" }, { value: "taken" }])).rejects.toBeInstanceOf(DatabaseError);
    expect(await ignores.count()).toBe(1);

    await db`CREATE TABLE trigger_rows (value TEXT)`;
    await db`CREATE TRIGGER skip_value BEFORE INSERT ON trigger_rows WHEN NEW.value = 'skip' BEGIN SELECT RAISE(IGNORE); END`;
    const triggerRows = new DbRepository<{ value: string }>(db, new DbSchema("trigger_rows", { value: t.text() }, sqliteDialect));
    await expect(triggerRows.insertMany([{ value: "prefix" }, { value: "skip" }])).rejects.toBeInstanceOf(DatabaseError);
    expect(await triggerRows.count()).toBe(0);
    await db`CREATE TRIGGER abort_value BEFORE INSERT ON trigger_rows WHEN NEW.value = 'abort' BEGIN SELECT RAISE(ABORT, 'trigger abort'); END`;
    await expect(triggerRows.insertMany([{ value: "prefix" }, { value: "abort" }])).rejects.toThrow("trigger abort");
    expect(await triggerRows.count()).toBe(0);
  });

  test("uses savepoints inside transactions and survives caught batch failures", async () => {
    const rows = repository("scoped_batches");
    await rows.create();
    await rows.transaction(async (tx) => {
      await tx.insertMany([{ label: "kept" }]);
      await expect(tx.insertMany([{ label: "first" }, { label: "first" }])).rejects.toBeInstanceOf(UniqueConstraintError);
      await tx.insertMany([{ label: "after" }]);
    });
    expect((await rows.findMany({ orderBy: { column: "id" } })).map(({ label }) => label)).toEqual(["kept", "after"]);

    await expect(rows.transaction(async (tx) => {
      await tx.insertMany([{ label: "outer rollback" }]);
      throw new Error("outer rollback");
    })).rejects.toThrow("outer rollback");
    expect(await rows.count()).toBe(2);

    await rows.transaction(async (outer, tx) => {
      await outer.insertMany([{ label: "outer kept" }]);
      const savepoint = await (tx as SQLClient & { savepoint<R>(callback: (sp: SQLClient) => Promise<R>): Promise<R> }).savepoint(async (sp) => {
        const nested = outer.withContext(sp);
        await nested.insertMany([{ label: "savepoint rolled back" }]);
        throw new Error("rollback batch scope");
      }).catch((error) => error);
      expect(savepoint).toBeInstanceOf(Error);
      expect(await outer.count()).toBe(3);
    });
    expect(await rows.count()).toBe(3);

    await rows.transaction(async (tx) => {
      await tx.insertMany([{ label: "outer rollback batch" }]);
      throw new Error("rollback batch outer");
    }).catch(() => undefined);
    expect(await rows.count()).toBe(3);
  });

  test("checks deferred foreign keys when the enclosing transaction commits", async () => {
    const db = new SQL(":memory:", { max: 1 });
    databases.push(db);
    await db`PRAGMA foreign_keys = ON`;
    await db`CREATE TABLE parents (id INTEGER PRIMARY KEY)`;
    await db`CREATE TABLE deferred_children (parent_id INTEGER REFERENCES parents(id) DEFERRABLE INITIALLY DEFERRED)`;
    const children = new DbRepository<{ parent_id: number }>(db, new DbSchema("deferred_children", { parent_id: t.int() }, sqliteDialect));
    await expect(children.transaction(async (tx) => {
      expect(await tx.insertMany([{ parent_id: 404 }])).toBe(1);
    })).rejects.toBeInstanceOf(ForeignKeyError);
    expect(await children.count()).toBe(0);
  });

  test("reads indexed keyset pages with exclusive cursors across key gaps", async () => {
    const db = new SQL(":memory:", { max: 1 });
    databases.push(db);
    interface PageRow { id: number; value: string }
    const pages = new DbRepository<PageRow>(db, new DbSchema<PageRow>(
      "keyset_pages",
      { id: t.int().primary, value: t.text().notNull },
      sqliteDialect,
      { indices: [{ name: "keyset_pages_id", columns: ["id"] }] },
    ));
    await pages.create();
    await pages.insertMany([{ id: 2, value: "two" }, { id: 5, value: "five" }, { id: 9, value: "nine" }]);
    const collected: number[] = [];
    let cursor = 0;
    for (;;) {
      const page = await pages.findMany({
        where: { id: { operator: ">", value: cursor } },
        orderBy: { column: "id", direction: "asc" },
        limit: 2,
      });
      if (page.length === 0) break;
      collected.push(...page.map(({ id }) => id));
      cursor = page[page.length - 1]!.id;
    }
    expect(collected).toEqual([2, 5, 9]);
  });

  test("rejects unsupported dialects before SQL, even for empty input", async () => {
    const unsupported = {
      ...sqliteDialect,
      name: "postgres" as const,
    };
    const db = new SQL(":memory:", { max: 1 });
    databases.push(db);
    const repo = new DbRepository(db, new DbSchema("unsupported", { value: t.text() }, unsupported));
    await expect(repo.insertMany([])).rejects.toBeInstanceOf(TypeError);
  });
});
