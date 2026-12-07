import type { PortableReq } from "../req/portable";
export type ContentEncodingType = "gzip" | "deflate" | "br" | "zstd" | "none";
export interface ResponseCodec {
  negotiateCached(preferred: ContentEncodingType | undefined, accept: string | null): ContentEncodingType | undefined;
  toUint8(body: unknown): Uint8Array;
  handle(data: Uint8Array, type?: string): { payload: Uint8Array; encoding?: string };
}
const identityCodec: ResponseCodec = {
  negotiateCached: () => undefined,
  toUint8: body => body instanceof Uint8Array ? body : body instanceof ArrayBuffer ? new Uint8Array(body) : new TextEncoder().encode(body == null ? "" : typeof body === "string" ? body : JSON.stringify(body)),
  handle: data => ({ payload: data }),
};
interface PortableFile { exists(): Promise<boolean>; size: number; type: string; slice(start?: number, end?: number): Blob; arrayBuffer(): Promise<ArrayBuffer> }
interface ResponseHost { timeout(request: Request, seconds: number): unknown }
interface FileServer { serve(req: any, res: any): Promise<Response> }

import { Heder } from "../headr";
import {
  setCookie as serializeCookie,
  type CookieOptions,
} from "../headr/headr.util";
import { eStream, type StreamPushFn } from "./stream.res";
import { isRecord } from "@xyrah/u";


// Assuming these are your external dependencies

export type HeaderObject = Record<string, string>;

/** RFC 9110 `token` characters accepted as a header field name. */
const HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/**
 * Characters Bun's `Headers` rejects in a field value: control characters
 * (including CR/LF/NUL) and code points above Latin-1.
 */
const INVALID_HEADER_VALUE = /[^\t\x20-\x7e\x80-\xff]/g;

const isHeaderName = (name: string): boolean => HEADER_NAME_PATTERN.test(name);

/**
 * Removes characters that would be rejected by `Headers` (or could split a
 * value into additional headers) so a stored header always serializes safely.
 */
const sanitizeHeaderValue = (value: unknown): string =>
  (value === null || value === undefined ? "" : String(value)).replace(
    INVALID_HEADER_VALUE,
    "",
  );

/**
 * Removes every header from `input` whose name or value would make `Headers`
 * throw, returning a fresh object safe to pass to `new Response`.
 */
const safeHeaders = (input: HeaderObject): HeaderObject => {
  const output: HeaderObject = {};
  for (const [name, value] of Object.entries(input)) {
    if (!isHeaderName(name)) continue;
    output[name] = sanitizeHeaderValue(value);
  }
  return output;
};

/**
 * Whether the builder has any header entries queued. The identity fast path
 * may only skip sanitization when there is nothing queued to sanitize.
 */
const hasHeaderEntries = (headers?: HeaderObject): boolean => {
  if (!headers) return false;
  for (const name in headers) {
    if (Object.hasOwn(headers, name)) return true;
  }
  return false;
};

/**
 * Resolves the default `Content-Type` for a generated body, appending the
 * UTF-8 charset to textual types that do not already declare one.
 */
const defaultContentType = (contentType: string): string =>
  (contentType.startsWith("text/") || contentType === "application/json") &&
  !contentType.includes("charset=")
    ? contentType + "; charset=utf-8"
    : contentType;

/**
 * Uncompressed UTF-8 bodies smaller than this are sent identity when the
 * request allows it. This is a fixed internal default, not a public option.
 */
const COMPRESSION_THRESHOLD = 2048;

/** Non-`text/`, non-suffixed media types that still compress well as text. */
const COMPRESSIBLE_TYPES = new Set([
  "application/json",
  "application/javascript",
  "image/svg+xml",
]);

/**
 * Whether automatic compression should consider a representation of this
 * media type. Explicit `res.encode()` is not limited by this filter.
 */
const isCompressibleContentType = (contentType: string): boolean => {
  const mediaType = contentType.split(";", 1)[0]!.trim().toLowerCase();
  return (
    mediaType.startsWith("text/") ||
    mediaType.endsWith("+json") ||
    mediaType.endsWith("+xml") ||
    COMPRESSIBLE_TYPES.has(mediaType)
  );
};

/**
 * Finds a header entry by case-insensitive name. The builder preserves the
 * caller's spelling for the first write, so lookups cannot assume `Vary` or
 * `Content-Type` use canonical case.
 */
const findHeaderEntry = (
  headers: HeaderObject | undefined,
  name: string,
): [string, string] | undefined => {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  let match: [string, string] | undefined;
  for (const key in headers) {
    // A later case-variant wins, matching what `new Headers(object)` keeps.
    if (key.toLowerCase() === target) match = [key, headers[key]!];
  }
  return match;
};

/** Merges one member into a `Headers` Vary field without changing `*`. */
const mergeVaryHeader = (headers: Headers, value: string): void => {
  const existing = headers.get("Vary");
  if (existing === null) {
    headers.set("Vary", value);
    return;
  }
  if (existing.trim() === "*") return;

  const members = existing
    .split(",")
    .map((member) => member.trim())
    .filter(Boolean);
  if (!members.some((member) => member.toLowerCase() === value.toLowerCase())) {
    members.push(value);
    headers.set("Vary", members.join(", "));
  }
};

/**
 * Whether the request permits an identity representation. `identity;q=0` (or
 * `*;q=0` without a more specific `identity` entry) forbids it, so automatic
 * compression must still run even below the size threshold.
 */
const identityAllowed = (acceptEncoding: string | null): boolean => {
  if (!acceptEncoding) return true;
  let identity: number | undefined;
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
    if (name === "identity") identity = q;
    else if (name === "*") wildcard = q;
  }
  if (identity !== undefined) return identity > 0;
  if (wildcard !== undefined) return wildcard > 0;
  return true;
};

/**
 * Percent-decodes `value` up to three times so double/triple-encoded
 * authorities such as `/%252f%252fhost` cannot slip past the checks.
 */
