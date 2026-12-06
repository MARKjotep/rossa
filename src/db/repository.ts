import { sql, type SQL } from "bun";
import type { DbDialectAdapter } from "./dialects/dialect";
import {
  DatabaseError,
  ForeignKeyError,
  UniqueConstraintError,
} from "./errors";
import { DbInspector } from "./inspector";
import { DbSchema } from "./schema";
import {
  registerSqliteTransactionContext,
  checkSqliteAdmission,
  waitForSqliteAdmission,
  withSqliteImmediateLock,
} from "./dialects/sqlite-transaction";

export type Where<T> = {
  [K in keyof T]?: T[K] | { operator: string; value: unknown };
};

/** Options accepted by {@link DbRepository.findMany}. */
export interface FindManyOptions<T> {
  /** Row filter; keyword operators are the same ones `findAll` accepts. */
  where?: Where<T>;
  /** Ordering column and direction (`asc` by default). */
  orderBy?: { column: keyof T & string; direction?: "asc" | "desc" };
  /** Maximum number of rows to return; must be a positive safe integer. */
  limit?: number;
}

/** Transaction options supported by the SQLite repository. */
export interface DbTransactionOptions {
  /** Acquire SQLite's write reservation before running the callback. */
  sqliteMode?: "deferred" | "immediate";
  /** Opt in to asynchronous SQLite write admission; requires busy_timeout = 0. */
  sqliteBusyRetry?: { timeoutMs: number; signal?: AbortSignal };
}

const ORDER_DIRECTIONS: Record<string, "ASC" | "DESC"> = {
  asc: "ASC",
  desc: "DESC",
};

/** Allowlist the sort direction so only fixed SQL keywords reach the query. */
function normalizeDirection(direction: unknown): "ASC" | "DESC" {
  const requested =
    direction === undefined ? "asc" : String(direction).toLowerCase();
  const normalized = ORDER_DIRECTIONS[requested];
  if (!normalized) {
    throw new TypeError(
      `Unsupported order direction: ${String(direction)}. Use "asc" or "desc".`,
    );
  }
  return normalized;
}

const ALLOWED_OPERATORS = new Set([
  "=",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
  "LIKE",
  "ILIKE",
  "IS",
  "IS NOT",
  "IN",
  "NOT IN",
]);

/** Shared CRUD repository. Dialect-specific statements are delegated to its adapter. */
export class DbRepository<T extends Record<string, any>> {
  constructor(
    private readonly db: SQL,
    public readonly schema: DbSchema<T>,
  ) {}

  private get dialect(): DbDialectAdapter {
    return this.schema.dialect;
  }

  get inspect(): DbInspector<T> {
    return new DbInspector(this.db, this.schema);
  }

  withContext(context: SQL): DbRepository<T> {
    return new DbRepository(context, this.schema);
  }

  create(): Promise<void> {
    return this.dialect.createTable(this.db, this.schema);
  }

  testConnection(): Promise<string> {
    return this.dialect.version(this.db);
  }

  async syncColumns(allowDrop = false): Promise<void> {
    const actualColumns = await this.dialect.getColumns(this.db, this.schema);
    const actualByName = new Map(
      actualColumns.map((name) => [
        this.dialect.normalizeColumnName(name),
        name,
      ]),
    );
    const desired = this.schema.columnDefinitions();
    const desiredNames = Object.keys(desired);
    const desiredNormalized = new Set(
      desiredNames.map((name) => this.dialect.normalizeColumnName(name)),
    );

    for (const name of desiredNames) {
      if (!actualByName.has(this.dialect.normalizeColumnName(name))) {
        await this.dialect.addColumn(
          this.db,
          this.schema,
          name,
          desired[name]!,
        );
      }
    }

    if (allowDrop) {
      for (const [normalizedName, name] of actualByName) {
        if (!desiredNormalized.has(normalizedName)) {
          await this.dialect.dropColumn(this.db, this.schema, name);
        }
      }
    }
  }

  private identifier(name: string) {
    return sql.unsafe(this.dialect.quoteIdentifier(name));
  }

  private get table() {
    return sql.unsafe(this.dialect.quoteTable(this.schema.table));
  }

