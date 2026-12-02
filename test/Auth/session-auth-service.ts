import { SessionAuthInterface, type AuthConfig } from "../../src/auth/session/auth-interface";
import type { SessionStore } from "../../src/auth/session/session-store";

/** Test adapter wrapper; production persistence must implement atomic commit(). */
export class SessionAuthService<TData extends Record<string, any>> extends SessionAuthInterface<TData> {
  constructor(config: AuthConfig, salt: string, store: SessionStore<TData>) {
    super(config, salt, store);
  }
}
