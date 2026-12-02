import { Database } from "bun:sqlite";
import { createHmac, timingSafeEqual } from "node:crypto";

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_RETENTION_PER_PARTITION = 10_000;
export const MAX_SERIALIZED_FRAME_BYTES = 64 * 1024;
const DEFAULT_CURSOR_TTL_SECONDS = 60 * 60;

export type HistoryFrame = unknown;
export interface HistoryScope {
  tenantId: string;
  topic: string;
}
export interface HistoryAccess {
  authenticate(request: Request): Promise<{ userId: string } | null>;
  /** Resolve membership and derive tenant/topic scope from trusted app data. */
  authorizeConversation(userId: string, conversationId: string): Promise<HistoryScope | null>;
}
export interface HistoryPageStore {
  page(scope: HistoryScope, before: number | undefined, limit: number): HistoryRow[];
}
export interface HistoryRow {
  position: number;
  frame: HistoryFrame;
}
export interface HistoryPageOptions {
  secret: string;
  cursorTtlSeconds?: number;
  now?: () => number;
}

export class SqliteHistoryPages implements HistoryPageStore {
  readonly #db: Database;
  readonly #retention: number;
  readonly #maxFrameBytes: number;

  constructor(path: string, options: { retentionPerPartition?: number; maxFrameBytes?: number } = {}) {
    this.#retention = options.retentionPerPartition ?? DEFAULT_RETENTION_PER_PARTITION;
    this.#maxFrameBytes = options.maxFrameBytes ?? MAX_SERIALIZED_FRAME_BYTES;
    if (!Number.isSafeInteger(this.#retention) || this.#retention < 1) throw new RangeError("retentionPerPartition must be a positive integer");
    if (!Number.isSafeInteger(this.#maxFrameBytes) || this.#maxFrameBytes < 1) throw new RangeError("maxFrameBytes must be a positive integer");
    this.#db = new Database(path, { create: true });
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS history_pages (
        position INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        frame_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS history_pages_partition_position
        ON history_pages (tenant_id, topic, position DESC);
    `);
  }

  append(scope: HistoryScope, frame: HistoryFrame): number {
    validateScope(scope);
    const serialized = JSON.stringify(frame);
    if (serialized === undefined) throw new TypeError("frame must be JSON serializable");
    if (Buffer.byteLength(serialized, "utf8") > this.#maxFrameBytes) throw new RangeError("serialized frame exceeds the configured maximum");
    const insert = this.#db.prepare("INSERT INTO history_pages (tenant_id, topic, frame_json) VALUES (?, ?, ?)");
    const prune = this.#db.prepare(`DELETE FROM history_pages WHERE tenant_id = ? AND topic = ? AND position NOT IN (SELECT position FROM history_pages WHERE tenant_id = ? AND topic = ? ORDER BY position DESC LIMIT ?)`);
    const transaction = this.#db.transaction(() => {
      const result = insert.run(scope.tenantId, scope.topic, serialized);
      prune.run(scope.tenantId, scope.topic, scope.tenantId, scope.topic, this.#retention);
      const position = Number(result.lastInsertRowid);
      if (!Number.isSafeInteger(position) || position < 1) throw new RangeError("history position exceeds the safe integer range");
      return position;
    });
    return transaction();
  }

  page(scope: HistoryScope, before: number | undefined, limit: number): HistoryRow[] {
    validateScope(scope);
    if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError("limit must be a positive safe integer");
    if (before !== undefined && (!Number.isSafeInteger(before) || before < 1)) throw new RangeError("before must be a positive safe integer");
    const query = before === undefined
      ? this.#db.prepare("SELECT position, frame_json FROM history_pages WHERE tenant_id = ? AND topic = ? ORDER BY position DESC LIMIT ?")
      : this.#db.prepare("SELECT position, frame_json FROM history_pages WHERE tenant_id = ? AND topic = ? AND position < ? ORDER BY position DESC LIMIT ?");
    const rows = (before === undefined ? query.all(scope.tenantId, scope.topic, limit) : query.all(scope.tenantId, scope.topic, before, limit)) as Array<{ position: number; frame_json: string }>;
    return rows.reverse().map((row) => ({ position: row.position, frame: JSON.parse(row.frame_json) as HistoryFrame }));
  }

  close(): void { this.#db.close(); }
}

export function seedDemoHistoryIfEmpty(store: SqliteHistoryPages, scope: HistoryScope): void {
  if (store.page(scope, undefined, 1).length !== 0) return;
  const frames = [
    { type: "message", id: "m1", body: "Welcome to the paged history demo." },
    { type: "message", id: "m2", body: "The first page shows the newest records." },
    { type: "message", id: "m3", body: "Use its cursor to load older records." },
  ];
  for (const frame of frames) store.append(scope, frame);
}

export function createHistoryPageHandler(access: HistoryAccess, store: HistoryPageStore, options: HistoryPageOptions) {
  if (!options.secret || options.secret.length < 32) throw new RangeError("cursor secret must contain at least 32 characters");
  const now = options.now ?? Date.now;
  const ttl = options.cursorTtlSeconds ?? DEFAULT_CURSOR_TTL_SECONDS;
  if (!Number.isSafeInteger(ttl) || ttl < 1) throw new RangeError("cursorTtlSeconds must be a positive integer");

  return async function handle(request: Request): Promise<Response> {
    const user = await access.authenticate(request);
    if (!user) return json({ error: "unauthorized" }, 401);

    const url = new URL(request.url);
    const conversationId = url.searchParams.get("conversationId");
    if (!conversationId) return json({ error: "invalid_request" }, 400);
    const scope = await access.authorizeConversation(user.userId, conversationId);
    if (!scope) return json({ error: "forbidden" }, 403);

    const rawLimit = url.searchParams.get("limit");
    let limit = DEFAULT_PAGE_SIZE;
    if (rawLimit !== null) {
      if (!/^\d+$/.test(rawLimit)) return json({ error: "invalid_limit" }, 400);
      limit = Number(rawLimit);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) return json({ error: "invalid_limit" }, 400);
    }

    let before: number | undefined;
    const rawCursor = url.searchParams.get("cursor");
    if (rawCursor !== null) {
      try { before = decodeCursor(rawCursor, scope, options.secret, now(), ttl); }
      catch { return json({ error: "invalid_cursor" }, 400); }
    }

    const rows = store.page(scope, before, limit + 1);
    const hasMore = rows.length > limit;
    const selected = hasMore ? rows.slice(1) : rows;
    const nextCursor = hasMore && selected.length ? encodeCursor(scope, selected[0]!.position, options.secret, now() + ttl * 1000) : null;
    return json({ items: selected.map((row) => row.frame), nextCursor });
  };
}

function encodeCursor(scope: HistoryScope, position: number, secret: string, expiresAt: number): string {
  const body = Buffer.from(JSON.stringify({ tenantId: scope.tenantId, topic: scope.topic, position, expiresAt })).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

function decodeCursor(cursor: string, scope: HistoryScope, secret: string, currentTime: number, ttlSeconds: number): number {
  if (cursor.length > 4096) throw Error("too large");
  const parts = cursor.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]!) || !/^[A-Za-z0-9_-]+$/.test(parts[1]!)) throw Error("malformed");
  const expected = Buffer.from(sign(parts[0]!, secret));
  const supplied = Buffer.from(parts[1]!);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw Error("signature");
  const payload = JSON.parse(Buffer.from(parts[0]!, "base64url").toString("utf8")) as Record<string, unknown>;
  if (payload.tenantId !== scope.tenantId || payload.topic !== scope.topic) throw Error("scope");
  if (!Number.isSafeInteger(payload.position) || (payload.position as number) < 1) throw Error("position");
  if (!Number.isSafeInteger(payload.expiresAt) || (payload.expiresAt as number) <= currentTime || (payload.expiresAt as number) > currentTime + ttlSeconds * 1000) throw Error("expiry");
  return payload.position as number;
}

function sign(body: string, secret: string): string { return createHmac("sha256", secret).update(body).digest("base64url"); }
function json(value: unknown, status = 200): Response { return Response.json(value, { status }); }

function validateScope(scope: HistoryScope): void {
  if (typeof scope.tenantId !== "string" || scope.tenantId.length === 0 || typeof scope.topic !== "string" || scope.topic.length === 0) {
    throw new TypeError("history scope requires a tenant and topic");
  }
}