const decodeRedirectTarget = (value: string): string => {
  let decoded = value;
  for (let pass = 0; pass < 3; pass += 1) {
    if (!decoded.includes("%")) break;
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // A malformed escape cannot resolve to an authority; validate as-is.
      break;
    }
  }
  return decoded;
};

/** Characters that URL parsers/browsers may treat as separators or ignore. */
const UNSAFE_REDIRECT_CHARACTERS = /[\u0000-\u001f\u007f\\]/;

/** Matches a leading `<scheme>:` such as `javascript:` or `data:`. */
const REDIRECT_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Returns the safe, origin-relative form of `url`, or `null` when the target
 * could leave the current origin.
 *
 * Root-relative targets are returned unchanged. Safe bare relatives are
 * normalized to a root-relative path, so `dashboard` becomes `/dashboard` and
 * `?q=1` becomes `/?q=1`; callers can forward them without prefixing first.
 */
const normalizeLocalRedirectTarget = (url: string): string | null => {
  if (typeof url !== "string") return null;
  // Empty and whitespace-only values are not destinations; surrounding
  // whitespace is rejected rather than trimmed so the target is unambiguous.
  if (url.trim() === "" || url !== url.trim()) return null;

  const decoded = decodeRedirectTarget(url);

  // Control characters, NUL, and backslashes can confuse URL parsers/browsers.
  if (UNSAFE_REDIRECT_CHARACTERS.test(decoded)) return null;

  // No scheme (javascript:, data:, http:, …) may survive decoding.
  if (REDIRECT_SCHEME.test(decoded)) return null;

  if (url.startsWith("/")) {
    // Protocol-relative (`//host`) and backslash-authority (`/\host`) forms.
    // A leading slash that only appears after decoding is an encoded-authority
    // form (`%2F%2Fhost`), handled below.
    return decoded.startsWith("//") ? null : url;
  }

  // Encoded-authority form: the leading slash was hidden behind an escape.
  if (decoded.startsWith("/")) return null;

  return `/${url}`;
};

/**
 * Returns `url` when it is an absolute `http:`/`https:` URL, or `null` for
 * protocol-relative, scheme, backslash, relative, or unparsable targets.
 */
const normalizeExternalRedirectTarget = (url: string): string | null => {
  if (typeof url !== "string") return null;
  if (url.trim() === "" || url !== url.trim()) return null;
  if (UNSAFE_REDIRECT_CHARACTERS.test(url)) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // Relative and protocol-relative targets have no absolute authority.
    return null;
  }

  return parsed.protocol === "http:" || parsed.protocol === "https:"
    ? url
    : null;
};

/**
 * Returns `true` when `url` is a safe origin-relative redirect target.
 *
 * Root-relative targets must not become an absolute, protocol-relative,
 * backslash, or scheme target after percent-decoding (up to three times,
 * covering double/triple-encoded authority tricks). Safe bare relatives
 * (`dashboard`, `?q=1`) are accepted and treated as normalized paths
 * (`/dashboard`, `/?q=1`), matching {@link res.redirect} and
 * {@link res.redirectLocal}. Off-origin destinations belong to
 * {@link res.redirectExternal}.
 *
 * @example
 * ```ts
 * isLocalRedirectTarget("/dashboard");        // true
 * isLocalRedirectTarget("dashboard");         // true (normalizes to /dashboard)
 * isLocalRedirectTarget("https://evil.test"); // false
 * isLocalRedirectTarget("//evil.test");       // false
 * isLocalRedirectTarget("/%2f%2fevil.test");  // false
 * ```
 *
 * @param url - Candidate redirect target.
 * @returns Whether the target stays on the current origin.
 */
export function isLocalRedirectTarget(url: string): boolean {
  return normalizeLocalRedirectTarget(url) !== null;
}

/** A satisfiable byte range, with `end` already clamped to the representation. */
interface ByteRange {
  start: number;
  end: number;
}

/**
 * Parses an RFC 9110 `Range` header for a representation of `fileSize` bytes.
 *
 * The unit is matched case-insensitively and must be `bytes`. A comma-separated
 * list is accepted; the first satisfiable entry is returned and every other
 * entry is ignored (rossa does not implement `multipart/byteranges`). Returns
 * `null` when the header is syntactically invalid or no entry is satisfiable.
 */
const parseByteRangeHeader = (
  header: string,
  fileSize: number,
): ByteRange | null => {
  const headerMatch = /^\s*([!#$%&'*+\-.^_`|~0-9A-Za-z]+)\s*=(.*)$/.exec(
    header,
  );
  if (!headerMatch) return null;
  if ((headerMatch[1] ?? "").toLowerCase() !== "bytes") return null;

  for (const rawEntry of (headerMatch[2] ?? "").split(",")) {
    const entry = rawEntry.trim();
    if (entry === "") continue;

    const entryMatch = /^(\d*)-(\d*)$/.exec(entry);
    if (!entryMatch) continue;

    const rawStart = entryMatch[1] ?? "";
    const rawEnd = entryMatch[2] ?? "";
    // `bytes=-` has neither a first nor a last position.
    if (rawStart === "" && rawEnd === "") continue;

    let start: number;
    let end: number;

    if (rawStart === "") {
      // Suffix range: `bytes=-N` requests the final N bytes.
      const suffixLength = Number(rawEnd);
      if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) continue;
      start = Math.max(fileSize - suffixLength, 0);
      end = fileSize - 1;
    } else {
      start = Number(rawStart);
      end = rawEnd === "" ? fileSize - 1 : Number(rawEnd);
    }

    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      start > end ||
      start >= fileSize
    ) {
      continue;
    }

    // RFC 9110: an end position beyond the representation is clamped to its last byte.
    return { start, end: Math.min(end, fileSize - 1) };
  }

  return null;
};

/**
 * Extracts the opaque quoted part of an entity tag, dropping any `W/` prefix so
 * comparisons are weak (RFC 9110 `weak` comparison).
 */