  private joinSql(fragments: any[], separator: any) {
    if (fragments.length === 0) return sql``;
    return fragments
      .slice(1)
      .reduce(
        (joined, fragment) => sql`${joined}${separator}${fragment}`,
        fragments[0],
      );
  }

  private buildWhere(where: Where<T> = {}) {
    const knownColumns = new Set(this.schema.entries().map(([name]) => name));
    const fragments = Object.entries(where).map(([key, condition]) => {
      if (!knownColumns.has(key)) {
        throw new TypeError(
          `Unknown column '${key}' on table '${this.schema.table}'.`,
        );
      }

      if (
        condition !== null &&
        typeof condition === "object" &&
        "operator" in condition &&
        "value" in condition
      ) {
        const requestedOperator = String(condition.operator).toUpperCase();
        if (!ALLOWED_OPERATORS.has(requestedOperator)) {
          throw new TypeError(`Unsupported SQL operator: ${requestedOperator}`);
        }
        const operator = this.dialect.normalizeOperator(requestedOperator);
        const value = condition.value;

        if (operator === "IN" || operator === "NOT IN") {
          if (!Array.isArray(value)) {
            throw new TypeError(`${operator} requires an array value.`);
          }
          if (value.length === 0)
            return operator === "IN" ? sql`1=0` : sql`1=1`;
          const values = this.joinSql(
            value.map((item) => sql`${item}`),
            sql`, `,
          );
          return sql`${this.identifier(key)} ${sql.unsafe(operator)} (${values})`;
        }

        if (value === null && (operator === "=" || operator === "IS")) {
          return sql`${this.identifier(key)} IS NULL`;
        }
        if (value === null && (operator === "!=" || operator === "IS NOT")) {
          return sql`${this.identifier(key)} IS NOT NULL`;
        }
        return sql`${this.identifier(key)} ${sql.unsafe(operator)} ${value}`;
      }

      return condition === null
        ? sql`${this.identifier(key)} IS NULL`
        : sql`${this.identifier(key)} = ${condition}`;
    });

    return fragments.length ? this.joinSql(fragments, sql` AND `) : sql`1=1`;
  }

  /**
   * Insert one bounded batch into SQLite and return its direct insert count.
   * The operation is atomic: a failed or incomplete statement rolls back.
   */
  async insertMany(rows: readonly Partial<T>[]): Promise<number> {
    if (this.dialect.name !== "sqlite") {
      throw new TypeError("insertMany is supported only by the SQLite dialect.");
    }
    if (!Array.isArray(rows)) {
      throw new TypeError("insertMany expects an array of plain records.");
    }
    if (rows.length === 0) return 0;

    const knownColumns = new Set(this.schema.entries().map(([name]) => name));
    let columns: string[] | undefined;
    const values: unknown[][] = [];

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      if (!Object.prototype.hasOwnProperty.call(rows, rowIndex)) {
        throw new TypeError("insertMany does not accept sparse arrays.");
      }
      const row: unknown = rows[rowIndex];
      if (
        row === null ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        (Object.getPrototypeOf(row) !== Object.prototype &&
          Object.getPrototypeOf(row) !== null)
      ) {
        throw new TypeError(`insertMany row ${rowIndex} must be a plain record.`);
      }
      const keys = Object.keys(row);
      if (keys.length === 0) {
        throw new TypeError("insertMany rows must provide at least one column.");
      }
      if (!columns) {
        columns = [...keys].sort();
      } else if (keys.length !== columns.length || keys.some((key) => !columns!.includes(key))) {
        throw new TypeError("insertMany rows must provide the same column set.");
      }

      for (const key of keys) {
        if (!knownColumns.has(key)) {
          throw new TypeError(`Unknown column '${key}' on table '${this.schema.table}'.`);
        }
        const descriptor = Object.getOwnPropertyDescriptor(row, key);
        if (!descriptor || !("value" in descriptor)) {
          throw new TypeError(`insertMany column '${key}' must be a data property.`);
        }
        if (descriptor.value === undefined) {
          throw new TypeError(`insertMany column '${key}' cannot be undefined.`);
        }
      }
      values.push(columns.map((key) => (row as Record<string, unknown>)[key]));
    }

