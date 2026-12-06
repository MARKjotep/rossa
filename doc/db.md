# Database adapters

Rossa's database layer provides typed schemas and a repository API over Bun's
SQL client. SQLite works without an additional driver dependency.

## SQLite setup

`createSqliteDatabase()` opens Bun SQL on a SQLite file, creates missing parent
directories, and applies these defaults: WAL journal for file-backed databases,
`NORMAL` synchronous mode, foreign keys on, a 5 s busy timeout, and a per-
connection page cache budget of about 31.25 MiB (`cache_size = -32000`). It
leaves SQLite's temporary-store setting unchanged. In-memory databases remain
in SQLite's `memory` journal mode. If configuration fails during startup, the
helper closes the connection it opened and preserves the setup error.

```ts
import { createSqliteDatabase } from "rossa";

const { db, info, close } = await createSqliteDatabase("data/app.db");
console.log(info.journalMode); // "wal"
// ...use db with DbRepository or raw Bun SQL...
await close();
```

For a connection you already own, `configureSqlite(db)` applies the same
PRAGMAs and returns the effective settings. With WAL, `NORMAL` synchronous is
safe from corruption but can lose recent commits on power loss. Choose
`{ synchronous: "FULL" }` for stronger commit durability; `EXTRA` is also
supported and is equivalent to `FULL` in WAL mode. `OFF` is supported by the
configuration API but is unsafe for production data. A local comparison used
three 500-cycle sequential CRUD samples per mode, with 100 warm-up cycles, one
Bun 1.4.5 connection and a fresh WAL file per sample. All six samples had zero
errors. Median throughput was 8,111.63 cycles/s for NORMAL and 4,200.21
cycles/s for FULL; median cycle p95 was 0.133 ms and 0.264 ms respectively.
This short same-machine profile supports the documented throughput/durability
trade-off for that workload. It does not measure crash recovery, concurrent
production load or another filesystem, and does not make NORMAL universally
appropriate. Keep FULL when the application's power-loss durability
requirement outweighs this local throughput result.
`sqliteWalCheckpoint(db)` flushes the WAL back into the main file and returns
`busy`, `log`, and `checkpointed` page counts. Its default `PASSIVE` mode makes
best-effort progress without waiting for readers or writers. A long-running
reader can prevent a `FULL`, `RESTART`, or `TRUNCATE` checkpoint from
completing; inspect the returned counts because a requested checkpoint may be
partial or busy. The focused test observes a blocked `TRUNCATE` checkpoint
while a reader holds a snapshot, then a completed checkpoint after that
reader commits. `sqliteIntegrityCheck(db)` reports corruption details.

## Redis connection

`createRedisClient()` uses Bun 1.4.5's native typed Redis client, so a separate
Redis client package is not required. It connects and sends `PING` before it
returns. With no URL argument, Bun reads `VALKEY_URL`, then `REDIS_URL`, then
uses its localhost default. Pass a `redis://` or `rediss://` URL to select a
server explicitly; Bun Redis options can be passed as the second argument.

```ts
import { createRedisClient } from "rossa";

const connection = await createRedisClient();
try {
  await connection.client.set("health", "ok");
  console.log(connection.connected, await connection.client.get("health"));
} finally {
  connection.close();
}
```

The wrapper returns Bun's native client for typed commands, Lua scripts and
Redis Pub/Sub. It does not add ORM semantics or change SQLite/PostgreSQL/MySQL
dialect APIs. Use the capability interfaces in the
[shared-state adapter guide](shared-state-adapters.md) when implementing
cross-process state. Each app owns its connection lifecycle; close it during
application shutdown. Bun's client reconnect and TLS options are forwarded
without being reinterpreted by Rossa.

WAL allows readers to continue while a writer commits, but SQLite still permits
only one writer at a time. Set `busyTimeoutMs` to control how long a connection
waits on a lock. Keep WAL databases on a filesystem local to one host; WAL does
not support access over a network filesystem.

