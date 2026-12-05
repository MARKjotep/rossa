import type {
  DbRepository,
  DbTransactionOptions,
  FindManyOptions,
  Where,
} from "./repository";

export type DbRowOperation =
  | "find"
  | "findAll"
  | "findMany"
  | "paginate"
  | "insert"
  | "upsert"
  | "update"
  | "delete";

/** Sanitized failure raised when a mapped row cannot be decoded. */
export class DbRowDecodeError extends Error {
  constructor(
    public readonly operation: DbRowOperation,
    public readonly rowIndex?: number,
  ) {
    super(
      `Failed to decode database row for ${operation}${rowIndex === undefined ? "" : ` at index ${rowIndex}`}.`,
    );
    this.name = "DbRowDecodeError";
  }
}

type SyncResult<T> = T extends PromiseLike<unknown> ? never : T;
export type DbRowDecoder<TDomain> = (
  row: Readonly<Record<string, unknown>>,
) => SyncResult<TDomain>;

/** CRUD/query surface whose returned rows are decoded into TDomain. */
export interface MappedDbRepository<TRaw extends Record<string, any>, TDomain> {
  find(where: Where<TRaw>): Promise<TDomain | null>;
  findAll(where?: Where<TRaw>): Promise<TDomain[]>;
  findMany(options?: FindManyOptions<TRaw>): Promise<TDomain[]>;
  paginate(page: number, limit: number, where?: Where<TRaw>): Promise<TDomain[]>;
  insert(data: TRaw): Promise<TDomain | undefined>;
  upsert(data: TRaw, conflictColumn: keyof TRaw): Promise<TDomain | undefined>;
  update(where: Where<TRaw>, data: Partial<TRaw>): Promise<TDomain[]>;
  delete(where: Where<TRaw>): Promise<TDomain[]>;
  count(where?: Where<TRaw>): Promise<number>;
  exists(where: Where<TRaw>): Promise<boolean>;
}

export interface MappedDbRepositoryWithTransaction<
  TRaw extends Record<string, any>,
  TDomain,
> extends MappedDbRepository<TRaw, TDomain> {
  transaction<R>(
    callback: (
      repository: MappedDbRepository<TRaw, TDomain>,
    ) => Promise<R>,
    options?: DbTransactionOptions,
  ): Promise<R>;
}

type Decode = (row: Readonly<Record<string, unknown>>) => unknown;
type FailureState = { writeDecodeError?: DbRowDecodeError };

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" && value !== null) || typeof value === "function"
  ) && typeof (value as { then?: unknown }).then === "function";
}

function createView<TRaw extends Record<string, any>, TDomain>(
  raw: DbRepository<TRaw>,
  decode: Decode,
  state: FailureState,
  scoped: boolean,
  isActive: () => boolean,
): MappedDbRepository<TRaw, TDomain> {
  const assertActive = () => {
    if (scoped && !isActive()) {
      throw new Error("Mapped transaction repository is no longer active.");
    }
  };

  const decodeOne = (row: TRaw, operation: DbRowOperation, rowIndex?: number): TDomain => {
    try {
      const result = decode(row as Readonly<Record<string, unknown>>);
      if (isThenable(result)) {
        void Promise.resolve(result).catch(() => undefined);
        throw new TypeError("Async row decoders are not supported.");
      }
      return result as TDomain;
    } catch {
      const error = new DbRowDecodeError(operation, rowIndex);
      if (operation === "insert" || operation === "upsert" || operation === "update" || operation === "delete") {
        state.writeDecodeError ??= error;
      }
      throw error;
    }
  };

  const decodeList = (rows: TRaw[], operation: DbRowOperation): TDomain[] =>
    rows.map((row, index) => decodeOne(row, operation, index));

  const directWrite = <R>(action: (repository: DbRepository<TRaw>) => Promise<R>) => {
    assertActive();
    if (scoped) return action(raw);
    return raw.transaction((transactionRaw) => action(transactionRaw));
  };

  const view: MappedDbRepository<TRaw, TDomain> = {
    async find(where) {
      assertActive();
      const row = await raw.find(where);
      return row === null ? null : decodeOne(row, "find");
    },
    async findAll(where) {
      assertActive();
      return decodeList(await raw.findAll(where), "findAll");
    },
    async findMany(options) {
      assertActive();
      return decodeList(await raw.findMany(options), "findMany");
    },
    async paginate(page, limit, where) {
      assertActive();
      return decodeList(await raw.paginate(page, limit, where), "paginate");
    },
    insert(data) {
      return directWrite(async (repository) => {
        const row = await repository.insert(data);
        return row === undefined ? undefined : decodeOne(row, "insert");
      });
    },
    upsert(data, conflictColumn) {
      return directWrite(async (repository) => {
        const row = await repository.upsert(data, conflictColumn);
        return row === undefined ? undefined : decodeOne(row, "upsert");
      });
    },
    update(where, data) {
      return directWrite(async (repository) =>
        decodeList(await repository.update(where, data), "update"),
      );
    },
    delete(where) {
      return directWrite(async (repository) =>
        decodeList(await repository.delete(where), "delete"),
      );
    },
    async count(where) {
      assertActive();
      return raw.count(where);
    },
    async exists(where) {
      assertActive();
      return raw.exists(where);
    },
  };
  return view;
}

/** Build an opt-in SQLite repository view that decodes returned rows. */
export function mapDbRepository<
  TRaw extends Record<string, any>,
  TDomain,
>(
  raw: DbRepository<TRaw>,
  decode: (row: Readonly<Record<string, unknown>>) => SyncResult<TDomain>,
): MappedDbRepositoryWithTransaction<TRaw, TDomain> {
  if (raw.schema.dialect.name !== "sqlite") {
    throw new TypeError("Mapped repositories currently support SQLite only.");
  }

  const topLevel = createView<TRaw, TDomain>(raw, decode, {}, false, () => true);
  const result: MappedDbRepositoryWithTransaction<TRaw, TDomain> = {
    ...topLevel,
    async transaction<R>(
      callback: (repository: MappedDbRepository<TRaw, TDomain>) => Promise<R>,
      options?: DbTransactionOptions,
    ): Promise<R> {
      let active = true;
      const state: FailureState = {};
      try {
        return await raw.transaction(async (transactionRaw) => {
          const scoped = createView<TRaw, TDomain>(
            transactionRaw,
            decode,
            state,
            true,
            () => active,
          );
          const value = await callback(scoped);
          if (state.writeDecodeError) throw state.writeDecodeError;
          return value;
        }, options);
      } finally {
        active = false;
      }
    },
  };
  return result;
}
