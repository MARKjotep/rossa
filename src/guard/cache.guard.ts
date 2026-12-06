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

/**
 * URL → emitted content coding (`""` for identity) → stored representation.
 *
 * Rossa adds `Vary: Accept-Encoding` for every response produced by an
 * encoding-capable app, including identity responses that skipped compression.
 * Treating that `Vary` as "uncacheable" would disable caching for every route on
 * such an app, so the guard stores one representation per emitted coding and
 * serves only a coding the request accepts.
 */
const cacheStore = new Map<string, Map<string, CacheEntry>>();
/** Total stored representations across all URLs; bounded by MAX_CACHE_ENTRIES. */
let cacheEntryCount = 0;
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

/**
 * Whether a response's `Vary` field selects only the content coding. A missing
 * `Vary` is fine, `Accept-Encoding` alone is cache-compatible, and any other
 * member (including `*`) makes the response uncacheable here.
 */
function varySelectsOnlyEncoding(vary: string | null): boolean {
  if (vary === null) return true;
  for (const member of vary.split(",")) {
    const name = member.trim().toLowerCase();
    if (name && name !== "accept-encoding") return false;
  }
  return true;
}

/** Normalizes the emitted `Content-Encoding` to a variant key. */
function representationCoding(headers: Headers): string {
  const value = headers.get("content-encoding");
  if (value === null) return "";
  const coding = value
    .split(",")
    .map((member) => member.trim().toLowerCase())
    .filter(Boolean)
    .join(",");
  // `identity` means no transformation; store it under the identity key.
  return coding === "identity" ? "" : coding;
}

/**
 * Quality assigned to one representation coding by an `Accept-Encoding` value.
 * Identity is acceptable by default unless it is explicitly refused through
 * `identity;q=0` or `*;q=0` (RFC 9110 §12.5.3); other codings are acceptable
 * only through an explicit entry or a positive wildcard.
 */
function codingQuality(acceptEncoding: string | null, coding: string): number {
  if (!acceptEncoding) return coding === "" ? 1 : 0;

  const explicit = new Map<string, number>();
  let wildcard: number | undefined;
  for (const part of acceptEncoding.split(",")) {
    const [name, ...parameters] = part.trim().toLowerCase().split(";");
    if (!name) continue;
    let q = 1;
    for (const parameter of parameters) {
      const match = parameter
        .trim()
        .match(/^q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)$/);
      if (match) q = Number(match[1]);
    }
    if (name === "*") wildcard = q;
    else explicit.set(name, q);
  }

  if (coding === "") {
    const identity = explicit.get("identity");
    if (identity !== undefined) return identity;
    return wildcard ?? 1;
  }

  let quality = 1;
  for (const member of coding.split(",")) {
    quality = Math.min(quality, explicit.get(member) ?? wildcard ?? 0);
  }
  return quality;
}

/** Picks the best acceptable stored variant, preferring a coded one on ties. */
function selectVariant(
  variants: Map<string, CacheEntry>,
  acceptEncoding: string | null,
): CacheEntry | undefined {
  let selected: CacheEntry | undefined;
  let selectedQuality = 0;
  let selectedIsIdentity = false;
  for (const [coding, entry] of variants) {
    const quality = codingQuality(acceptEncoding, coding);
    if (quality <= 0) continue;
    const identity = coding === "";
    if (
      quality > selectedQuality ||
      (quality === selectedQuality && selectedIsIdentity && !identity)
    ) {
      selected = entry;
      selectedQuality = quality;
      selectedIsIdentity = identity;
    }
  }
  return selected;
}

function sweepExpired(now: number): void {
  for (const [url, variants] of cacheStore) {
    for (const [coding, entry] of variants) {
      if (entry.expires <= now) {
        variants.delete(coding);
        cacheEntryCount -= 1;
      }
    }
    if (variants.size === 0) cacheStore.delete(url);
  }
}

function evictOldestEntry(): void {
  const oldestUrl = cacheStore.keys().next().value;
  if (oldestUrl === undefined) return;
  const variants = cacheStore.get(oldestUrl);
  if (!variants) return;
  const oldestCoding = variants.keys().next().value;
  if (oldestCoding === undefined) {
    cacheStore.delete(oldestUrl);
    return;
  }
  variants.delete(oldestCoding);
  cacheEntryCount -= 1;
  if (variants.size === 0) cacheStore.delete(oldestUrl);
}

function storeEntry(url: string, coding: string, entry: CacheEntry): void {
  let variants = cacheStore.get(url);
  if (variants?.has(coding)) {
    variants.set(coding, entry);
    return;
  }
  if (cacheEntryCount >= MAX_CACHE_ENTRIES) {
    evictOldestEntry();
    variants = cacheStore.get(url);
  }
  if (!variants) {
    variants = new Map();
    cacheStore.set(url, variants);
  }
  variants.set(coding, entry);
  cacheEntryCount += 1;
}

function responseIsCacheable(response: Response): boolean {
  const cacheControl = response.headers.get("cache-control") ?? "";
  return (
    response.status === 200 &&
    !response.headers.has("set-cookie") &&
    !response.headers.has("content-range") &&
    varySelectsOnlyEncoding(response.headers.get("vary")) &&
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
 *
 * Each stored representation is keyed by its emitted `Content-Encoding`, so an
 * encoding-capable app's `Vary: Accept-Encoding` no longer disables caching.
 * A hit is served only when the request accepts the stored coding; identity is
 * acceptable unless the request explicitly refuses it.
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
    sweepExpired(now);

    const cacheKey = ctx.req.url.href;
    const variants = cacheStore.get(cacheKey);
    const cached = variants
      ? selectVariant(variants, ctx.req.headers.get("accept-encoding"))
      : undefined;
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
    // This is a per-entry bound. With one configuration, a URL's stored bodies
    // are at most the global entry cap times this size; mixed settings can
    // leave larger legacy entries in the shared cache until they expire or are
    // evicted.
    if (!body) return response;
    storeEntry(cacheKey, representationCoding(clonedResponse.headers), {
      expires: now + ttlMs,
      body,
      headers: new Headers(clonedResponse.headers),
      status: clonedResponse.status,
      statusText: clonedResponse.statusText,
    });

    return response;
  },
);
