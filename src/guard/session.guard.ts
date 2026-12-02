import type { SessionAuthInterface } from "@/auth/session/auth-interface";
import type {
  ServerSide,
  SessionInstance,
} from "@/auth/session/server-side";
import { getSessionRequestState } from "@/auth/session/server-side";
import { isBufferedResponse, markBufferedResponse } from "@/core/lifecycle";

export type { SessionInstance } from "@/auth/session/server-side";
import { sendError } from "@/http/res";
import type { BaseConfig, GuardReturnType } from "./@/base.guard";
import { createGuard } from "./@/base.guard";

/**
 * Object form accepted by {@link session}. A readonly mount loads the session
 * without letting handlers mutate or persist it.
 */
export interface SessionMount<
  TData extends Record<string, any> = Record<string, any>,
> {
  /** Session service used to load, save, and delete sessions. */
  auth: SessionAuthInterface<TData>;
  /** Discard handler writes and skip persistence. Defaults to `false`. */
  readonly?: boolean;
}

/**
 * Legacy name for {@link SessionMount}; kept so existing imports keep
 * compiling.
 */
export type SessionConfig = SessionMount;

/** A session guard with its data shape attached for editor hints. */
export type SessionGuard<TData extends Record<string, any>> =
  GuardReturnType & {
    /** Phantom marker: the session data shape mounted by this guard. */
    readonly __sessionData?: TData;
  };

type NormalizedMount = {
  auth: SessionAuthInterface<any>;
  readonly: boolean;
};

function isMount(value: unknown): value is SessionMount<any> {
  return (
    typeof value === "object" &&
    value !== null &&
    "auth" in value &&
    Boolean((value as SessionMount<any>).auth)
  );
}

const sessionGuard = createGuard<NormalizedMount>(
  async (ctx, next, mount, errorConfig) => {
    const { auth, readonly } = mount;
    const request = ctx.req.request;
    const handshake = request.headers.get("upgrade")?.toLowerCase() === "websocket";
    let loaded: SessionInstance<any>;
    try {
      // Bun upgrades inside the downstream pipeline. A handshake therefore
      // observes identity but cannot safely commit a session mutation.
      [, loaded] = await auth.loadHeader(request, readonly || handshake);
    } catch {
      return sendError({ code: 503, message: "Service Unavailable" });
    }

    ctx.session = loaded;
    const current = loaded;
    const state = getSessionRequestState(current);
    if (state) state.managed = !readonly && !handshake;

    let response: Response;
    try {
      response = await next();
    } catch (error) {
      throw error;
    }

    if (current.isReadOnly || readonly || handshake || !state) return response;
    if (response.status < 200 || response.status >= 400 || request.signal.aborted) return response;

    const hasData = Object.keys(current.data).length > 0;
    const dataChanged = !sameSessionData(current.data, state.originalData);
    if (!current.isModified && !state.rotated && !dataChanged) return response;

    const expected = state.original;
    let mutation: import("@/auth/session/session-store").SessionStoreMutation<any> | undefined;
    let cookie: string | undefined;
    let finalData: Record<string, any>;
    const ttlMs = auth.config.SESSION_LIFETIME * 86_400_000;
    try {
      if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error("Invalid session lifetime");
      finalData = structuredClone(current.data);
      if (!hasData) {
        if (expected) {
          mutation = { kind: "revoke", expected };
          cookie = auth.buildCookieString({ sid: state.targetSid }, 0);
        }
      } else if (expected) {
        if (state.rotated) {
          mutation = { kind: "rotate", expected, next: { sid: state.targetSid, data: finalData, ttlMs } };
        } else {
          mutation = { kind: "update", expected, data: finalData, ttlMs };
        }
        cookie = auth.buildCookieString({ sid: state.targetSid });
      } else {
        mutation = { kind: "create", next: { sid: state.targetSid, data: finalData, ttlMs } };
        cookie = auth.buildCookieString({ sid: state.targetSid });
      }
    } catch {
      releaseResponse(response);
      return sendError(errorConfig);
    }
    if (!mutation || !cookie) return response;

    let prepared: Response;
    try {
      prepared = prepareSessionResponse(response, auth.config.COOKIE_NAME, cookie);
    } catch {
      releaseResponse(response);
      return sendError(errorConfig);
    }
    if (request.signal.aborted) {
      releaseResponse(prepared);
      return response;
    }
    try {
      const result = await auth.store.commit(mutation);
      if (result === "conflict") {
        releaseResponse(prepared);
        return sendError({ code: 409, message: "Conflict" });
      }
      if (result !== "applied") {
        releaseResponse(prepared);
        return sendError({ code: 503, message: "Service Unavailable" });
      }
      return prepared;
    } catch {
      releaseResponse(prepared);
      return sendError({ code: 503, message: "Service Unavailable" });
    }
  },
  {
    id: "session-manager",
    code: 500,
    message: "Internal Server Error",
  },
);