The library does not provide a database backup or restore helper. While WAL
connections are active, committed pages may still be in the `-wal` sidecar, so
do not make a backup by copying only the main `.db` file. For online backups,
use SQLite's [Online Backup API](https://www.sqlite.org/backup.html) or a
completed [`VACUUM INTO`](https://www.sqlite.org/lang_vacuum.html) snapshot. The
focused test opens one `VACUUM INTO` output and checks its integrity and rows;
it is not a tested operational recovery plan. An interrupted snapshot may leave
an incomplete output. Applications own the restore procedure and must run a
restore drill in their deployment environment, including any required schema
or migration compatibility checks.

`DbRepository<T>` contains shared CRUD and transaction behavior. A
`DbDialectAdapter` supplies database-specific column types, DDL, upsert,
inspection, truncation, and optimization. See the
[dialect guide](../src/db/dialects/README.md) for the steps to add a backend.

```ts
import {
  createSqliteDatabase,
  DbRepository,
  DbSchema,
  sqliteDialect,
  t,
} from "rossa";

interface UserRow {
  id: number;
  name: string;
}

const connection = await createSqliteDatabase("data/app.db");

const schema = new DbSchema<UserRow>(
  "users",
  {
    id: t.serial().primary,
    name: t.text().notNull,
  },
  sqliteDialect,
);

const users = new DbRepository<UserRow>(connection.db, schema);
await users.create();
// `create()` emits CREATE TABLE IF NOT EXISTS and applies declared indexes.
await connection.close();
```

## CRUD and queries

Use the repository for typed, parameterized CRUD operations:

```ts
const created = await users.insert({ id: 0, name: "Rosa" });
const rosa = await users.find({ name: "Rosa" });
const matching = await users.findAll({
  name: { operator: "LIKE", value: "R%" },
});
const page = await users.paginate(1, 20, { name: "Rosa" });
const updated = await users.update({ id: 1 }, { name: "Rosa M." });
const removed = await users.delete({ id: 1 });
```

`findAll()`, `count()`, and `exists()` accept the same typed conditions.
Conditions combine with `AND`; operators include comparisons, `LIKE`, `IN`,
and `IS`. Values are bound as parameters. Keep table and column names in
trusted schema definitions.

`findMany()` adds ordered, limited reads without raw SQL:

```ts
import type { FindManyOptions } from "@/db";

const latest = await users.findMany({
  where: { name: "Rosa" },
  orderBy: { column: "id", direction: "desc" },
  limit: 50,
});
```

`where` accepts the same conditions as `findAll`. `orderBy.column` must be a
schema column and the direction is `"asc"` (default) or `"desc"`; both are
validated against the schema, and `limit` must be a positive safe integer. The
`FindManyOptions<T>` type is exported. For sequential pages over an indexed,
unique, immutable key, use keyset pagination with an exclusive cursor:

```ts
let afterId = 0;
const pageSize = 100;
while (true) {
  const page = await users.findMany({
    where: { id: { operator: ">", value: afterId } },
    orderBy: { column: "id", direction: "asc" },
    limit: pageSize,
  });
  if (page.length === 0) break;
  consume(page);
  afterId = page[page.length - 1]!.id;
}
```

An index on the cursor key supports this pattern, and gaps in key values do not
change page boundaries. `paginate(page, limit, where?)` remains available for
offset-based navigation, but it adds no `ORDER BY`, so callers must not assume
stable ordering unless they establish it separately. Independent page requests
also do not share a database snapshot; concurrent writes can affect later pages.

### SQLite transaction write intent

Repository transactions use Bun's deferred transaction behavior by default. Pass
`{ sqliteMode: "immediate" }` when a callback must read and then make a write
based on that read, such as a count-then-seed operation:

```ts
await users.transaction(async (tx) => {
  if (await tx.count() === 0) {
    await tx.insert({ name: "initial user" });
  }
}, { sqliteMode: "immediate" });
```

Immediate transactions acquire SQLite's write reservation before the callback
runs. On Bun 1.4.5, Rossa queues participating immediate transactions by
canonical primary database filename within the current event loop, preventing
same-process connections from blocking the event loop while waiting for one
another. Same-file nested immediate transactions reject promptly. Distinct
files can proceed independently. SQLite's configured `busyTimeoutMs` still
controls contention with other processes or clients that do not participate in
this queue; that external contention can still produce the mapped busy error.
The callback is never replayed. The `sqliteMode` option is available on raw and
mapped repositories and is SQLite-only; mapped write decoding retains its
existing rollback behavior.

### Asynchronous SQLite write admission

For a latency-sensitive writer, opt in to asynchronous admission using a Bun
SQLite connection with native waiting disabled. The positive integer budget
covers both the in-process queue and retries before the transaction callback
starts. An optional `AbortSignal` cancels admission; neither timeout nor abort
interrupts an entered callback or commit. Keep connection PRAGMAs stable during
admission. The callback is never replayed, including if it fails after entry.

```ts
import { createSqliteDatabase, DbRepository, DbSchema, sqliteDialect,
  SqliteAdmissionTimeoutError, t } from "rossa";

const writer = await createSqliteDatabase("analytics.sqlite", { busyTimeoutMs: 0 });
const events = new DbRepository(writer.db, new DbSchema<{ id: string }>(
  "events", { id: t.text().primary }, sqliteDialect,
));

// Use the existing event ID, and run direct SQL on the acquired transaction.
async function ingest(eventId: string, signal?: AbortSignal) {
  try {
    await events.transaction(async (_events, tx) => {
      await tx`INSERT INTO events (id) VALUES (${eventId})`;
    }, { sqliteMode: "immediate", sqliteBusyRetry: { timeoutMs: 1000, ...(signal ? { signal } : {}) } });
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof SqliteAdmissionTimeoutError) {
      return new Response("temporarily unavailable", { status: 503 });
    }
    throw error;
  }
}
```

For WAL reads during writer contention, use a separate reader connection.
Opening/configuring the database and schema setup are separate native operations;
raw writes outside the managed transaction also use native SQLite behavior and
are not covered by this admission policy. A zero busy timeout makes such writes
fail promptly on contention, so handle them explicitly. With the option omitted,
the existing native timeout and transaction behavior remain unchanged.

### SQLite bulk insert

`insertMany(rows)` accepts plain records with the same nonempty column set and
returns the number of direct inserts. Omitted columns use SQLite defaults or
generated values; explicit `null` binds SQL NULL. Each call uses one
parameterized multi-row statement and is all-or-nothing. It is limited to 999
bound values per call, counting rows times columns. Larger imports can use
sequential batches inside `transaction()`; let an error escape the callback
when the entire import must roll back. A batch inside a transaction uses a
savepoint so a caught failure does not leave partial batch writes. Only the
built-in SQLite dialect is qualified; other engines, views, and virtual tables
are unsupported. Trigger side effects are not part of the returned direct
insert count.

## Result types and runtime mapping

`DbRepository<T>` gives TypeScript callers a compile-time row shape; it does not
validate or coerce rows returned by the database. Values follow Bun SQL and the
selected backend's runtime representation. For SQLite, the focused
`test/DB/sqlite-operations.test.ts` assertions observe booleans as numeric
`0`/`1`, JSON columns as text, and timestamps as strings. Those values are not
automatically converted to JavaScript booleans, objects, or `Date` instances.

Choose a TypeScript row type that reflects the raw driver values, or map and
validate rows in application code before treating them as domain objects. A
generic type argument alone is not runtime validation. PostgreSQL, MySQL, and
MariaDB row-value mappings have not been qualified here; schema-rendering tests
do not establish their runtime representations.

For opt-in SQLite decoding, wrap a raw repository with `mapDbRepository()`:

```ts
import { mapDbRepository } from "rossa";

const mappedUsers = mapDbRepository(users, (row) => ({
  id: Number(row.id),
  name: String(row.name),
}));
const rosa = await mappedUsers.find({ name: "Rosa" });
```

The decoder receives a read-only view of each returned raw row and its return
type becomes the mapped result type. It must be synchronous and is responsible
for validation and conversions; filters, ordering, and write inputs keep the raw
repository's types. `find`, list methods, and CRUD writes decode returned rows
once, while `count` and `exists` keep their scalar results. Missing rows,
`null`, and empty lists are preserved. Decode failures reject with a
`DbRowDecodeError` containing only the operation and optional zero-based list
index. The mapped factory rejects non-SQLite repositories before issuing SQL.
The original raw repository remains available and unchanged.

Each direct mapped write runs in a SQLite transaction so a decode failure rolls
back the write. `mappedUsers.transaction(async (tx) => ...)` provides a mapped
view scoped to one transaction. Writes share that transaction; a write decode
failure still rolls back if caught inside the callback. Read decode failures can
be caught and recovered, while an uncaught error rolls back the callback. The
scoped view is valid only until the callback finishes and exposes neither raw
transaction handles nor nested transaction/context methods.

## Transactions

`DbRepository.transaction()` uses Bun SQL's `begin()` and passes the callback a
repository scoped to that transaction, along with the Bun SQL transaction
object. When the callback resolves, the transaction commits. If it throws or
rejects, Bun rolls the transaction back and the error propagates through the
repository's database error handling.

Do not nest `transaction()` on the scoped repository: that calls `begin()`
inside an active transaction and Bun rejects it. The repository does not wrap
nested transactions in savepoints. For an explicit nested rollback scope, use
Bun SQL's `tx.savepoint(async (savepoint) => ...)` and create a scoped
repository with `repo.withContext(savepoint)`. The SQLite qualification test
verifies that a failed savepoint rolls back its writes while the outer
transaction can still commit.

SQLite permits only one writer at a time. A competing write can wait up to the
connection's configured `busyTimeoutMs` (5 seconds by default) and then fail
with a database error; the enclosing failed transaction rolls back. No
automatic callback retry is performed. The opt-in admission retry described above
only retries before callback entry. A transaction callback may perform external
side effects, so retrying it generically could duplicate work. Only application
code that knows an operation is safe to repeat should apply a bounded retry
policy. The runnable example at `examples/sqlite-retry/read.ts` shows an
application-owned policy at the raw Bun SQL boundary. Its classifier
retries only the driver's structured `code === "SQLITE_BUSY"`; it does not
retry the repository's generic `DatabaseError`, constraint and decoder errors,
or other SQLite lock codes. The policy caps total attempts, uses a monotonic
scheduling deadline and capped exponential delay with full jitter, checks
cancellation between attempts, propagates unknown failures immediately, and
returns the final busy error when a budget is exhausted. The helper is example
code and is not part of Rossa's package exports.

The connection's `busyTimeoutMs` and the example's retry time budget are
separate controls. The busy timeout is SQLite's per-attempt lock wait (5,000 ms
by default); the retry deadline only controls whether another attempt may be
scheduled and cannot interrupt a query already waiting inside the driver.
Choose the busy timeout to fit the request budget. Retry each reference attempt
outside a user transaction. Generic transaction callbacks and raw or mapped
transaction work are ineligible because the framework cannot know whether
replaying them duplicates effects or repeats a write whose commit outcome is
unknown. A write is eligible only when the application can prove that the
previous attempt did not commit or deduplicates it with a durable operation ID.

