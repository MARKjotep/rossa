/** A detached snapshot of a live session row. */
export interface SessionStoreRecord<TData extends Record<string, any>> {
  readonly version: string;
  readonly data: Partial<TData>;
  readonly expiresAtMs: number;
}

/** Opaque version fence for one observed row generation. */
export interface SessionStoreRef {
  readonly sid: string;
  readonly version: string;
}

/** Data and lifetime for a newly allocated SID. */
export interface SessionStoreWrite<TData extends Record<string, any>> {
  readonly sid: string;
  readonly data: Partial<TData>;
  readonly ttlMs: number;
}

/** One atomic operation against the session namespace. */
export type SessionStoreMutation<TData extends Record<string, any>> =
  | { readonly kind: "create"; readonly next: SessionStoreWrite<TData> }
  | { readonly kind: "update"; readonly expected: SessionStoreRef; readonly data: Partial<TData>; readonly ttlMs: number }
  | { readonly kind: "rotate"; readonly expected: SessionStoreRef; readonly next: SessionStoreWrite<TData> }
  | { readonly kind: "revoke"; readonly expected: SessionStoreRef };

/** Atomic, versioned storage required by SessionAuthInterface. */
export interface SessionStore<TData extends Record<string, any>> {
  load(sid: string): Promise<SessionStoreRecord<TData> | undefined>;
  commit(command: SessionStoreMutation<TData>): Promise<"applied" | "conflict">;
}

export function isSessionStore(value: unknown): value is SessionStore<Record<string, any>> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SessionStore<Record<string, any>>>;
  return typeof candidate.load === "function" && typeof candidate.commit === "function";
}