const opaqueEtag = (value: string): string | null => {
  const match = /^(?:W\/)?\s*(".*")\s*$/.exec(value.trim());
  return match?.[1] ?? null;
};

/** Weakly compares two entity tags. */
const weakEtagMatches = (candidate: string, current: string): boolean => {
  const left = opaqueEtag(candidate);
  const right = opaqueEtag(current);
  return left !== null && left === right;
};

/** Whether an `If-None-Match` value matches the current representation. */
const ifNoneMatchMatches = (header: string, currentEtag: string): boolean => {
  const value = header.trim();
  if (value === "*") return true;
  return value
    .split(",")
    .some((entry) => weakEtagMatches(entry, currentEtag));
};

/**
 * Evaluates `If-Range`: `true` means the requested range may be served, `false`
 * means the full representation must be sent instead. When the validator the
 * value refers to is unavailable, the range is allowed (the header is ignored).
 */
const ifRangeAllowsRange = (
  value: string,
  etag: string | undefined,
  lastModified: number | undefined,
): boolean => {
  const trimmed = value.trim();
  const looksLikeEtag = trimmed.startsWith('"') || trimmed.startsWith("W/");

  if (!looksLikeEtag) {
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && lastModified !== undefined) {
      return Math.floor(lastModified / 1000) <= Math.floor(parsed / 1000);
    }
  }

  if (looksLikeEtag && etag !== undefined) {
    return weakEtagMatches(trimmed, etag);
  }

  return true;
};

export interface RespoOptions {
  /** Compression encoding to apply to generated response bodies. */
  encoding?: ContentEncodingType;
}

export interface FileMeta {
  /**
   * Byte length of a raw `Uint8Array` body. Used only when it is a non-negative
   * safe integer equal to the buffer's length; otherwise the real length wins.
   */
  size?: number;
  /** MIME type of a raw `Uint8Array` body. */
  type?: string;
  /**
   * Enables byte range requests for raw `Uint8Array` bodies. Bun files always
   * support ranges.
   */
  ranges?: boolean;
  /** Entity tag emitted as `ETag` and used for conditional requests. */
  etag?: string;
  /** Last modification time in epoch milliseconds, emitted as `Last-Modified`. */
  lastModified?: number;
}

/** Builds HTTP responses while retaining status, headers, and encoding settings. */
export class PortableRes {
  private _code: number = 200;
  private _headers?: HeaderObject;
  private _cookies?: string[];
  private _encoding?: ContentEncodingType;
  private _configuredEncoding?: ContentEncodingType;
  /** Whether `_encoding` came from an explicit `res.encode()` call. */
  private _encodingExplicit = false;
  /** Whether the current `Content-Encoding` entry was written by the builder. */
  private _autoContentEncoding = false;

  /**
   * Creates a response builder for the current request.
   *
   * @param options - Optional response encoding settings.
   * @param req - The request context used by file serving and streaming helpers.
   * @param staticServer - Static file server used by {@link fileServer}.
   * @param server - Optional Bun server. Streaming helpers need it to disable
   * Bun's request timeout for the long-lived connection.
   */
  constructor(
    options: RespoOptions = {},
    public readonly req: PortableReq,
    private readonly staticServer?: FileServer,
    private readonly server?: ResponseHost,
    private readonly codec: ResponseCodec = identityCodec,
    private readonly markBufferedResponse: (response: Response) => Response = response => response,
    private readonly allowDetachedEvents = true,
  ) {
    if (options.encoding) {
      this._configuredEncoding = options.encoding;
      this._setEncoding(
        this.codec.negotiateCached(
          options.encoding,
          req.headers.get("accept-encoding"),
        ) ?? "none",
        false,
      );
    }
  }

  /**
   * Applies an encoding and records whether the builder or the caller owns the
   * `Content-Encoding` header, so an identity fallback can remove only the
   * automatic value.
   */
  private _setEncoding(
    type: ContentEncodingType,
    explicit: boolean,
  ): void {
    this._encoding = type;
    this._encodingExplicit = explicit;
    if (type !== "none") {
      (this._headers ??= {})["Content-Encoding"] = type;
      this._autoContentEncoding = true;
    } else {
      delete this._headers?.["Content-Encoding"];
      this._autoContentEncoding = false;
    }
  }