    if (rows.length * columns!.length > 999) {
      throw new RangeError("insertMany is limited to 999 bound values per call.");
    }

    const columnList = this.joinSql(
      columns!.map((name) => this.identifier(name)),
      sql`, `,
    );
    const valueRows = values.map((row) =>
      sql`(${this.joinSql(row.map((value) => sql`${value}`), sql`, `)})`,
    );
    const statement = async (client: SQL): Promise<number> => {
      const returned = await client<{ inserted: number }[]>`
        INSERT OR ABORT INTO ${this.table} (${columnList})
        VALUES ${this.joinSql(valueRows, sql`, `)}
        RETURNING 1 AS inserted
      `;
      if (returned.length !== rows.length) {
        throw new DatabaseError(
          `SQLite inserted ${returned.length} of ${rows.length} requested records.`,
        );
      }
      return returned.length;
    };

    const transactionClient = this.db as SQL & {
      savepoint?: <R>(callback: (savepoint: SQL) => Promise<R>) => Promise<R>;
    };
    try {
      if (typeof transactionClient.savepoint === "function") {
        return await transactionClient.savepoint((savepoint) => statement(savepoint));
      }
      return await this.db.begin((transaction) => statement(transaction));
    } catch (error) {
      this.handleDbError(error);
    }
  }

  async insert(data: T): Promise<T | undefined> {
    try {
      if (this.dialect.name === "mysql" || this.dialect.name === "mariadb") {
        const result = Object.keys(data).length === 0
          ? await this.db<T[]>`INSERT INTO ${this.table} () VALUES ()`
          : await this.db<T[]>`INSERT INTO ${this.table} ${sql(data)}`;
        const [primaryKey] = this.schema.entries().find(([, column]) => column.primaryKey) ?? [];
        if (!primaryKey) return undefined;
        const suppliedKey = (data as Record<string, any>)[primaryKey];
        const key = suppliedKey ?? result.lastInsertRowid;
        if (key == null || (suppliedKey === undefined && key === 0)) return undefined;
        const [row] = await this.db<T[]>`SELECT * FROM ${this.table} WHERE ${this.identifier(primaryKey)} = ${key} LIMIT 1`;
        return row;
      }
      const [row] =
        Object.keys(data).length === 0
          ? await this.db<
              T[]
            >`INSERT INTO ${this.table} DEFAULT VALUES RETURNING *`
          : await this.db<
              T[]
            >`INSERT INTO ${this.table} ${sql(data)} RETURNING *`;
      return row;
    } catch (error) {
      this.handleDbError(error);
    }
  }

  async upsert(data: T, conflictColumn: keyof T): Promise<T | undefined> {
    try {
      return await this.dialect.upsert(
        this.db,
        this.schema,
        data,
        conflictColumn,
      );
    } catch (error) {
      this.handleDbError(error);
    }
  }

  async find(where: Where<T>): Promise<T | null> {
    const [row] = await this.db<T[]>`
      SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} LIMIT 1
    `;
    return row ?? null;
  }

  async findAll(where?: Where<T>): Promise<T[]> {
    return where && Object.keys(where).length
      ? await this.db<
          T[]
        >`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)}`
      : await this.db<T[]>`SELECT * FROM ${this.table}`;
  }

  /**
   * Read rows with optional filtering, ordering, and a row limit.
   *
   * Column names are validated against the schema, and the sort direction must
   * be `"asc"` or `"desc"`, so neither can inject SQL. This is the dialect-
   * neutral way to ask for a "latest N rows" slice, e.g.
   * `findMany({ where: { topic }, orderBy: { column: "id", direction: "desc" }, limit: 50 })`.
   *
   * @param options.where   Optional equality/operator filter.
   * @param options.orderBy Column and direction to sort by.
   * @param options.limit   Positive integer cap on returned rows.
   */
  async findMany(options: FindManyOptions<T> = {}): Promise<T[]> {
    const { where, orderBy, limit } = options;
    const knownColumns = new Set(
      this.schema.entries().map(([name]) => name),
    );

    for (const column of Object.keys(where ?? {})) {
      if (!knownColumns.has(column)) {
        throw new TypeError(
          `Unknown column '${column}' on table '${this.schema.table}'.`,
        );
      }
    }

    let ordering = sql``;
    if (orderBy) {
      if (!knownColumns.has(orderBy.column)) {
        throw new TypeError(
          `Unknown column '${String(orderBy.column)}' on table '${this.schema.table}'.`,
        );
      }
      ordering = sql` ORDER BY ${this.identifier(orderBy.column)} ${sql.unsafe(
        normalizeDirection(orderBy.direction),
      )}`;
    }

    if (
      limit !== undefined &&
      (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1)
    ) {
      throw new RangeError("Limit must be a positive safe integer.");
    }

    const filtering =
      where && Object.keys(where).length
        ? sql` WHERE ${this.buildWhere(where)}`
        : sql``;
    const limiting = limit === undefined ? sql`` : sql` LIMIT ${limit}`;

    return await this.db<T[]>`
      SELECT * FROM ${this.table}${filtering}${ordering}${limiting}
    `;
  }

  async count(where?: Where<T>): Promise<number> {
    const [row] =
      where && Object.keys(where).length
        ? await this.db<
            { total: number }[]
          >`SELECT COUNT(*) AS total FROM ${this.table} WHERE ${this.buildWhere(where)}`
        : await this.db<
            { total: number }[]
          >`SELECT COUNT(*) AS total FROM ${this.table}`;
    return Number(row?.total ?? 0);
  }

  async exists(where: Where<T>): Promise<boolean> {
    const [row] = await this.db`
      SELECT 1 FROM ${this.table} WHERE ${this.buildWhere(where)} LIMIT 1
    `;
    return row !== undefined;
  }

  async paginate(page: number, limit: number, where?: Where<T>): Promise<T[]> {
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new RangeError("Page must be a positive safe integer.");
    }
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new RangeError("Limit must be a positive safe integer.");
    }
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset)) {
      throw new RangeError("Pagination offset exceeds the safe integer range.");
    }
    return where && Object.keys(where).length
      ? await this.db<
          T[]
        >`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} LIMIT ${limit} OFFSET ${offset}`
      : await this.db<
          T[]
        >`SELECT * FROM ${this.table} LIMIT ${limit} OFFSET ${offset}`;
  }

  async update(where: Where<T>, data: Partial<T>): Promise<T[]> {
    try {
      if (Object.keys(where ?? {}).length === 0) {
        throw new DatabaseError(
          "Refusing to update rows without a WHERE condition.",
        );
      }
      if (Object.keys(data).length === 0) {
        throw new DatabaseError("Refusing to run an UPDATE with no values.");
      }
      if (this.dialect.name === "mysql" || this.dialect.name === "mariadb") {
        return await this.db.begin(async (tx) => {
          const rows = await tx<T[]>`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} FOR UPDATE`;
          await tx`UPDATE ${this.table} SET ${sql(data as Record<string, any>)} WHERE ${this.buildWhere(where)}`;
          return rows.map((row) => ({ ...row, ...data }));
        });
      }
      return await this.db<T[]>`
        UPDATE ${this.table} SET ${sql(data as Record<string, any>)}
        WHERE ${this.buildWhere(where)} RETURNING *
      `;
    } catch (error) {
      this.handleDbError(error);
    }
  }

  async delete(where: Where<T>): Promise<T[]> {
    try {
      if (Object.keys(where ?? {}).length === 0) {
        throw new DatabaseError(
          "Refusing to delete rows without a WHERE condition.",
        );
      }
      if (this.dialect.name === "mysql" || this.dialect.name === "mariadb") {
        return await this.db.begin(async (tx) => {
          const rows = await tx<T[]>`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} FOR UPDATE`;
          await tx`DELETE FROM ${this.table} WHERE ${this.buildWhere(where)}`;
          return rows;
        });
      }
      return await this.db<T[]>`
        DELETE FROM ${this.table} WHERE ${this.buildWhere(where)} RETURNING *
      `;
    } catch (error) {
      this.handleDbError(error);
    }
  }

  async transaction<R>(
    callback: (repository: DbRepository<T>, tx: SQL) => Promise<R>,
    options?: DbTransactionOptions,
  ): Promise<R> {
    try {
      if (options !== undefined) {
        if (options === null || typeof options !== "object") {
          throw new TypeError("Transaction options must be an object.");
        }
        if (
          options.sqliteMode !== undefined &&
          options.sqliteMode !== "deferred" &&
          options.sqliteMode !== "immediate"
        ) {
          throw new TypeError('Unsupported SQLite transaction mode. Use "deferred" or "immediate".');
        }
        if (options.sqliteMode !== undefined && this.dialect.name !== "sqlite") {
          throw new TypeError("SQLite transaction modes are supported only by the SQLite dialect.");
        }
        if (options.sqliteBusyRetry !== undefined) {
          const retry = options.sqliteBusyRetry;
          if (!retry || typeof retry !== "object" || !Number.isSafeInteger(retry.timeoutMs) || retry.timeoutMs <= 0 ||
              (retry.signal !== undefined && !(retry.signal instanceof AbortSignal))) {
            throw new TypeError("SQLite busy retry requires a positive safe integer timeoutMs and an optional AbortSignal.");
          }
          if (options.sqliteMode !== "immediate" || this.dialect.name !== "sqlite") {
            throw new TypeError('SQLite busy retry requires the SQLite dialect and sqliteMode "immediate".');
          }
        }
      }

      const run = (tx: SQL) => callback(this.withContext(tx), tx);
      if (options?.sqliteMode === "immediate") {
        const retry = options.sqliteBusyRetry;
        const budget = retry ? { deadline: performance.now() + retry.timeoutMs, signal: retry.signal } : undefined;
        return await withSqliteImmediateLock(this.db, (identity) =>
          (async () => {
            let delay = 1;
            while (true) {
              if (budget) {
                checkSqliteAdmission(budget);
                // Bun SQL's SQLite adapter has no connection pool: this query
                // and begin() use the same physical connection. Callers must
                // keep connection PRAGMAs stable during admission.
                const [setting] = await this.db<{ timeout: number }[]>`PRAGMA busy_timeout`;
                if (!setting || Number(setting.timeout) !== 0) {
                  throw new TypeError("SQLite busy retry requires an effective busy_timeout of zero.");
                }
                checkSqliteAdmission(budget);
              }
              let entered = false;
              try {
                return await this.db.begin("IMMEDIATE", async (tx) => {
                  entered = true;
                  registerSqliteTransactionContext(tx, identity);
                  return run(tx);
                });
              } catch (error) {
                if (!budget || entered || !(error instanceof Error) ||
                    !('code' in error && error.code === "SQLITE_BUSY") ||
                    !('errno' in error && error.errno === 5)) throw error;
                checkSqliteAdmission(budget);
                await waitForSqliteAdmission(new Promise<void>((resolve) => setTimeout(resolve, delay)), budget);
                delay = Math.min(delay * 2, 50);
              }
            }
          })(), budget,
        );
      }
      if (options?.sqliteMode === "deferred") {
        return await this.db.begin("DEFERRED", run);
      }
      return await this.db.begin(run);
    } catch (error) {
      this.handleDbError(error);
    }
  }

  private handleDbError(error: unknown): never {
    const message = error instanceof Error ? error.message : String(error);
    const normalized = message.toLowerCase();
    if (
      normalized.includes("unique constraint failed") ||
      normalized.includes("duplicate key value violates unique constraint") ||
      normalized.includes("duplicate entry")
    ) {
      throw new UniqueConstraintError(
        `A record with this unique value already exists in ${this.schema.table}.`,
      );
    }
    if (
      normalized.includes("foreign key constraint failed") ||
      normalized.includes("violates foreign key constraint") ||
      normalized.includes("foreign key constraint fails")
    ) {
      throw new ForeignKeyError(
        "Cannot delete or update this record because it is referenced by another table.",
      );
    }
    if (
      normalized.includes("database is locked") ||
      normalized.includes("sqlite_busy")
    ) {
      throw new DatabaseError(
        "The database is busy. Please retry the operation.",
      );
    }
    throw error;
  }
}