function prepareSessionResponse(response: Response, cookieName: string, cookie: string): Response {
  const headers = new Headers(response.headers);
  const cookies = typeof (response.headers as any).getSetCookie === "function"
    ? (response.headers as any).getSetCookie() as string[]
    : response.headers.get("set-cookie") ? [response.headers.get("set-cookie")!] : [];
  headers.delete("set-cookie");
  for (const existing of cookies) {
    if (existing.slice(0, existing.indexOf("=")).trim().toLowerCase() !== cookieName.toLowerCase()) {
      headers.append("set-cookie", existing);
    }
  }
  headers.append("set-cookie", cookie);
  const prepared = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  return isBufferedResponse(response) ? markBufferedResponse(prepared) : prepared;
}

function releaseResponse(response: Response): void {
  try {
    const cancellation = response.body?.cancel();
    if (cancellation) void cancellation.catch(() => {});
  } catch {
    // A locked or already-consumed body needs no further action.
  }
}

function sameSessionData(left: unknown, right: unknown): boolean {
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

/**
 * Loads the request session into `ctx.session` and persists session changes
 * after downstream guards and handlers complete.
 *
 * Accepts a session service directly (the original form) or a mount object
 * with a readonly switch:
 *
 * ```ts
 * @use(session(sessions))                     // writable
 * @use(session({ auth: sessions, readonly: true })) // discard writes
 * @use(session<AccountSession>(sessions))     // typed ctx.session data
 * ```
 *
 * Type the handler context with {@link SessionContext} (or read the session
 * from the generic mount) to avoid casting `ctx.session` data properties.
 *
 * @param mount - Session service, or `{ auth, readonly? }`.
 * @param overrideConfig - Optional error configuration for persistence errors.
 * @returns A guard that loads, exposes, and persists the request session.
 */
export function session<TData extends Record<string, any> = Record<string, any>>(
  mount: SessionAuthInterface<any> | SessionMount<any>,
  overrideConfig: BaseConfig = {},
): SessionGuard<TData> {
  const normalized: NormalizedMount = isMount(mount)
    ? { auth: mount.auth, readonly: mount.readonly ?? false }
    : { auth: mount, readonly: false };

  return sessionGuard(normalized, overrideConfig);
}

/**
 * A `ctx` whose `session` is typed with the mounted session data.
 *
 * ```ts
 * import type { SessionContext } from "rossa";
 *
 * async post(ctx: SessionContext<AccountSession>) {
 *   ctx.session?.email; // string — no cast
 * }
 * ```
 */
export type SessionContext<
  TData extends Record<string, any> = Record<string, any>,
> = import("@/http/ctx").ctx<
  Record<string, string>,
  import("@/auth/session/server-side").SessionInstance<TData>
>;

/** Optional extra check applied to a session that `session()` already resolved. */
export type SessionValidator = (
  session: ServerSide,
) => boolean | Promise<boolean>;

/**
 * Rejects requests that do not carry a valid, stored session.
 *
 * A session counts as authenticated only when the cookie signature is valid,
 * the row still exists in the store, it has not expired, and it is not a
 * freshly created anonymous session. Compose this guard after
 * `session(service)` — it reads `ctx.session` and never loads the cookie
 * itself:
 *
 * ```ts
 * @use(session(service), requireSession())
 * ```
 *
 * Pass a validator to add an application-level check, for example an identity
 * field written during login. Session data keys are not part of the
 * `ServerSide` type, so cast to your session shape:
 *
 * ```ts
 * @use(session(service), requireSession((s) => typeof (s as AccountSession).userId === "number"))
 * ```
 *
 * @param validator - Optional additional check for the resolved session.
 * @returns A guard factory that returns 401 and continues otherwise.
 */
export const requireSession = createGuard<SessionValidator | undefined>(
  async (ctx, next, validator, errorConfig) => {
    const current = ctx.session;

    if (!current || !getSessionRequestState(current)?.original) {
      return sendError(errorConfig);
    }

    if (validator && !(await validator(current))) {
      return sendError(errorConfig);
    }

    return await next();
  },
  { id: "require-session", code: 401, message: "Authentication required" },
);
