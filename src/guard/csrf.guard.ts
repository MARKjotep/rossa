import type { ctx } from "@/http/ctx";
import { sendError } from "@/http/res";
import type { CookieOptions } from "@/http/headr/headr.util";
import { setCookie } from "@/http/headr/headr.util";
import type { Req } from "@/http/req";
import { createGuard } from "./@/base.guard";
import { RequestBodyTooLargeError } from "@/http/req/req.http";
import { readBodyWithinLimit } from "./shared/body-cap.util";

export interface CsrfOptions {
  /** Request header compared with the `csrf_token` cookie. Default: `x-csrf-token`. */
  headerName?: string;
  /**
   * Token source for unsafe requests.
   *
   * - `"header"` (default) compares the configured request header with the
   *   `csrf_token` cookie.
   * - `"double-submit"` compares a JSON or form body field with the cookie. A
   *   supplied header must still match the cookie when it is present.
   */
  mode?: "header" | "double-submit";
  /**
   * Body field read in `"double-submit"` mode. Default: `csrf_token`.
   */
  bodyField?: string;
}

/** Options accepted by {@link csrf.issue}. */
export interface CsrfIssueOptions extends CookieOptions {
  /** Cookie that stores the token. Default: `csrf_token`. */
  cookieName?: string;
  /** Explicit token value. Default: a freshly minted random UUID. */
  value?: string;
}

/** Result of {@link csrf.issue}. */
export interface CsrfIssuedToken {
  /** The minted (or explicitly supplied) token. */
  token: string;
  /** The serialized `Set-Cookie` value for the token. */
  cookie: string;
}

/** Cookie defaults for issued CSRF tokens: readable by page scripts. */
const DEFAULT_ISSUE_OPTIONS: CookieOptions = {
  path: "/",
  httpOnly: false,
  sameSite: "Lax",
};

/**
 * Extracts a token from a JSON body, URL-encoded form, or multipart form.
 *
 * Non-string field values are stringified so a numeric token still compares;
 * an unreadable or malformed body yields `undefined` instead of throwing.
 */
async function readBodyToken(
  req: Req,
  field: string,
  maxSize?: number,
): Promise<string | undefined> {
  const bodyOptions = maxSize === undefined ? undefined : { maxSize };
  if (req.isForm) {
    // Parse a clone so the original stream stays readable by a downstream
    // `urlencoded()`/`multipart()` guard. When the body is already consumed
    // (a parser ran first) the cached FormData is reused instead.
    let form: FormData;
    try {
      if (maxSize === undefined) {
        form = await req.request.clone().formData();
      } else {
        const clone = req.request.clone();
        const bytes = await readBodyWithinLimit(clone, maxSize);
        if (bytes instanceof Response) throw new RequestBodyTooLargeError(maxSize);
        form = await new Response(bytes, {
          headers: { "content-type": req.headers.get("content-type") ?? "" },
        }).formData();
      }
      req["_formData"] = form;
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) throw error;
      try {
        form = await req.form(bodyOptions);
      } catch (fallbackError) {
        if (fallbackError instanceof RequestBodyTooLargeError) throw fallbackError;
        form = new FormData();
      }
    }

    const value = form.get(field);
    return typeof value === "string" ? value : undefined;
  }

  const body = await req.json<Record<string, unknown>>(bodyOptions);
  const value = body?.[field];

  if (value === undefined || value === null) return undefined;
  return typeof value === "string" ? value : String(value);
}

/** Resolves issue options, including request-derived `secure`. */
function resolveIssueOptions(
  requestCtx: ctx,
  options: CsrfIssueOptions,
): { cookieName: string; token: string; cookieOptions: CookieOptions } {
  const { cookieName = "csrf_token", value, ...cookieOptions } = options;

  return {
    cookieName,
    token: value ?? crypto.randomUUID(),
    cookieOptions: {
      ...DEFAULT_ISSUE_OPTIONS,
      secure: requestCtx.req.url.protocol === "https:",
      ...cookieOptions,
    },
  };
}

/**
 * Mints a random CSRF token and serializes its cookie.
 *
 * When the response builder exposes {@link res.setCookie} the cookie is also
 * written through, so a handler can return its body directly:
 *
 * ```ts
 * return res.json({ csrfToken: csrf.issue(ctx).token });
 * ```
 *
 * Do not also pass the returned `cookie` to `res.header()` in that case or the
 * response will carry two `Set-Cookie` values.
 */
function issue(
  requestCtx: ctx,
  options: CsrfIssueOptions = {},
): CsrfIssuedToken {
  const { cookieName, token, cookieOptions } = resolveIssueOptions(
    requestCtx,
    options,
  );
  const cookie = setCookie(cookieName, token, cookieOptions);

  if (typeof requestCtx.res.setCookie === "function") {
    requestCtx.res.setCookie(cookieName, token, cookieOptions);
  }

  return { token, cookie };
}

/** Returns the matched token, a 413 response, or undefined on mismatch. */
async function matchingToken(
  requestCtx: ctx,
  options: CsrfOptions | undefined,
  cookieName: string,
  maxSize?: number,
): Promise<string | Response | undefined> {
  const headerName = options?.headerName || "x-csrf-token";
  const expected = requestCtx.req.cookies.get(cookieName) || "";
  const header = requestCtx.req.headers.get(headerName);
  if (options?.mode !== "double-submit") {
    return expected && header === expected ? expected : undefined;
  }
  let body: string | undefined;
  try {
    body = await readBodyToken(requestCtx.req, options.bodyField || "csrf_token", maxSize);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return sendError({ code: 413, message: error.message });
    }
    throw error;
  }
  return expected && body === expected && (header === null || header === expected)
    ? expected : undefined;
}

