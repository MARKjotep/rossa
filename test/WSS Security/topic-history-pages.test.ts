import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createHistoryPageHandler,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_SERIALIZED_FRAME_BYTES,
  SqliteHistoryPages,
  seedDemoHistoryIfEmpty,
  type HistoryAccess,
  type HistoryPageStore,
  type HistoryScope,
} from "../../examples/wss/history-pagination/history-pages";

const secret = "test-secret-that-is-long-enough-for-hmac-cursors";
const scope: HistoryScope = { tenantId: "tenant-a", topic: "topic-a" };
const dirs: string[] = [];
const stores: SqliteHistoryPages[] = [];

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function sqlite(options: ConstructorParameters<typeof SqliteHistoryPages>[1] = {}) {
  const dir = mkdtempSync(join(tmpdir(), "rossa-history-pages-"));
  dirs.push(dir);
  const store = new SqliteHistoryPages(join(dir, "history.sqlite"), options);
  stores.push(store);
  return store;
}

function accessFor(resolveScope: (conversationId: string) => HistoryScope | null = () => scope): HistoryAccess {
  return {
    async authenticate(request) {
      return request.headers.get("authorization") === "Bearer ok" ? { userId: "user-a" } : null;
    },
    async authorizeConversation(_userId, conversationId) { return resolveScope(conversationId); },
  };
}

function request(params = "conversationId=c1", authorized = true) {
  return new Request(`http://local/history?${params}`, { headers: authorized ? { authorization: "Bearer ok" } : {} });
}

async function body(response: Response): Promise<{ items?: unknown[]; nextCursor?: string | null; error?: string }> {
  return await response.json() as { items?: unknown[]; nextCursor?: string | null; error?: string };
}