  /**
   * Merges `value` into the current `Vary` field case-insensitively, keeping
   * existing members and leaving a wildcard untouched.
   */
  private _mergeVary(value: string): void {
    const headers = (this._headers ??= {});
    const entry = findHeaderEntry(headers, "vary");
    if (!entry) {
      headers.Vary = value;
      return;
    }

    const existing = entry[1];
    if (existing.trim() === "*") {
      headers[entry[0]] = existing;
      return;
    }

    const values = existing
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      values.push(value);
    }
    headers[entry[0]] = values.join(", ");
  }

  /**
   * The encoding configured for this response (before per-request negotiation).
   */
  get configuredEncoding(): ContentEncodingType | undefined {
    return this._configuredEncoding ?? this._encoding;
  }

  /**
   * Sets the HTTP response status code.
   * * ### 1xx: Informational
   * - **101 (Switching Protocols):** Switching to WebSockets.
   * * ### 2xx: Success
   * - **200 (OK):** Request succeeded.
   * - **201 (Created):** Resource created (e.g., new database record).
   * - **202 (Accepted):** Request accepted but still processing (Async).
   * - **204 (No Content):** Success, but returning no body (e.g., OPTIONS/DELETE).
   * - **206 (Partial Content):** Range request success (Streaming).
   * * ### 3xx: Redirection
   * - **301 (Moved Permanently):** Permanent URL change.
   * - **302 (Found):** Temporary URL change.
   * - **304 (Not Modified):** Use the browser's cached version.
   * - **307/308:** Temporary/Permanent redirect (preserves POST data).
   * * ### 4xx: Client Errors
   * - **400 (Bad Request):** Invalid syntax or malformed data.
   * - **401 (Unauthorized):** Authentication is missing or invalid.
   * - **403 (Forbidden):** Authenticated but lacks permissions.
   * - **404 (Not Found):** Resource doesn't exist.
   * - **405 (Method Not Allowed):** e.g., POSTing to a GET-only route.
   * - **406 (Not Acceptable):** Requested format (Accept header) not supported.
   * - **408 (Request Timeout):** Client took too long to send data.
   * - **409 (Conflict):** State conflict (e.g., duplicate username).
   * - **410 (Gone):** Resource is permanently deleted.
   * - **413 (Payload Too Large):** Request body exceeds limits.
   * - **415 (Unsupported Media Type):** e.g., sending XML when API expects JSON.
   * - **416 (Range Not Satisfiable):** Invalid byte range requested.
   * - **422 (Unprocessable Entity):** Validation error (correct syntax, wrong data).
   * - **429 (Too Many Requests):** Rate limit exceeded.
   * * ### 5xx: Server Errors
   * - **500 (Internal Server Error):** General server crash.
   * - **501 (Not Implemented):** Server doesn't support the requested method.
   * - **502 (Bad Gateway):** Upstream server (proxy) sent an invalid response.
   * - **503 (Service Unavailable):** Server is overloaded or down for maintenance.
   * - **504 (Gateway Timeout):** Upstream server took too long to respond.
   * * @param code - The numeric HTTP status code.
   */
  status(code: number): this {
    this._code = code;
    return this;
  }

  /**
   * Sets the Content-Encoding header and internal state.
   */
  /**
   * Sets or clears the response content encoding.
   *
   * @param type - Encoding to use, or `"none"` to remove the encoding header.
   * @returns This response builder for chaining.
   */
  encode(type: ContentEncodingType): this {
    this._setEncoding(type, true);
    return this;
  }
  // ---  ---------------------------------------------------------------

  /**
   * Consumes the Head builder object.
   */
  /**
   * Adds or replaces response headers. `Vary` values are merged without
   * duplicates so callers can add negotiation dimensions incrementally.
   *
   * Header values are sanitized on write: CR, LF, NUL, other control
   * characters, and code points that `Headers` cannot serialize are removed so
   * a value derived from user input can never inject extra headers or poison
   * the response builder. Invalid header names are ignored.
   *
   * @param input - A header builder or a map of header names to values.
   * @returns This response builder for chaining.
   */
  header(input: Heder | HeaderObject): this {
    const headers = input instanceof Heder ? input.done : input;
    for (const [name, rawValue] of Object.entries(headers)) {
      if (!isHeaderName(name)) continue;
      const value = sanitizeHeaderValue(rawValue);
      const lowerName = name.toLowerCase();
      if (lowerName === "vary") {
        for (const item of value.split(",")) {
          const member = item.trim();
          if (member) this._mergeVary(member);
        }
        continue;
      }
      if (lowerName === "content-encoding") {
        // The caller now owns this field; an identity fallback must not strip it.
        this._autoContentEncoding = false;
      }
      (this._headers ??= {})[name] = value;
    }
    return this;
  }

  /**
   * Appends a cookie to the response.
   *
   * Each call adds one independent `Set-Cookie` header, so multiple cookies are
   * preserved and never merged into a single value. Serialization uses the same
   * builder as {@link Heder.cookie} and the resulting value is sanitized like
   * every other header, preventing CR/LF injection.
   *
   * ```ts
   * res.setCookie("csrf_token", token, { path: "/", httpOnly: false, sameSite: "Lax" });
   * ```
   *
   * @param name - Cookie name.
   * @param value - Cookie value; use `clearCookie` to expire one.
   * @param options - Flags and lifetime. `Path` defaults to `/`.
   * @returns This response builder for chaining.
   */
  setCookie(name: string, value: string, options: CookieOptions = {}): this {
    const resolved: CookieOptions = { path: "/", ...options };
    (this._cookies ??= []).push(
      sanitizeHeaderValue(serializeCookie(name, value, resolved)),
    );
    return this;
  }

  /**
   * Expires a cookie with `Max-Age=0` and an epoch `Expires` date.
   *
   * The `Path` and `Domain` (when supplied) must match the original cookie so
   * the browser removes the same entry.
   *
   * ```ts
   * res.clearCookie("csrf_token", { path: "/" });
   * ```
   *
   * @param name - Cookie name.
   * @param options - Flags matching the original cookie. `Path` defaults to `/`.
   * @returns This response builder for chaining.
   */
  clearCookie(name: string, options: CookieOptions = {}): this {
    return this.setCookie(name, "", {
      ...options,
      maxAge: 0,
      expires: new Date(0),
    });
  }

  /**
   * Builds the response header set, appending every queued `Set-Cookie`
   * separately so multiple cookies survive the trip to `Response#headers`.
   */
  private _buildHeaders(): Headers {
    const headers = new Headers(this._headers && safeHeaders(this._headers));
    if (this._cookies) {
      for (const cookie of this._cookies) {
        headers.append("Set-Cookie", cookie);
      }
    }
    return headers;
  }

  private _assemble(body: any, contentType: string): Response {
    const raw = this.codec.toUint8(body);

    // Representation selection can vary by encoding whenever the app opts in,
    // including identity responses that skipped compression. Recording it
    // before the fast-path check also keeps the sanitized assembly in use.
    const configured = this._configuredEncoding;
    if (configured && configured !== "none") {
      this._mergeVary("Accept-Encoding");
    }

    // Fast path: a provably identity body with no queued headers or cookies
    // produces exactly the same fields as the sanitized assembly below, so
    // the compressor result, sanitizer and `Headers` object can be skipped.
    // Any queued header (including a guard-set one) or cookie keeps the
    // sanitized path so its override, sanitization and ordering still apply.
    const identity = this._encoding === undefined || this._encoding === "none";
    if (
      identity &&
      !this._cookies?.length &&
      !hasHeaderEntries(this._headers)
    ) {
      return this.markBufferedResponse(
        new Response(raw as BodyInit, {
          status: this._code,
          headers: {
            "Content-Type": defaultContentType(contentType),
            "Content-Length": raw.length.toString(),
          },
        }),
      );
    }

    // Automatic negotiation yields to identity for small or non-textual
    // bodies when the request allows it. Explicit `res.encode()` always wins.
    let requested = this._encoding;
    if (requested && requested !== "none" && !this._encodingExplicit) {
      const declaredType =
        findHeaderEntry(this._headers, "content-type")?.[1] ?? contentType;
      if (
        raw.length < COMPRESSION_THRESHOLD ||
        !isCompressibleContentType(declaredType)
      ) {
        if (identityAllowed(this.req.headers.get("accept-encoding"))) {
          requested = undefined;
        }
      }
    }

    const { payload, encoding } = this.codec.handle(raw, requested);

    // The emitted coding follows the payload. A negotiated coding that was not
    // applied (threshold/type skip or compressor failure) must not survive,
    // while a caller-supplied `Content-Encoding` is left untouched.
    if (encoding) {
      (this._headers ??= {})["Content-Encoding"] = encoding;
      this._autoContentEncoding = true;
    } else if (this._autoContentEncoding) {
      delete this._headers?.["Content-Encoding"];
    }

    const headers = this._buildHeaders();
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", defaultContentType(contentType));
    }
    if (!headers.has("Content-Length")) {
      headers.set("Content-Length", payload.length.toString());
    }

    return this.markBufferedResponse(new Response(payload as BodyInit, {
      status: this._code,
      headers,
    }));
  }

  /**
   * Creates a response with no body using the supplied status or current status.
   *
   * @param status - Optional status code for this response.
   */
  null(status: number = this._code): Response {
    return new Response(null, {
      status,
      headers: this._buildHeaders(),
    });
  }

  /** Builds a streaming response without buffering or applying a codec. */
  stream(body: ReadableStream<Uint8Array>): Response {
    const headers = this._buildHeaders();
    if (this._autoContentEncoding) headers.delete("Content-Encoding");
    return new Response(body, { status: this._code, headers });
  }

  /** Serializes a value as JSON and returns an `application/json` response. */
  json(data: Record<string, any>): Response {
    return this._assemble(data, "application/json");
  }

  /** Returns an HTML response with a UTF-8 content type. */
  html(body: string): Response {
    return this._assemble(body, "text/html");
  }

  /** Returns a plain text response with a UTF-8 content type. */
  text(body: string = ""): Response {
    return this._assemble(body, "text/plain");
  }
  /**
   * Standardized Error Response.
   * Automatically sets the status code and returns a JSON error structure.
   * * ### Common Error Codes:
   * - **400 (Bad Request):** The server cannot process the request due to client error (e.g., malformed syntax).
   * - **401 (Unauthorized):** Authentication is required and has failed or has not yet been provided.
   * - **403 (Forbidden):** The server understood the request but refuses to authorize it.
   * - **404 (Not Found):** The requested resource could not be found.
   * - **405 (Method Not Allowed):** The request method is known by the server but has been disabled.
   * - **409 (Conflict):** Request conflicts with current state (e.g., duplicate entry).
   * - **413 (Payload Too Large):** The request entity is larger than limits defined by server.
   * - **415 (Unsupported Media Type):** The media format of the requested data is not supported.
   * - **422 (Unprocessable Entity):** Valid syntax but contains semantic errors (e.g., validation failed).
   * - **429 (Too Many Requests):** The user has sent too many requests in a given amount of time.
   * - **500 (Internal Server Error):** A generic error message, given when an unexpected condition was encountered.
   * - **503 (Service Unavailable):** The server is currently unable to handle the request (overloaded or down).
   * @param code - The numeric HTTP error status code.
   * @param message - A human-readable explanation of the error.
   * @param details - Optional object or array containing specific error details (e.g., field-level validation).
   */
  error(code: number, message: string | Record<string, any>): Response {
    this._code = code;

    let _message = "";
    let _type = "text/plain";
    if (isRecord(message)) {
      _message = JSON.stringify(message);
      _type = "application/json";
    } else {
      _message = String(message);
    }

    return this._assemble(_message, _type);
    // return sendError({ code, message, headers: this._headers }, details);
  }

  /**
   * Standardized Success Response.
   * Automatically sets the status code and returns a JSON success structure.
   * * ### Common Success Codes:
   * - **200 (OK):** The request was successful and the payload is returned in the response body.
   * - **201 (Created):** The request succeeded and a new resource was created (e.g., successful insert or register).
   * - **202 (Accepted):** The request was received but has not yet been acted upon (e.g., background job started).
   * - **204 (No Content):** The request succeeded but there is no payload to return (e.g., successful delete).
   * * @param code - The numeric HTTP success status code (defaults to 200).
   * @param data - Optional primary payload or resource data returned to the client.
   * @param message - Optional human-readable confirmation message.
   */
  success(code: number = 200, data?: any, message?: string): Response {
    this._code = code;
    return this.json({
      success: true,
      ...(message && { message }),
      ...(data !== undefined && { data }),
    });
  }

  /**
   * Builds the rejection response for an invalid redirect target: `400` with
   * `{"success":false,"error":"Invalid redirect target"}` and no `Location`.
   */
  private _invalidRedirect(): Response {
    const headers = this._headers;
    if (headers) {
      for (const name of Object.keys(headers)) {
        if (name.toLowerCase() === "location") delete headers[name];
      }
    }
    return this.error(400, {
      success: false,
      error: "Invalid redirect target",
    });
  }

  /** Emits an empty redirect with a sanitized `Location` value. */
  private _redirectTo(target: string, status: number): Response {
    const headers = this._buildHeaders();
    headers.set("Location", sanitizeHeaderValue(target));
    return new Response(null, {
      status,
      headers,
    });
  }

  /**
   * Creates an empty redirect response to a safe origin-relative target.
   *
   * Safe by default: the target is validated with the same rules as
   * {@link isLocalRedirectTarget}. Absolute (`https://evil.test`),
   * protocol-relative (`//evil.test`), backslash, scheme (`javascript:`,
   * `data:`), and encoded-authority (`/%2f%2fevil.test`) targets are rejected
   * with `400` and the JSON body
   * `{"success":false,"error":"Invalid redirect target"}`; no `Location`
   * header is emitted.
   *
   * Plain paths are emitted unchanged (`/account?id=1&tab=prefs`), and safe
   * bare relatives are normalized (`dashboard` → `/dashboard`,
   * `?q=1` → `/?q=1`), so untrusted input cannot redirect off-origin. Use
   * {@link redirectExternal} for a deliberate off-origin hop such as an OAuth
   * authorize URL. CR/LF/NUL and other control characters are removed from the
   * emitted `Location` value so it cannot inject additional headers.
   *
   * @param url - Origin-relative destination, for example `/dashboard`.
   * @param status - Redirect status code; defaults to `302` (also accepts
   * `301`, `303`, `307`, `308`).
   * @returns A redirect response or a `400` JSON error response.
   *
   * @example
   * ```ts
   * return res.redirect(String(req.query.next ?? "/"));
   * ```
   */
  redirect(url: string, status: number = 302): Response {
    const target = normalizeLocalRedirectTarget(url);
    if (target === null) return this._invalidRedirect();
    return this._redirectTo(target, status);
  }

  /**
   * Redirects to an explicit absolute `http:`/`https:` URL (external escape
   * hatch for OAuth-style flows).
   *
   * This is the only method that emits an off-origin `Location`, and only when
   * the target parses as an absolute `http:` or `https:` URL. Protocol-relative
   * (`//evil.test`), scheme (`javascript:`, `data:`), backslash, and relative
   * targets are rejected with `400` and the JSON body
   * `{"success":false,"error":"Invalid redirect target"}`; no `Location` header
   * is emitted. Accepted URLs are passed through as-is (no normalization);
   * control characters are stripped before the header is written.
   *
   * @param url - Absolute `http:`/`https:` destination.
   * @param status - Redirect status code; defaults to `302`.
   * @returns A redirect response or a `400` JSON error response.
   *
   * @example
   * ```ts
   * return res.redirectExternal(
   *   "https://accounts.example.com/oauth/authorize?client_id=app",
   * );
   * ```
   */
  redirectExternal(url: string, status: number = 302): Response {
    const target = normalizeExternalRedirectTarget(url);
    if (target === null) return this._invalidRedirect();
    return this._redirectTo(target, status);
  }

  /**
   * Redirects only to a safe origin-relative target.
   *
   * Kept for callers written against `0.1.3`; it is an alias of
   * {@link redirect}, which now applies the same validation by default.
   *
   * @param url - Origin-relative destination, for example `/dashboard`.
   * @param status - Redirect status code; defaults to `302`.
   * @returns A redirect response or a `400` JSON error response.
   */
  redirectLocal(url: string, status: number = 302): Response {
    return this.redirect(url, status);
  }

  /**
   * use fileserver to serve the file securely.
   */
  /** Serves the current request through the configured secure static file server. */
  async fileServer() {
    // ---  ---------------------------------------------------------------
    return this.staticServer ? this.staticServer.serve(this.req, this) : new Response(null, { status: 404 });
  }

  /**
   * Sends a Bun file or byte array, with optional metadata and extra headers.
   *
   * Bun files always support byte ranges; raw byte arrays do so only when
   * `meta.ranges` is `true`. Range responses (`206`) are always sent
   * uncompressed (identity) and carry no `Content-Encoding`, even when the
   * response negotiated a compression encoding. The `Range` header may contain
   * a comma-separated list, but rossa serves only the first satisfiable entry as
   * a single `206` response; it does not implement `multipart/byteranges`. A
   * `Range` header with no satisfiable entry (including any range against an
   * empty representation) returns `416`.
   *
   * When `meta.etag`/`meta.lastModified` are supplied they are emitted as
   * validators and evaluated for conditional GETs before any range handling:
   * a matching `If-None-Match` (or `If-Modified-Since` without an
   * `If-None-Match` decision) returns `304`. `If-Range` is honored against
   * either validator; when the referenced validator is unavailable, `If-Range`
   * is ignored and the range is served. When the response body depends on
   * `Accept-Encoding`, full responses carry `Vary: Accept-Encoding`; `206`
   * slices are fixed and do not add it. A missing Bun file returns a
   * `404` JSON error envelope.
   *
   * @param file - File handle or bytes to send.
   * @param meta - Type, size, range, and validator metadata.
   * @param extraHeaders - Additional headers to apply before sending.
   */
  async file(
    file: PortableFile | Uint8Array,
    meta?: FileMeta,
    extraHeaders?: Heder | HeaderObject,
  ): Promise<Response> {
    if (extraHeaders) this.header(extraHeaders);

    const isBunFile = "slice" in file && "type" in file;

    // 1. Check if the BunFile actually exists on disk
    if (isBunFile && !(await (file as PortableFile).exists())) {
      return this.error(404, { success: false, error: "File Not Found" });
    }

    // B5: a caller-supplied buffer size is honored only when it matches the
    // actual body, so a negative or stale value can never reach Content-Length.
    const metaSize = meta?.size;
    const fileSize = isBunFile
      ? file.size
      : typeof metaSize === "number" &&
          Number.isSafeInteger(metaSize) &&
          metaSize >= 0 &&
          metaSize === file.length
        ? metaSize
        : file.length;
    const fileType = isBunFile
      ? file.type
      : (meta?.type ?? "application/octet-stream");

    const supportsRanges = isBunFile || meta?.ranges === true;

    const baseHeaders = this._buildHeaders();
    if (!baseHeaders.has("Content-Type")) {
      baseHeaders.set("Content-Type", fileType);
    }
    if (!baseHeaders.has("Accept-Ranges")) {
      baseHeaders.set("Accept-Ranges", supportsRanges ? "bytes" : "none");
    }

    // F2: emit validators when the caller supplies them, never clobbering a
    // header explicitly set through `res.header()`.
    if (meta?.etag !== undefined && !baseHeaders.has("ETag")) {
      baseHeaders.set("ETag", meta.etag);
    }
    if (meta?.lastModified !== undefined && !baseHeaders.has("Last-Modified")) {
      baseHeaders.set("Last-Modified", new Date(meta.lastModified).toUTCString());
    }

    const currentEtag = baseHeaders.get("ETag") ?? undefined;
    const lastModified = meta?.lastModified;
    const negotiatedEncoding = this._configuredEncoding ?? this._encoding;

    // F2: conditional GETs are evaluated before range handling, so a matching
    // validator wins even when the request also asks for a byte range.
    const ifNoneMatch = this.req.headers.get("if-none-match");
    if (
      ifNoneMatch !== null &&
      currentEtag !== undefined &&
      ifNoneMatchMatches(ifNoneMatch, currentEtag)
    ) {
      const notModifiedHeaders = new Headers(baseHeaders);
      if (negotiatedEncoding && negotiatedEncoding !== "none") {
        mergeVaryHeader(notModifiedHeaders, "Accept-Encoding");
      }
      return new Response(null, { status: 304, headers: notModifiedHeaders });
    }

    const ifModifiedSince = this.req.headers.get("if-modified-since");
    const haveIfNoneMatchDecision =
      ifNoneMatch !== null && currentEtag !== undefined;
    if (
      !haveIfNoneMatchDecision &&
      ifModifiedSince !== null &&
      lastModified !== undefined
    ) {
      const since = Date.parse(ifModifiedSince);
      if (
        Number.isFinite(since) &&
        Math.floor(lastModified / 1000) <= Math.floor(since / 1000)
      ) {
        const notModifiedHeaders = new Headers(baseHeaders);
        if (negotiatedEncoding && negotiatedEncoding !== "none") {
          mergeVaryHeader(notModifiedHeaders, "Accept-Encoding");
        }
        return new Response(null, { status: 304, headers: notModifiedHeaders });
      }
    }

    const rangeHeader = supportsRanges
      ? this.req.headers.get("range")
      : null;

    if (rangeHeader !== null && rangeHeader.trim() !== "") {
      const ifRange = this.req.headers.get("if-range");
      const rangeAllowed =
        ifRange === null ||
        ifRangeAllowsRange(ifRange, currentEtag, lastModified);

      if (rangeAllowed) {
        const range = parseByteRangeHeader(rangeHeader, fileSize);

        // B2/F5: the 416 reuses the representation headers prepared above so
        // Content-Type, Accept-Ranges, and caller headers are preserved.
        if (!range) {
          const headers416 = new Headers(baseHeaders);
          headers416.set("Content-Range", `bytes */${fileSize}`);
          return new Response(null, { status: 416, headers: headers416 });
        }

        // B1: the slice is identity-encoded, so no Content-Encoding may be
        // advertised even when the full response would have negotiated one.
        const rangeHeaders = new Headers(baseHeaders);
        rangeHeaders.delete("Content-Encoding");
        rangeHeaders.set(
          "Content-Range",
          `bytes ${range.start}-${range.end}/${fileSize}`,
        );
        rangeHeaders.set(
          "Content-Length",
          (range.end - range.start + 1).toString(),
        );

        const body = isBunFile
          ? (file as PortableFile).slice(range.start, range.end + 1)
          : (file as Uint8Array).slice(range.start, range.end + 1);

        return new Response(body, {
          status: 206,
          headers: rangeHeaders,
        });
      }
    }

    // --- Standard Request (also the If-Range mismatch fallback) ---
    let body: BodyInit = file as BodyInit;
    const finalHeaders = new Headers(baseHeaders);

    if (this._encoding && this._encoding !== "none") {
      try {
        // 2. Safely await arrayBuffer to catch permission/read errors
        const fileBuffer = isBunFile
          ? new Uint8Array(await (file as PortableFile).arrayBuffer())
          : (file as Uint8Array);

        const { payload, encoding: enc } = this.codec.handle(
          fileBuffer,
          this._encoding,
        );

        body = payload as BodyInit;
        if (enc) finalHeaders.set("Content-Encoding", enc);
        else finalHeaders.delete("Content-Encoding");
        finalHeaders.set("Content-Length", payload.length.toString());
      } catch (error) {
        return this.error(500, "Error reading file");
      }
    } else {
      finalHeaders.set("Content-Length", fileSize.toString());
    }

    // B6: the full body depends on Accept-Encoding whenever compression is
    // configured, even if negotiation chose identity for this request.
    if (negotiatedEncoding && negotiatedEncoding !== "none") {
      mergeVaryHeader(finalHeaders, "Accept-Encoding");
    }

    return new Response(body, {
      status: this._code,
      headers: finalHeaders,
    });
  }

  /**
   * Builds the headers shared by every SSE response. SSE bodies are streamed
   * uncompressed, so a negotiated `Content-Encoding` (for example `br` from the
   * request's `Accept-Encoding`) is deliberately removed: advertising an
   * encoding the stream does not use makes browsers and Bun `fetch` fail to
   * decode the frames.
   */
  private _eventHeaders(accelBuffering = true): Headers {
    const headers = this._buildHeaders();
    headers.delete("Content-Encoding");
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "text/event-stream");
    }
    if (!headers.has("Cache-Control")) {
      headers.set("Cache-Control", "no-cache");
    }
    if (!headers.has("Connection")) {
      headers.set("Connection", "keep-alive");
    }
    if (accelBuffering && !headers.has("X-Accel-Buffering")) {
      headers.set("X-Accel-Buffering", "no");
    }
    return headers;
  }

  /**
   * Returns Server-Sent Events (SSE) response helpers.
   *
   * SSE keeps an HTTP response open so the server can push events to a client.
   * Use the returned helper that best fits the producer:
   *
   * - `asyncStream` consumes an async generator and emits each yielded value as
   *   a `data:` message. Objects are JSON-encoded; other values are stringified.
   * - `eStream` calls a push function on an interval and supports SSE `id`,
   *   `event`, `retry`, and end-of-stream fields in its returned payload.
   * - `readableStream` gives a producer the stream controller for fully manual
   *   framing and lifecycle control.
   *
   * Each helper returns a `text/event-stream` response and disables Bun's
   * request timeout for the current request. SSE frames are always sent
   * uncompressed: `Content-Encoding` is omitted even when the client advertises
   * `gzip`/`br`, so `EventSource` and `fetch` can decode the stream without a
   * header override. Portable responses do not require a Bun server; the Bun builder retains
   * its detached-response behavior.
   * Consumers can listen in browsers with `EventSource`; SSE is one-way, from
   * server to client. Use WebSockets when clients also need to send live data.
   */
  get event() {
    const disableTimeout = () => {
      // Prevents Bun from dropping long-lived connections
      this.server?.timeout(this.req.request, 0);
    };

    return {
      /**
       * Creates an SSE stream from an async generator.
       *
       * Every yielded value becomes one `data: ...` message followed by a blank
       * line. Objects are JSON-encoded; primitives are converted to strings.
       * Returning from the generator closes the stream. If the client
       * disconnects, the generator's `return()` method is called when present.
       *
       * @param generator - Factory that returns the async iterable of messages.
       * @param options - Set `accelBuffering` to false to omit the default proxy hint.
       * @returns An SSE response. The detached Bun builder returns `500`.
       *
       * @example
       * ```ts
       * return res.event.asyncStream(async function* () {
       *   yield { status: "connected" };
       *   while (true) {
       *     yield { time: new Date().toISOString() };
       *     await new Promise((resolve) => setTimeout(resolve, 1000));
       *   }
       * });
       * ```
       */
      asyncStream: (
        generator: () => AsyncGenerator<any, void, unknown>,
        options: { accelBuffering?: boolean } = {},
      ): Response => {
        if (!this.server && !this.allowDetachedEvents) return this.null(500);
        disableTimeout();

        const iter = generator();
        const encoder = new TextEncoder();
        let cancelled = false;
        const stream = new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              const result = await iter.next();
              if (cancelled) return;
              if (result.done) {
                controller.close();
              } else {
                const payload = typeof result.value === "object"
                  ? JSON.stringify(result.value) : String(result.value);
                controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
              }
            } catch (error) {
              if (!cancelled) controller.error(error);
            }
          },
          cancel() {
            cancelled = true;
            // Do not wait for an outstanding generator await to finish.
            void Promise.resolve(iter.return?.()).catch(() => {});
          },
        });

        return new Response(stream, {
          headers: this._eventHeaders(options.accelBuffering),
        });
      },

      /**
       * Creates an interval-driven SSE stream.
       *
       * The callback returns a payload containing `data` and optional SSE
       * metadata (`id`, `event`, `retry`), an `end` flag, or an `fn` callback
       * whose result is passed to the next invocation. The interval is clamped
       * to at least one second. Setting `end: true` closes the stream before
       * emitting that callback's payload. On client disconnect, the interval
       * is cleared and `onCancel` is invoked.
       *
       * @param push - Produces the next event payload, optionally using the
       * previous `fn` result.
       * @param options - Interval, disconnect callback, and proxy hint opt-out.
       * @returns An SSE response. The detached Bun builder returns `500`.
       *
       * @example
       * ```ts
       * return res.event.eStream(
       *   () => ({ event: "heartbeat", data: { time: Date.now() } }),
       *   { interval: 5000 },
       * );
       * ```
       */
      eStream: (
        push: StreamPushFn,
        {
          interval = 2000,
          onCancel,
          accelBuffering,
        }: { interval?: number; onCancel?: () => void; accelBuffering?: boolean } = {},
      ): Response => {
        if (!this.server && !this.allowDetachedEvents) return this.null(500);
        disableTimeout();

        const ES = new eStream();
        const stream = new ReadableStream({
          async start(controller) {
            await ES.push(controller, push, interval);
          },
          cancel() {
            ES.close();
            onCancel?.();
          },
        });

        return new Response(stream, {
          headers: this._eventHeaders(accelBuffering),
        });
      },

      /**
       * Creates an SSE response with direct control over its stream controller.
       *
       * The producer is responsible for writing valid SSE frames (for example,
       * `data: hello\\n\\n`) and closing or erroring the controller when done.
       * `onCancel` runs if the client cancels or disconnects.
       *
       * @param producer - Writes to the response stream using its controller.
       * @param onCancel - Optional cleanup callback for client cancellation.
       * @param options - Set `accelBuffering` to false to omit the default proxy hint.
       * @returns An SSE response. The detached Bun builder returns `500`.
       */
      readableStream: (
        producer: (
          controller: ReadableStreamDefaultController<any>,
        ) => void | Promise<void>,
        onCancel?: () => void,
        options: { accelBuffering?: boolean } = {},
      ): Response => {
        if (!this.server && !this.allowDetachedEvents) return this.null(500);
        disableTimeout();

        const stream = new ReadableStream({
          async start(controller) {
            const encoder = new TextEncoder();
            const compatibleController = new Proxy(controller, {
              get(target, property) {
                if (property === "enqueue") return (chunk: unknown) =>
                  target.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
                const value = Reflect.get(target, property, target);
                return typeof value === "function" ? value.bind(target) : value;
              },
            });
            await producer(compatibleController);
          },
          cancel() {
            onCancel?.();
          },
        });

        return new Response(stream, {
          headers: this._eventHeaders(options.accelBuffering),
        });
      },
    };
  }
}
