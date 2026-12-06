import { DEFAULT_FILE_EXTENSIONS, isFile } from "@/core/static-server";
import {
  DEFAULT_MAX_SIZE,
  cachedBodyBytes,
  readBodyWithinLimit,
} from "@/guard/shared/body-cap.util";
import { toRoutePath } from "@/router/route-path";
import type { Server, SocketAddress } from "bun";
import { resolveClientIP, type TrustProxyPolicy } from "./client-ip";

//

export const fileExtensions = DEFAULT_FILE_EXTENSIONS;

/** Options accepted by {@link req.autoBody}. */
export interface AutoBodyOptions {
  /**
   * Maximum accepted request-body size in bytes.
   *
   * @default 1048576 (1 MiB, the shared `DEFAULT_MAX_SIZE`)
   */
  maxSize?: number;
}

/** Content-type-aware body selected by {@link req.autoBody}. */
export interface AutoBodyResult<T = unknown> {
  /**
   * Parsed body: an object/array for JSON, `FormData` for form content types,
   * or the raw string for anything else. `null` when the request had no body.
   */
  body: T | string | null;
  /** How the body was interpreted. */
  parsedWith: "json" | "form" | "text" | "empty";
}

/** Optional byte cap for direct raw body readers. */
export interface RawBodyOptions {
  /** Maximum accepted request-body size in bytes. Omit for legacy unbounded behavior. */
  maxSize?: number;
}

function resolveRawBodyLimit(options?: RawBodyOptions): number | undefined {
  if (options?.maxSize === undefined) return undefined;
  if (!Number.isSafeInteger(options.maxSize) || options.maxSize <= 0) {
    throw new RangeError("maxSize must be a positive safe integer");
  }
  return options.maxSize;
}

function rawBodyTooLarge(maxSize: number): Error {
  return new RequestBodyTooLargeError(maxSize);
}

/** Internal signal used by body-consuming guards to distinguish a cap breach. */
export class RequestBodyTooLargeError extends Error {
  constructor(readonly maxSize: number) {
    super(`Request body exceeds maximum size of ${maxSize} bytes`);
    this.name = "RequestBodyTooLargeError";
  }
}

// ---  ---------------------------------------------------------------

export class req {
  public params: Record<string, string> = {};
  /** Stable route identity captured before global guards run. */
  public readonly routePath: string;

  private _url?: URL;
  private _query?: Record<string, string>;
  private _cookies?: Map<string, string>;
  private _formData?: FormData;
  private _json?: any;
  private _txt?: string;
  private _autoBody?: AutoBodyResult<any>;

  constructor(
    public readonly request: Request,
    public readonly server?: Server<unknown>,
    private readonly fileDetector: (path: string) => boolean = isFile,
    peer?: SocketAddress | null,
    trustProxy?: TrustProxyPolicy,
  ) {
    this.peerIP = peer === undefined ? server?.requestIP(request) ?? null : peer;
    this.clientIP = resolveClientIP(this.peerIP, request.headers.get("x-forwarded-for"), trustProxy);
    this.routePath = toRoutePath(this.url.pathname);
  }

  // --- ASYNC BODY CONSUMERS (Cached & Stream-Safe) ---

  /**
   * Caches the raw text. Pass `{ maxSize }` to cap the bytes read; omitting it
   * preserves the legacy unbounded read. A cached string is checked by UTF-8
   * byte size without rereading its already-consumed stream.
   * By resolving text first, we prevent Bun's "body stream already locked" error
   * if you attempt to read .text() and .json() in the same request lifecycle.
   */
  async text(options?: RawBodyOptions): Promise<string> {
    const maxSize = resolveRawBodyLimit(options);
    if (this._txt !== undefined) {
      if (maxSize !== undefined && new TextEncoder().encode(this._txt).byteLength > maxSize) {
        throw rawBodyTooLarge(maxSize);
      }
      return this._txt;
    }
    if (maxSize !== undefined) {
      const bytes = await readBodyWithinLimit(this.request, maxSize);
      if (bytes instanceof Response) throw rawBodyTooLarge(maxSize);
      this._txt = new TextDecoder().decode(bytes);
      return this._txt;
    }
    try {
      const bytes = await readBodyWithinLimit(this.request, Number.MAX_SAFE_INTEGER);
      if (bytes instanceof Response) return (this._txt = "");
      return (this._txt = new TextDecoder().decode(bytes));
    } catch {
      return (this._txt = "");
    }
  }

  /**
   * Parses JSON from the cached text to prevent stream locks. An optional
   * `{ maxSize }` is enforced while reading or against cached text.
   */
  async json<T = unknown>(options?: RawBodyOptions): Promise<T> {
    const maxSize = resolveRawBodyLimit(options);
    if (this._json !== undefined) {
      if (maxSize !== undefined) await this.text(options);
      return this._json;
    }
    const rawText = await this.text(options);
    try {
      this._json = rawText ? JSON.parse(rawText) : {};
      return this._json;
    } catch {
      return (this._json = {} as T);
    }
  }