`createSqliteDatabase()` returns the Bun SQL client and an explicit `close()`
handle after configuration; the application owns its lifetime and should close
it during shutdown (as the example does in `finally`).
`DbRepository` borrows that client and does not create or own a separate
connection pool. Pooling behavior beyond the SQLite helper is delegated to the
selected Bun SQL client and has not been separately qualified here. These
transaction, savepoint, and contention claims are runtime-qualified for Bun's
SQLite backend by
`test/DB/sqlite-qualification.test.ts` and
`test/DB/sqlite-transaction-concurrency.test.ts`. The retry example's
structured busy signal and deterministic policy cases are checked by
`test/DB/sqlite-retry.test.ts` on the Bun 1.4.5 support floor. These are SQLite
claims; they do not establish transaction, pooling, or retry behavior for
PostgreSQL, MySQL, or other adapters.

## Indexes and auto-increment

`DbSchema` takes an optional fourth `{ indices }` argument. Indexes are emitted
idempotently by `createSQL()` and applied by `create()` for every dialect:

```ts
interface MessageRow {
  id: number;
  topic: string;
  body: string;
}

const messages = new DbSchema<MessageRow>(
  "messages",
  {
    id: t.serial().primary.autoIncrement(),
    topic: t.text().notNull,
    body: t.text().notNull,
  },
  sqliteDialect,
  {
    indices: [
      { name: "messages_topic_id", columns: ["topic", "id"] },
      { name: "messages_body", columns: ["body"], unique: true },
    ],
  },
);
```

