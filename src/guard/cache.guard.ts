import { createGuard } from "./@/base.guard";
import type { ctx } from "@/http/ctx";

export interface CacheOptions {
  ttlMs: number;
  /** Maximum encoded response body size to retain in the process-wide cache. */
  maxEntryBytes?: number;
}

type CacheEntry = {
  expires: number;
  body: Uint8Array;
  headers: Headers;
  status: number;
  statusText: string;
};

const cacheStore = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 1_000;
const BYPASS_CACHE_DIRECTIVES = new Set(["no-cache", "no-store"]);
const NO_STORE_RESPONSE_DIRECTIVES = new Set(["private", "no-store", "no-cache"]);
const ZERO_FRESHNESS_DIRECTIVES = /(?:^|,)\s*(?:max-age|s-maxage)\s*=\s*["']?0(?:\s|,|$)/i;

function hasDirective(value: string | null, directives: Set<string>): boolean {
  return (
    value
      ?.split(",")
      .some((item) => directives.has(item.trim().split("=", 1)[0]!.toLowerCase())) ??
    false
  );
}

function shouldBypass(ctx: ctx): boolean {
  const requestHeaders = ctx.req.headers;
  if (
    requestHeaders.has("authorization") ||
    requestHeaders.has("cookie") ||
    requestHeaders.has("range")
  ) {
    return true;
  }
  return (
    hasDirective(requestHeaders.get("cache-control"), BYPASS_CACHE_DIRECTIVES) ||
    requestHeaders.get("pragma")?.toLowerCase().includes("no-cache") === true
  );
}

function responseIsCacheable(response: Response): boolean {
  const cacheControl = response.headers.get("cache-control") ?? "";
  return (
    response.status === 200 &&
    !response.headers.has("set-cookie") &&
    !response.headers.has("content-range") &&
    !response.headers.has("vary") &&
    !hasDirective(cacheControl, NO_STORE_RESPONSE_DIRECTIVES) &&
    !ZERO_FRESHNESS_DIRECTIVES.test(cacheControl)
  );
}

async function readCacheBody(
  response: Response,
  maxEntryBytes: number | undefined,
): Promise<Uint8Array | null> {
  if (maxEntryBytes === undefined) {
    return new Uint8Array(await response.arrayBuffer());
  }
  if (!response.body) return new Uint8Array();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (byteLength + value.byteLength > maxEntryBytes) {
        // The response clone is only a cache candidate. Stop pulling it as soon
        // as the cap is known to be exceeded; keep the original response for
        // the caller and avoid retaining the remaining body in this branch.
        void reader.cancel("Response exceeds smartCache maxEntryBytes").catch(
          () => undefined,
        );
        return null;
      }
      chunks.push(value);
      byteLength += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/**
 * Caches public, successful GET responses by their full URL for the configured
 * lifetime. Requests carrying cookies or authorization headers bypass the cache.
 */
export const smartCache = createGuard<CacheOptions>(
  async (ctx, next, options) => {
    const maxEntryBytes = options?.maxEntryBytes;
    if (
      maxEntryBytes !== undefined &&
      (!Number.isSafeInteger(maxEntryBytes) || maxEntryBytes <= 0)
    ) {
      throw new RangeError("maxEntryBytes must be a positive safe integer");
    }
    if (ctx.req.method !== "GET" || shouldBypass(ctx)) return await next();

    const ttlMs = options?.ttlMs;
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) return await next();

    const now = Date.now();
    for (const [key, entry] of cacheStore) {
      if (entry.expires <= now) cacheStore.delete(key);
    }

    const cacheKey = ctx.req.url.href;
    const cached = cacheStore.get(cacheKey);
    if (cached) {
      return new Response(cached.body.slice(), {
        status: cached.status,
        statusText: cached.statusText,
        headers: new Headers(cached.headers),
      });
    }

    const response = await next();
    if (!responseIsCacheable(response)) return response;

    const clonedResponse = response.clone();
    const body = await readCacheBody(clonedResponse, maxEntryBytes);
    // This is a per-entry bound. With one configuration, stored bodies are at
    // most 1,000 times this size; mixed settings can leave larger legacy
    // entries in the shared cache until they expire or are evicted.
    if (!body) return response;
    if (cacheStore.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cacheStore.keys().next().value;
      if (oldestKey !== undefined) cacheStore.delete(oldestKey);
    }
    cacheStore.set(cacheKey, {
      expires: now + ttlMs,
      body,
      headers: new Headers(clonedResponse.headers),
      status: clonedResponse.status,
      statusText: clonedResponse.statusText,
    });

    return response;
  },
);