describe("persistent paged history", () => {
  it("returns bounded pages chronologically; appends do not enter older pages", async () => {
    const store = sqlite();
    for (let i = 1; i <= 5; i++) store.append(scope, { n: i });
    const handle = createHistoryPageHandler(accessFor(), store, { secret });
    const first = await body(await handle(request("conversationId=c1&limit=2")));
    expect(first.items).toEqual([{ n: 4 }, { n: 5 }]);
    expect(typeof first.nextCursor).toBe("string");
    store.append(scope, { n: 6 });
    const second = await body(await handle(request(`conversationId=c1&limit=2&cursor=${encodeURIComponent(first.nextCursor!)}`)));
    expect(second.items).toEqual([{ n: 2 }, { n: 3 }]);
    const third = await body(await handle(request(`conversationId=c1&limit=2&cursor=${encodeURIComponent(second.nextCursor!)}`)));
    expect(third.items).toEqual([{ n: 1 }]);
    expect(third.nextCursor).toBeNull();
  });

  it("continues across retention pruning even when the anchor row was deleted", async () => {
    const store = sqlite({ retentionPerPartition: 3 });
    for (let n = 1; n <= 5; n++) store.append(scope, { n });
    const handle = createHistoryPageHandler(accessFor(), store, { secret });
    const first = await body(await handle(request("conversationId=c1&limit=1")));
    expect(first.items).toEqual([{ n: 5 }]);
    // The page anchor (position 5) is pruned, but its position is usable.
    store.append(scope, { n: 6 });
    store.append(scope, { n: 7 });
    store.append(scope, { n: 8 });
    expect(store.page(scope, undefined, 10).map((row) => row.frame)).toEqual([{ n: 6 }, { n: 7 }, { n: 8 }]);
    const older = await body(await handle(request(`conversationId=c1&limit=1&cursor=${encodeURIComponent(first.nextCursor!)}`)));
    expect(older.items).toEqual([]);
    expect(older.nextCursor).toBeNull();
  });

  it("rejects malformed, expired, tampered, and scope-mismatched cursors", async () => {
    const store = sqlite();
    for (let n = 1; n <= 3; n++) store.append(scope, { n });
    let time = 1_000_000;
    const handle = createHistoryPageHandler(accessFor(), store, { secret, now: () => time, cursorTtlSeconds: 2 });
    const page = await body(await handle(request("conversationId=c1&limit=1")));
    const cursor = page.nextCursor!;
    expect((await handle(request("conversationId=c1&cursor=bad"))).status).toBe(400);
    const [encoded, signature] = cursor.split(".");
    expect((await handle(request(`conversationId=c1&cursor=${encoded}.${signature!.slice(0, -1)}x`))).status).toBe(400);
    time += 2_001;
    expect((await handle(request(`conversationId=c1&cursor=${encodeURIComponent(cursor)}`))).status).toBe(400);
    expect((await handle(request(`conversationId=c1&cursor=${"x".repeat(4097)}`))).status).toBe(400);

    time = 1_000_000;
    const scopedHandle = createHistoryPageHandler(accessFor(() => ({ tenantId: "tenant-b", topic: "topic-b" })), store, { secret, now: () => time });
    expect((await scopedHandle(request(`conversationId=c1&cursor=${encodeURIComponent(cursor)}`))).status).toBe(400);
  });

  it("isolates tenant/topic partitions", () => {
    const store = sqlite();
    store.append(scope, { n: 1 });
    store.append({ tenantId: "tenant-b", topic: scope.topic }, { n: 2 });
    store.append({ tenantId: scope.tenantId, topic: "topic-b" }, { n: 3 });
    expect(store.page(scope, undefined, 10).map((row) => row.frame)).toEqual([{ n: 1 }]);
  });

  it("authenticates and authorizes before touching page storage", async () => {
    const reads: unknown[] = [];
    const spy: HistoryPageStore = { page(...args) { reads.push(args); return []; } };
    const handle = createHistoryPageHandler(accessFor(() => null), spy, { secret });
    expect((await handle(request("conversationId=c1", false))).status).toBe(401);
    expect((await handle(request("conversationId=c1"))).status).toBe(403);
    expect(reads).toHaveLength(0);
  });

  it("uses default and maximum page sizes and rejects invalid limits", async () => {
    const seen: number[] = [];
    const spy: HistoryPageStore = { page(_scope, _before, limit) { seen.push(limit); return []; } };
    const handle = createHistoryPageHandler(accessFor(), spy, { secret });
    await handle(request());
    expect(seen.pop()).toBe(DEFAULT_PAGE_SIZE + 1);
    await handle(request(`conversationId=c1&limit=${MAX_PAGE_SIZE}`));
    expect(seen.pop()).toBe(MAX_PAGE_SIZE + 1);
    for (const limit of ["0", "101", "nope", "1.5"]) {
      expect((await handle(request(`conversationId=c1&limit=${limit}`))).status).toBe(400);
    }
    expect(seen).toHaveLength(0);
  });

  it("enforces finite retention and maximum serialized frame size", () => {
    const store = sqlite({ retentionPerPartition: 2 });
    for (let n = 1; n <= 3; n++) store.append(scope, { n });
    expect(store.page(scope, undefined, 10).map((row) => row.frame)).toEqual([{ n: 2 }, { n: 3 }]);
    expect(() => store.append(scope, "x".repeat(MAX_SERIALIZED_FRAME_BYTES))).toThrow(RangeError);
  });

  it("rejects invalid scope and direct page boundaries", () => {
    const store = sqlite();
    expect(() => store.append({ tenantId: "", topic: "topic-a" }, { n: 1 })).toThrow(TypeError);
    expect(() => store.page(scope, undefined, 0)).toThrow(RangeError);
    expect(() => store.page(scope, Number.MAX_SAFE_INTEGER + 1, 1)).toThrow(RangeError);
  });

  it("seeds the runnable demo once and preserves history on later starts", () => {
    const store = sqlite();
    seedDemoHistoryIfEmpty(store, scope);
    expect(store.page(scope, undefined, 10).map((row) => row.frame)).toHaveLength(3);
    store.append(scope, { type: "message", id: "m4" });
    seedDemoHistoryIfEmpty(store, scope);
    expect(store.page(scope, undefined, 10).map((row) => row.frame)).toHaveLength(4);
  });
});