Index names must be unique per schema, every column must exist in the
definition, and `unique` is optional. `schema.indices` returns the validated
list; `createTableSQL()`, `createIndexSQLs()`, and `createStatements()` expose
the generated DDL.

`Column.autoIncrement()` (flag `isAutoIncrement`) is available on `serial()`,
`int()`, and `bigint()` columns. SQLite renders `PRIMARY KEY AUTOINCREMENT`
and rejects the flag on a non-primary-key column; PostgreSQL renders
`GENERATED BY DEFAULT AS IDENTITY` and MySQL `AUTO_INCREMENT` on non-serial
columns (`serial()` is already generated in both). Calling it on another column
type throws.

`DbDialectAdapter` gained two index members for this feature: `createIndexSQL`
and `createIndex`. Custom adapters must implement both; adapters written for
0.1.4 and earlier no longer satisfy the interface.

## Schema changes

`create()` creates the table if needed. `syncColumns()` adds missing columns
and keeps existing ones by default. Pass `true` only when dropping columns is
intentional, since that can destroy data:

```ts
await users.syncColumns();
// await users.syncColumns(true); // Also drop columns missing from the schema.
```

This is a limited column synchronizer, not a migration runner: it does not keep
schema versions, compare existing column types or constraints for compatibility,
or provide rollback. SQLite tests cover adding a nullable column while
preserving rows, opt-in column drops, and rejection of adding primary-key or
unique columns through this path.

