import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DbRepository,
  DbRowDecodeError,
  DbSchema,
  createSqliteDatabase,
  mapDbRepository,
  postgresDialect,
  sqliteDialect,
  t,
  UniqueConstraintError,
} from "@/db";

interface RawItem {
  id: number;
  label: string;
  enabled: number;
}

type DomainItem = { id: number; label: string; enabled: boolean };

const schema = () =>
  new DbSchema<RawItem>(
    "mapped_items",
    {
      id: t.serial().primary,
      label: t.text().notNull.unique,
      enabled: t.boolean().notNull.default(false),
    },
    sqliteDialect,
  );

let directories: string[] = [];
function dbPath() {
  const directory = mkdtempSync(join(tmpdir(), "rossa-mapped-repository-"));
  directories.push(directory);
  return join(directory, "mapped.db");
}
afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

async function setup(busyTimeoutMs?: number) {
  const connection = await createSqliteDatabase(dbPath(), busyTimeoutMs === undefined ? {} : { busyTimeoutMs });
  const raw = new DbRepository(connection.db, schema());
  await raw.create();
  const decode = (row: Readonly<Record<string, unknown>>): DomainItem => {
    if (row.label === "bad") throw new Error(`secret ${JSON.stringify(row)}`);
    return {
      id: Number(row.id),
      label: String(row.label),
      enabled: row.enabled === 1,
    };
  };
  return { connection, raw, mapped: mapDbRepository(raw, decode) };
}