/** A durable store must atomically replace the current record per scope. */
export interface CsrfTokenStore {
  rotate(scope: string, record: CsrfTokenRecord): Promise<void>;
  get(scope: string): Promise<CsrfTokenRecord | null | undefined>;
}

export interface CsrfTokenRecord {
  /** Lowercase hex SHA-256 digest of the issued token. */
  digest: string;
  /** Absolute expiry in Unix milliseconds. */
  expiresAt: number;
}

export interface CsrfSessionOptions extends CsrfOptions {
  store: CsrfTokenStore;
  /** Resolve only from an authenticated, trusted server-side session. */
  scope: (requestCtx: ctx) => string | null | undefined | Promise<string | null | undefined>;
  /** Lifetime in milliseconds, at most 24 hours. */
  ttlMs: number;
  cookieName?: string;
  cookieOptions?: CookieOptions;
}

async function tokenDigest(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** Create a matching guard and issuer backed by shared, atomic session state. */
function session(options: CsrfSessionOptions) {
  if (!Number.isSafeInteger(options.ttlMs) || options.ttlMs <= 0 || options.ttlMs > 86_400_000) {
    throw new RangeError("ttlMs must be a positive integer no greater than 86400000");
  }
  const cookieName = options.cookieName || "csrf_token";
  const guard = createGuard<void>(async (requestCtx, next, _unused, errorConfig) => {
    const maxSize = errorConfig.maxSize;
    if (maxSize !== undefined && (!Number.isSafeInteger(maxSize) || maxSize <= 0)) {
      throw new RangeError("maxSize must be a positive safe integer");
    }
    if (!["POST", "PUT", "DELETE", "PATCH"].includes(requestCtx.req.method)) return await next();
    const token = await matchingToken(requestCtx, options, cookieName, maxSize);
    if (token instanceof Response) return token;
    if (!token) return sendError(errorConfig);
    try {
      const scope = await options.scope(requestCtx);
      if (!scope || typeof scope !== "string") return sendError(errorConfig);
      const record = await options.store.get(scope);
      if (!record || !Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now() ||
          record.digest !== await tokenDigest(token)) return sendError(errorConfig);
    } catch {
      return sendError(errorConfig);
    }
    return await next();
  }, { id: "csrf-session-guard", code: 403, message: "CSRF Token Validation Failed" });
  return {
    guard,
    async issue(requestCtx: ctx): Promise<CsrfIssuedToken> {
      const scope = await options.scope(requestCtx);
      if (!scope || typeof scope !== "string") throw new Error("Authenticated CSRF session scope required");
      const token = crypto.randomUUID() + crypto.randomUUID();
      const record = { digest: await tokenDigest(token), expiresAt: Date.now() + options.ttlMs };
      // Do not write a cookie unless durable replacement succeeds.
      await options.store.rotate(scope, record);
      return issue(requestCtx, { ...options.cookieOptions, cookieName, value: token });
    },
  };
}

const csrfGuard = createGuard<CsrfOptions>(
  async (ctx, next, options, errorConfig) => {
    const maxSize = errorConfig.maxSize;
    if (
      maxSize !== undefined &&
      (!Number.isSafeInteger(maxSize) || maxSize <= 0)
    ) {
      throw new RangeError("maxSize must be a positive safe integer");
    }
    if (["POST", "PUT", "DELETE", "PATCH"].includes(ctx.req.method)) {
      const result = await matchingToken(ctx, options, "csrf_token", maxSize);
      if (result instanceof Response) return result;
      if (!result) return sendError(errorConfig);
    }
    return await next();
  },
  { id: "csrf-guard", code: 403, message: "CSRF Token Validation Failed" },
);

/**
 * Checks a CSRF token on state-changing requests (`POST`, `PUT`, `DELETE`,
 * `PATCH`).
 *
 * By default the `x-csrf-token` header is compared with the `csrf_token`
 * cookie. Pass `{ mode: "double-submit" }` to compare a JSON or form body field
 * instead:
 *
 * ```ts
 * @use(csrf({ mode: "double-submit" })) // reads the `csrf_token` body field
 * @use(csrf())                          // reads the `x-csrf-token` header
 * ```
 *
 * The guard also exposes {@link csrf.issue} (mint a token plus its cookie) and
 * {@link csrf.token} (token-only shortcut).
 *
 * @param options - Header name and token-source mode.
 * @param overrideConfig - Optional error status/message/headers.
 * @returns A guard factory that accepts CSRF options and optional error config.
 */
export const csrf = Object.assign(csrfGuard, {
  /**
   * Mints a random CSRF token, serializes its cookie, and writes the cookie
   * through when the response builder supports direct cookie writes.
   *
   * @param requestCtx - Request context used to derive cookie flags.
   * @param options - Cookie name, explicit value, and cookie flags.
   * @returns The token and its serialized `Set-Cookie` value.
   */
  issue,
  session,

  /**
   * Mints a CSRF token (see {@link csrf.issue}) and returns just its value.
   *
   * @param requestCtx - Request context used to derive cookie flags.
   * @returns The minted token.
   */
  token(requestCtx: ctx): string {
    return issue(requestCtx).token;
  },
});
