/** A resolved session with both the framework methods and the user's data. */
export type SessionInstance<
  TData extends Record<string, any> = Record<string, any>,
> = ServerSide<TData> & TData;

/** Guard-owned state; deliberately kept outside the public session object. */
export interface SessionRequestState<TData extends Record<string, any>> {
  original?: { sid: string; version: string };
  /** Trusted framework-selected SID used for storage and cookie targets. */
  targetSid: string;
  originalData: Partial<TData>;
  rotated: boolean;
  managed: boolean;
  stageRotation?: () => Promise<void>;
}

const requestStates = new WeakMap<ServerSide<any>, SessionRequestState<any>>();

export function setSessionRequestState<TData extends Record<string, any>>(
  session: ServerSide<TData>, state: SessionRequestState<TData>,
): void {
  requestStates.set(session, state);
}

export function getSessionRequestState<TData extends Record<string, any>>(
  session: ServerSide<TData>,
): SessionRequestState<TData> | undefined {
  return requestStates.get(session);
}

export class ServerSide<
  TData extends Record<string, any> = Record<string, any>,
> {
  public sid: string;
  public data: TData;
  public isNew: boolean;
  public isModified: boolean;
  public isReadOnly: boolean;
  public isFound: boolean;
  length = 0;

  constructor(
    sid: string = "",
    initialData: Partial<TData> = {},
    readOnly = false,
    isNew = true,
    isFound = false,
  ) {
    this.sid = sid;
    this.data = { ...initialData } as TData;

    this.length = Object.keys(initialData).length;

    if (this.length) {
      isNew = false;
    }
    this.isReadOnly = readOnly;
    this.isNew = isNew;
    this.isModified = false;
    this.isFound = isFound;
  }

  /**
   * Generates the dynamic Proxy trapped instance.
   * We use `this & TData` so TypeScript knows this object contains both
   * the class methods AND the dynamic user data.
   */
  public get session(): SessionInstance<TData> {
    return new Proxy<any>(this, {
      get(target, prop: string | symbol) {
        // 1. Allow access to native class properties/methods first (e.g., .cookie(), .sid)
        if (prop in target) {
          const value = Reflect.get(target, prop);
          // Bind framework methods to the instance itself so their internal
          // writes never re-enter the proxy's mutation traps.
          return typeof value === "function" ? value.bind(target) : value;
        }
        // 2. Otherwise, fetch from the dynamic session data
        return target.data[prop as keyof TData];
      },

      set(target, prop: string | symbol, value: any) {
        if (target.isReadOnly) {
          console.warn("session: readonly");
          return true;
        } // Strictly block mutations

        // 1. Prevent users from overwriting internal framework methods!
        if (prop in target) {
          throw new Error(
            `Cannot overwrite internal session property: ${String(prop)}`,
          );
        }

        // 2. Only flag as modified if the value actually changed
        if (target.data[prop as keyof TData] !== value) {
          target.isModified = true;

          if (!(prop in target.data)) {
            target.length++;
          }
          target.data[prop as keyof TData] = value;
        }

        return true;
      },

      deleteProperty(target, prop: string | symbol) {
        if (target.isReadOnly) {
          console.warn("session: readonly");
          return true;
        } // Strictly block mutations

        // Prevent deleting internal properties
        if (prop in target) return false;

        if (prop in target.data) {
          target.isModified = true;
          delete target.data[prop as keyof TData];
          target.length--;
        }
        return true;
      },

      has(target, prop: string | symbol) {
        return prop in target || prop in target.data;
      },

      // Intercept Object.keys() so developers can iterate over the session data cleanly
      ownKeys(target) {
        return Reflect.ownKeys(target.data);
      },
      getOwnPropertyDescriptor(target, prop) {
        if (prop in target.data) {
          return {
            enumerable: true,
            configurable: true,
            value: target.data[prop as keyof TData],
          };
        }
        return undefined;
      },
    }) as SessionInstance<TData>;
  }

  /**
   * Rotates the session identifier (session-fixation defence).
   *
   * A fresh `sid` is staged. After the handler returns successfully, the guard
   * atomically removes the old row, stores the final data, and sends the cookie.
   * Call it after a successful login:
   *
   * ```ts
   * await ctx.session!.rotate();
   * ctx.session!.userId = user.id;
   * ```
   *
   * A readonly mount ignores rotation. Throws when the session was created
   * without a writable session guard (for example a hand-built `new ServerSide()`).
   */
  public async rotate(): Promise<void> {
    if (this.isReadOnly) {
      console.warn("session: readonly");
      return;
    }

    const requestState = requestStates.get(this);
    if (!requestState?.stageRotation) {
      throw new Error(
        "session: rotate() requires a session service; use session(auth) first.",
      );
    }
    if (!requestState?.managed) {
      throw new Error("session: rotate() requires a writable session() guard.");
    }
    await requestState.stageRotation();
  }

  /**
   * Rotates the session identifier and atomically replaces all session data.
   *
   * Use this after a successful login so no pre-authentication value survives:
   *
   * ```ts
   * await ctx.session!.reset({ userId: user.id, username: user.name });
   * ```
   *
   * A fresh `sid` is staged and all prior data is replaced. The guard commits
   * that rotation after a successful response. Pass an empty object to end with
   * no data; the guard revokes the original row and expires the cookie.
   *
   * A readonly mount ignores the reset.
   *
   * @param data - Complete replacement for the session data.
   */
  public async reset(data: Partial<TData> = {}): Promise<void> {
    if (this.isReadOnly) {
      console.warn("session: readonly");
      return;
    }

    if (!requestStates.get(this)?.managed) {
      throw new Error("session: reset() requires a writable session() guard.");
    }

    await this.rotate();

    this.data = { ...data } as TData;
    this.length = Object.keys(this.data).length;
    this.isModified = true;
  }

  /**
   * Removes every key from the session.
   *
   * After the handler returns the guard deletes the stored row and expires the
   * cookie, so the client is logged out. A readonly mount ignores the clear.
   *
   * ```ts
   * await ctx.session!.clear();
   * ```
   */
  public async clear(): Promise<void> {
    if (this.isReadOnly) {
      console.warn("session: readonly");
      return;
    }

    this.data = {} as TData;
    this.length = 0;
    this.isModified = true;
  }
}