For application-owned migrations, keep ordered, versioned migration steps and
record the applied schema version. Before applying them, compare the database
version and required tables/columns/indexes with the version expected by the
application; stop startup on a newer or incompatible schema. Apply one reviewed
step at a time, use a transaction where the engine supports the required DDL,
and verify the resulting schema before marking the version complete. Keep
destructive changes explicit and separate; never enable `syncColumns(true)` as
a silent deployment default.

Before destructive SQLite changes, create a separate snapshot with SQLite's
[Online Backup API](https://www.sqlite.org/backup.html) or a completed
[`VACUUM INTO`](https://www.sqlite.org/lang_vacuum.html) operation. Do not copy
only the main `.db` file while WAL connections are active. Open the snapshot and
check its integrity before relying on it. A restore drill should stop all
application connections, restore into a separate target location, verify the
schema and data, and only then point the application at it. Rossa does not
provide a migration or backup helper. Its focused test verifies one
`VACUUM INTO` snapshot and reopen path, not an operational migration or restore
drill.

Create an equivalent schema with `postgresDialect`, `mysqlDialect`, or
`mariadbDialect` for PostgreSQL, MySQL, or MariaDB. `getDialect("mysql")` and
`getDialect("mariadb")` are also available. Bun's `mysql2://` URL is compatible
with `mysqlDialect`. The schema uses logical types (`t.int()`, `t.json()`,
`t.timestamp()`, and others); the selected adapter maps them to the database's
native column types. See the [dialect guide](../src/db/dialects/README.md) for MySQL
write behavior and current limitations.

## Engine support and evidence

The database API uses Bun's `SQL` client. Rossa exports adapters for the four
backends Bun SQL supports, but adapter availability and generated-SQL checks do
not qualify an engine for production use. Current repository evidence is:

| Backend | Rossa adapter and Bun SQL integration | Evidence and support limit |
| --- | --- | --- |
| SQLite | `sqliteDialect`; `createSqliteDatabase()` configures Bun SQL for a SQLite file. | Runtime-tested, including file-backed persistence, WAL settings, CRUD, transactions, contention, and reopen behavior. See `bun test test/DB` and `test/DB/sqlite-qualification.test.ts`. Qualification is limited to the Bun/runtime environments recorded in the [deployment support matrix](production-support.md). |
| PostgreSQL | `postgresDialect`; pass a Bun `SQL` client connected to PostgreSQL. | Registered in `src/db/dialects/registry.ts`; schema/index SQL rendering is asserted in `test/DB/schema-indexes.test.ts`. No PostgreSQL server integration run is recorded. Runtime and production support are unverified. |
| MySQL | `mysqlDialect`; Bun SQL's `mysql2://` connection URL uses this adapter. | Registered in `src/db/dialects/registry.ts`; schema/index SQL rendering is asserted in `test/DB/schema-indexes.test.ts`. No MySQL server integration run is recorded. Runtime and production support are unverified. |
| MariaDB | `mariadbDialect`; shares the MySQL-family implementation. | Registered in `src/db/dialects/registry.ts`; there is no MariaDB server run, and the MySQL renderer assertions in `test/DB/schema-indexes.test.ts` do not qualify MariaDB. Runtime and production support are unverified. |

The PostgreSQL/MySQL assertions above test SQL generation only. They do not
exercise Bun connections, server execution, CRUD semantics, migrations,
transactions, or engine-specific behavior. Do not treat those backends as
production-qualified until tests run against their actual engines. The
`test/DB/sqlite-dialect.test.ts` and other SQLite suites execute against Bun's
SQLite backend; schema-rendering checks for alternate adapters remain separate.
