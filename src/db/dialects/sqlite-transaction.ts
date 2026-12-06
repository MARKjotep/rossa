import { AsyncLocalStorage } from "node:async_hooks";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import type { SQL } from "bun";
import { SqliteAdmissionTimeoutError } from "../errors";

export interface SqliteAdmissionBudget {
  deadline: number;
  signal?: AbortSignal | undefined;
}

export function checkSqliteAdmission(budget: SqliteAdmissionBudget): void {
  if (budget.signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
  if (performance.now() >= budget.deadline) throw new SqliteAdmissionTimeoutError();
}

/** Wait without leaving timers or abort listeners behind after cancellation. */
export async function waitForSqliteAdmission(
  promise: Promise<void>, budget: SqliteAdmissionBudget,
): Promise<void> {
  checkSqliteAdmission(budget);
  await new Promise<void>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => { clearTimeout(timer); budget.signal?.removeEventListener("abort", aborted); };
    const aborted = () => { cleanup(); reject(new DOMException("The operation was aborted.", "AbortError")); };
    const scheduleTimeout = () => {
      const remaining = budget.deadline - performance.now();
      if (remaining <= 0) { cleanup(); reject(new SqliteAdmissionTimeoutError()); return; }
      timer = setTimeout(scheduleTimeout, Math.min(remaining, 2147483647));
    };
    scheduleTimeout();
    budget.signal?.addEventListener("abort", aborted, { once: true });
    promise.then(() => { cleanup(); resolve(); }, (error) => { cleanup(); reject(error); });
    if (budget.signal?.aborted) aborted();
  });
  checkSqliteAdmission(budget);
}

type DatabaseIdentity = string;
type QueueEntry = { tail: Promise<void>; users: number };

const queues = new Map<DatabaseIdentity, QueueEntry>();
const scopedIdentities = new WeakMap<object, DatabaseIdentity>();
const activeIdentities = new AsyncLocalStorage<ReadonlySet<DatabaseIdentity>>();
const connectionIdentities = new WeakMap<object, number>();
let nextConnectionIdentity = 1;

function connectionIdentity(db: SQL): string {
  let identity = connectionIdentities.get(db);
  if (identity === undefined) {
    identity = nextConnectionIdentity++;
    connectionIdentities.set(db, identity);
  }
  return `sqlite-memory:${identity}`;
}

/** Return SQLite's primary database identity, preserving per-connection memory DBs. */
export async function sqliteDatabaseIdentity(db: SQL): Promise<DatabaseIdentity> {
  const scoped = scopedIdentities.get(db);
  if (scoped) return scoped;

  const databases = await db<{ name: string; file: string }[]>`PRAGMA database_list`;
  const primary = databases.find((database) => database.name === "main");
  if (!primary?.file) return connectionIdentity(db);

  let filename: string;
  try {
    filename = realpathSync(primary.file);
  } catch {
    filename = resolve(primary.file);
  }
  return `sqlite-file:${filename}`;
}

/** Queue immediate transactions for the same file without blocking Bun's event loop. */
export async function withSqliteImmediateLock<R>(
  db: SQL,
  callback: (identity: DatabaseIdentity) => Promise<R>,
  budget?: SqliteAdmissionBudget,
): Promise<R> {
  if (budget) checkSqliteAdmission(budget);
  const identity = await sqliteDatabaseIdentity(db);
  if (budget) checkSqliteAdmission(budget);
  const inherited = activeIdentities.getStore();
  if (inherited?.has(identity)) {
    throw new Error("Cannot start a nested immediate transaction for the same SQLite database.");
  }

  let entry = queues.get(identity);
  if (!entry) {
    entry = { tail: Promise.resolve(), users: 0 };
    queues.set(identity, entry);
  }
  entry.users += 1;
  const previous = entry.tail;
  let release!: () => void;
  const turn = new Promise<void>((resolveTurn) => {
    release = resolveTurn;
  });
  entry.tail = previous.then(() => turn);

  try {
    if (budget) await waitForSqliteAdmission(previous, budget);
    else await previous;
    const active = new Set(inherited ?? []);
    active.add(identity);
    return await activeIdentities.run(active, async () => callback(identity));
  } finally {
    release();
    entry.users -= 1;
    if (entry.users === 0 && queues.get(identity) === entry) {
      queues.delete(identity);
    }
  }
}

/** Associate Bun's scoped transaction client with its parent's database identity. */
export function registerSqliteTransactionContext(
  db: SQL,
  identity: DatabaseIdentity,
): void {
  scopedIdentities.set(db, identity);
}