  /**
   * Parses FormData. Cannot be mixed with .text() or .json() for multipart binary uploads.
   * An optional `{ maxSize }` caps bytes while this helper owns the stream.
   * Existing FormData is reused because its original wire byte size cannot be
   * recovered after parsing.
   */
  async form(options?: RawBodyOptions): Promise<FormData> {
    const maxSize = resolveRawBodyLimit(options);
    if (!this.isForm) return new FormData();
    // FormData contains parsed values only; the original wire size cannot be
    // reconstructed after another consumer has parsed the stream.
    if (this._formData !== undefined) return this._formData;
    if (this._txt !== undefined) {
      if (
        maxSize !== undefined &&
        new TextEncoder().encode(this._txt).byteLength > maxSize
      ) {
        throw rawBodyTooLarge(maxSize);
      }
      // The raw helper has already consumed the stream. Preserve the legacy
      // empty fallback rather than attempting a second read.
      return (this._formData = new FormData());
    }
    try {
      const bytes = await readBodyWithinLimit(this.request, maxSize ?? Number.MAX_SAFE_INTEGER);
      if (bytes instanceof Response) {
        if (maxSize !== undefined) throw rawBodyTooLarge(maxSize);
        return (this._formData = new FormData());
      }
      this._txt = new TextDecoder().decode(bytes);
      return (this._formData = await new Response(bytes, {
        headers: { "content-type": this.headers.get("content-type") ?? "" },
      }).formData().catch(() => new FormData()));
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) throw error;
      return (this._formData = new FormData());
    }
  }

  /**
   * Reads the request body using its `Content-Type`.
   *
   * - `application/json` (and `+json`) is parsed with `JSON.parse`; malformed
   *   JSON falls back to the raw text instead of throwing.
   * - Form content types return the cached `FormData`.
   * - Everything else returns the raw text.
   * - An empty body returns `body: null` and `parsedWith: "empty"`.
   *
   * The result is cached like {@link req.text}, so repeated calls do not re-read
   * the stream, and bodies larger than 1 MiB are rejected with an error instead
   * of being parsed. This makes it safe for lenient endpoints that accept
   * either JSON or form input:
   *
   * ```ts
   * const { body, parsedWith } = await req.autoBody();
   * ```
   *
   * @param options - Optional body-size cap.
   * @returns The selected body and how it was interpreted.
   */
  async autoBody<T = unknown>(
    options: AutoBodyOptions = {},
  ): Promise<AutoBodyResult<T>> {
    const maxSize =
      typeof options.maxSize === "number" && options.maxSize > 0
        ? options.maxSize
        : DEFAULT_MAX_SIZE;

    if (this._autoBody !== undefined) {
      // The source stream is already consumed, but decoded text can still be
      // checked against a stricter later cap without attempting another read.
      // As with other cached-text paths, this cannot reconstruct original wire
      // bytes for invalid UTF-8 or a previously parsed FormData body.
      if (this._txt !== undefined) {
        const cachedBytes = new TextEncoder().encode(this._txt).byteLength;
        if (cachedBytes > maxSize) {
          throw new Error(
            `Payload exceeded maximum allowed size of ${maxSize / 1024} KB`,
          );
        }
      }
      return this._autoBody as AutoBodyResult<T>;
    }

    const declaredLength = this.headers.get("content-length");
    if (declaredLength !== null) {
      if (!/^\d+$/.test(declaredLength)) {
        throw new Error("Invalid Content-Length header");
      }
      if (Number(declaredLength) > maxSize) {
        throw new Error(
          `Payload exceeded maximum allowed size of ${maxSize / 1024} KB`,
        );
      }
    }

    const contentType = (this.headers.get("content-type") ?? "")
      .split(";", 1)[0]!
      .trim()
      .toLowerCase();

    let result: AutoBodyResult<any>;
    let bodyBytes: Uint8Array<ArrayBuffer>;
    let raw: string;
    if (this.isForm && this._formData !== undefined) {
      // A raw form helper may already have consumed and parsed the body. Reuse
      // its cache; the original wire byte count is no longer available here.
      const form = this._formData;
      const firstEntry = form.entries().next();
      result = firstEntry.done
        ? { body: null, parsedWith: "empty" }
        : { body: form, parsedWith: "form" };
      this._autoBody = result;
      return result as AutoBodyResult<T>;
    } else if (this._txt !== undefined) {
      // Preserve helper ordering without re-reading an already consumed stream.
      const exact = cachedBodyBytes(this.request);
      raw = this._txt;
      bodyBytes = exact ?? new TextEncoder().encode(raw);
      if (bodyBytes.byteLength > maxSize) {
        throw new Error(
          `Payload exceeded maximum allowed size of ${maxSize / 1024} KB`,
        );
      }
    } else {
      const boundedBytes = await readBodyWithinLimit(this.request, maxSize);
      if (boundedBytes instanceof Response) {
        throw new Error(
          `Payload exceeded maximum allowed size of ${maxSize / 1024} KB`,
        );
      }
      bodyBytes = boundedBytes;
      raw = new TextDecoder().decode(bodyBytes);
      this._txt = raw;
    }

    if (this.isForm) {
      const form = await new Response(bodyBytes, {
        headers: { "content-type": this.headers.get("content-type") ?? "" },
      }).formData().catch(() => new FormData());
      this._formData = form;
      const firstEntry = form.entries().next();

      result = firstEntry.done
        ? { body: null, parsedWith: "empty" }
        : { body: form, parsedWith: "form" };
    } else {
      if (raw.length === 0) {
        result = { body: null, parsedWith: "empty" };
      } else if (
        contentType === "application/json" ||
        contentType.endsWith("+json")
      ) {
        try {
          result = { body: JSON.parse(raw), parsedWith: "json" };
        } catch {
          // Malformed JSON is reported as text rather than rejected.
          result = { body: raw, parsedWith: "text" };
        }
      } else {
        result = { body: raw, parsedWith: "text" };
      }
    }

    this._autoBody = result;
    return result as AutoBodyResult<T>;
  }

  // --- LAZY GETTERS (Computed Once & Cached) ---

  get url(): URL {
    return (this._url ??= new URL(this.request.url));
  }

  get query(): Record<string, string> {
    if (this._query) return this._query;
    // Converts URLSearchParams directly into a clean key-value object
    this._query = Object.fromEntries(this.url.searchParams.entries());
    return this._query;
  }

  get cookies() {
    if (!this._cookies) {
      const raw = this.request.headers.get("cookie");
      this._cookies = new Map();
      if (raw) {
        raw.split(";").forEach((pair) => {
          const [key, ...val] = pair.trim().split("=");
          this._cookies!.set(key!, val.join("="));
        });
      }
    }
    return this._cookies;
  }

  get auth(): string | undefined {
    const header = this.request.headers.get("authorization");
    if (!header?.startsWith("Bearer ")) return undefined;
    return header.substring(7);
  }

  // --- PROXIES & UTILITIES ---

  get method(): string {
    return this.request.method.toUpperCase();
  }

  get headers(): Headers {
    return this.request.headers;
  }

  /**
   * Helper to grab a specific header safely.
   */
  header(key: string): string | null {
    return this.request.headers.get(key);
  }

  /** Observed transport peer, or the explicitly simulated test peer. */
  readonly peerIP: SocketAddress | null;
  private readonly clientIP: SocketAddress | null;

  /** Effective address; port remains the observed transport peer port. */
  get ip(): SocketAddress | null {
    return this.clientIP;
  }

  get path(): string {
    return this.url.pathname;
  }

  // --- STATE BOOLEANS ---

  get isForm(): boolean {
    const ct = this.request.headers.get("content-type");
    return (
      !!ct &&
      (ct.includes("multipart/form-data") ||
        ct.includes("application/x-www-form-urlencoded"))
    );
  }

  get isWSS(): boolean {
    return this.request.headers.get("upgrade")?.toLowerCase() === "websocket";
  }

  get isEventStream(): boolean {
    if (this.request.method.toUpperCase() !== "GET") return false;

    const accept = this.request.headers.get("accept");
    if (!accept || accept === "*/*") return false;

    return accept
      .split(",")
      .some((range) => {
        const [mediaType, ...parameters] = range.trim().split(";");
        if (mediaType?.trim().toLowerCase() !== "text/event-stream")
          return false;

        for (const parameter of parameters) {
          const match = parameter
            .trim()
            .match(/^q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)$/i);
          if (match && Number(match[1]) === 0) return false;
        }
        return true;
      });
  }

  /**
   * Infers if the route is a static file by checking for an extension in the last URL segment.
   */
  get isFile(): boolean {
    return this.fileDetector(this.path);
  }

  // --- ACTIONS ---

  async getAuthCredentials() {
    const formData = this.isForm ? await this.form() : null;
    return {
      sid: this.cookies.get("session") ?? "",
      jwt: this.auth ?? "",
      refresh: formData?.get("refresh_token")?.toString() ?? "",
    };
  }

  upgrade<T = any>(data: T = {} as T): boolean {
    return this.server?.upgrade(this.request, { data }) ?? false;
  }
}