describe("SQLite mapped repository", () => {
  test("forwards asynchronous admission options and rolls back decoded writes", async () => {
    const { connection, raw, mapped } = await setup(0);
    const options = { sqliteMode: "immediate" as const, sqliteBusyRetry: { timeoutMs: 500 } };
    try {
      await mapped.transaction(async (tx) => {
        await tx.insert({ label: "committed", enabled: 1 } as RawItem);
      }, options);
      await expect(mapped.transaction(async (tx) => {
        await tx.insert({ label: "rolled back", enabled: 0 } as RawItem);
        try { await tx.insert({ label: "bad", enabled: 0 } as RawItem); } catch {}
      }, options)).rejects.toBeInstanceOf(DbRowDecodeError);
      expect(await raw.count()).toBe(1);
      expect(await raw.find({ label: "rolled back" })).toBeNull();
      const controller = new AbortController(); controller.abort();
      let entered = false;
      await expect(mapped.transaction(async () => { entered = true; }, {
        sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 500, signal: controller.signal },
      })).rejects.toHaveProperty("name", "AbortError");
      expect(entered).toBe(false);
    } finally { await connection.close(); }
  });
  test("maps every row-returning method once and preserves scalar/empty/null shapes", async () => {
    const { connection, raw, mapped } = await setup();
    try {
      const calls: string[] = [];
      const counted = mapDbRepository(raw, (row) => {
        calls.push(String(row.label));
        return { label: String(row.label), id: Number(row.id) };
      });
      await raw.insert({ label: "one", enabled: 1 } as RawItem);
      await raw.insert({ label: "two", enabled: 0 } as RawItem);

      expect((await counted.find({ label: "one" }))?.label).toBe("one");
      expect(await counted.find({ label: "missing" })).toBeNull();
      expect((await counted.findAll()).map((row) => row.label)).toEqual(["one", "two"]);
      expect((await counted.findMany({ orderBy: { column: "id" } })).length).toBe(2);
      expect((await counted.paginate(1, 1))[0]?.label).toBe("one");
      expect((await counted.update({ id: 1 }, { enabled: 1 }))[0]?.label).toBe("one");
      expect((await counted.upsert({ id: 2, label: "two", enabled: 1 }, "label"))?.label).toBe("two");
      expect((await counted.delete({ id: 2 }))[0]?.label).toBe("two");
      expect(await counted.findAll({ label: "missing" })).toEqual([]);
      expect(await counted.count()).toBe(1);
      expect(await counted.exists({ label: "one" })).toBe(true);
      expect(calls).toEqual(["one", "one", "two", "one", "two", "one", "one", "two", "two"]);

      const inserted = await mapped.insert({ label: "three", enabled: 1 } as RawItem);
      expect(inserted?.enabled).toBe(true);
      const updated = await mapped.update({ label: "three" }, { enabled: 0 });
      expect(updated[0]?.enabled).toBe(false);
      expect((await raw.find({ label: "three" }))?.enabled).toBe(0);
      const upserted = await mapped.upsert(
        { label: "three", enabled: 1 } as RawItem,
        "label",
      );
      expect(upserted?.enabled).toBe(true);
      expect((await raw.find({ label: "three" }))?.enabled).toBe(1);
      const deleted = await mapped.delete({ label: "three" });
      expect(deleted[0]?.enabled).toBe(true);
      expect(await raw.find({ label: "three" })).toBeNull();
      expect(await mapped.findAll({ label: "missing" })).toEqual([]);
      const originalInsert = raw.insert;
      const originalTransaction = raw.transaction;
      raw.insert = async () => undefined;
      raw.transaction = async (callback) => callback(raw, connection.db);
      expect(await mapped.insert({ label: "missing row" } as RawItem)).toBeUndefined();
      raw.insert = originalInsert;
      raw.transaction = originalTransaction;
      expect(calls).toHaveLength(9);
    } finally {
      await connection.close();
    }
  });

  test("sanitizes failures and reports the failing list index", async () => {
    const { connection, raw, mapped } = await setup();
    try {
      await raw.insert({ label: "good", enabled: 0 } as RawItem);
      await raw.insert({ label: "bad", enabled: 0 } as RawItem);
      await expect(mapped.findAll()).rejects.toMatchObject({
        name: "DbRowDecodeError",
        operation: "findAll",
        rowIndex: 1,
      });
      try {
        await mapped.find({ label: "bad" });
        throw new Error("expected decode failure");
      } catch (error) {
        expect(error).toBeInstanceOf(DbRowDecodeError);
        expect((error as Error).message).toBe("Failed to decode database row for find.");
        expect((error as Error).message).not.toContain("secret");
        expect((error as Error).cause).toBeUndefined();
      }
    } finally {
      await connection.close();
    }
  });

  test("preserves mapped database constraint errors", async () => {
    const { connection, raw, mapped } = await setup();
    try {
      await mapped.insert({ label: "unique", enabled: 0 } as RawItem);
      await expect(
        mapped.insert({ label: "unique", enabled: 1 } as RawItem),
      ).rejects.toBeInstanceOf(UniqueConstraintError);
      expect(await raw.count()).toBe(1);
    } finally {
      await connection.close();
    }
  });

  test("rolls back a direct mapped write when row decoding fails for each write method", async () => {
    const first = await setup();
    try {
      await expect(first.mapped.insert({ label: "bad", enabled: 0 } as RawItem))
        .rejects.toBeInstanceOf(DbRowDecodeError);
      expect(await first.raw.findAll()).toEqual([]);
      await expect(first.mapped.upsert({ label: "bad", enabled: 0 } as RawItem, "label"))
        .rejects.toBeInstanceOf(DbRowDecodeError);
      expect(await first.raw.findAll()).toEqual([]);
    } finally {
      await first.connection.close();
    }

    const second = await setup();
    try {
      await second.mapped.insert({ label: "baseline", enabled: 0 } as RawItem);
      await expect(second.mapped.update({ label: "baseline" }, { label: "bad" }))
        .rejects.toBeInstanceOf(DbRowDecodeError);
      expect((await second.raw.find({ label: "baseline" }))?.label).toBe("baseline");
      await second.raw.insert({ label: "bad", enabled: 0 } as RawItem);
      await expect(second.mapped.delete({ label: "bad" })).rejects.toBeInstanceOf(DbRowDecodeError);
      expect(await second.raw.find({ label: "bad" })).not.toBeNull();
    } finally {
      await second.connection.close();
    }
  });

  test("shares transaction writes, poisons caught write failures, and permits recovered read failures", async () => {
    const { connection, raw, mapped } = await setup();
    try {
      await mapped.transaction(async (tx) => {
        await tx.insert({ label: "visible", enabled: 0 } as RawItem);
        expect((await tx.find({ label: "visible" }))?.label).toBe("visible");
      });
      expect(await raw.count()).toBe(1);

      await expect(mapped.transaction(async (tx) => {
        await tx.insert({ label: "rolled back", enabled: 0 } as RawItem);
        try {
          await tx.insert({ label: "bad", enabled: 0 } as RawItem);
        } catch (error) {
          expect(error).toBeInstanceOf(DbRowDecodeError);
        }
      })).rejects.toBeInstanceOf(DbRowDecodeError);
      expect(await raw.find({ label: "rolled back" })).toBeNull();

      await expect(mapped.transaction(async (tx) => {
        await tx.insert({ label: "bad", enabled: 0 } as RawItem);
      }, { sqliteMode: "immediate" })).rejects.toBeInstanceOf(DbRowDecodeError);
      expect(await raw.find({ label: "bad" })).toBeNull();

      await expect(mapped.transaction(async (tx) => {
        try {
          await tx.insert({ label: "bad", enabled: 0 } as RawItem);
        } catch {
          // The transaction must retain this first write decode failure.
        }
        try {
          await tx.upsert({ label: "bad", enabled: 1 } as RawItem, "label");
        } catch {
          // A later write failure must not replace the first failure.
        }
      })).rejects.toMatchObject({ operation: "insert" });
      expect(await raw.count()).toBe(1);

      await raw.insert({ label: "bad", enabled: 0 } as RawItem);
      await mapped.transaction(async (tx) => {
        try {
          await tx.find({ label: "bad" });
        } catch (error) {
          expect(error).toBeInstanceOf(DbRowDecodeError);
        }
        await tx.insert({ label: "after read error", enabled: 0 } as RawItem);
      });
      expect(await raw.find({ label: "after read error" })).not.toBeNull();
      await expect(mapped.transaction(async (tx) => tx.find({ label: "bad" })))
        .rejects.toBeInstanceOf(DbRowDecodeError);

      let expiredLookup: (() => Promise<DomainItem | null>) | undefined;
      await mapped.transaction(async (tx) => {
        expiredLookup = () => tx.find({ label: "after read error" });
      });
      await expect(expiredLookup?.()).rejects.toThrow(
        "Mapped transaction repository is no longer active.",
      );
    } finally {
      await connection.close();
    }
  });

  test("rejects async decoders at runtime and non-SQLite repositories before SQL", async () => {
    const { connection, raw } = await setup();
    try {
      const inferred: Promise<DomainItem | null> = mapDbRepository(raw, (row) => ({
        id: Number(row.id),
        label: String(row.label),
        enabled: Boolean(row.enabled),
      })).find({ enabled: 1 });
      const rawFilter: Promise<RawItem | null> = raw.find({ enabled: 1 });
      void [inferred, rawFilter];
      // @ts-expect-error Mapped decoders must return synchronously.
      mapDbRepository(raw, async (row) => ({ label: String(row.label) }));

      const asyncMapped = mapDbRepository(raw, (async () => ({})) as never);
      await raw.insert({ label: "async", enabled: 0 } as RawItem);
      await expect(asyncMapped.findAll()).rejects.toMatchObject({ name: "DbRowDecodeError" });

      const nonSqlite = new DbRepository(connection.db, schema().withDialect(postgresDialect));
      expect(() => mapDbRepository(nonSqlite, (row) => row)).toThrow(/SQLite only/);
    } finally {
      await connection.close();
    }
  });
});
