import { randomUUID } from "crypto";
import { SessionAuthInterface, type AuthConfig } from "../../src/auth/session/auth-interface";
import type { SessionStore, SessionStoreMutation, SessionStoreRecord } from "../../src/auth/session/session-store";

export interface MemorySessionRow {
  id: string;
  data: Record<string, any>;
  expiration: string;
  version: string;
  expiresAtMs: number;
}

export class MemorySessionAuth extends SessionAuthInterface {
  public readonly rows = new Map<string, MemorySessionRow>();

  constructor(config: AuthConfig = {}, salt = "session-test-salt") {
    const rows = new Map<string, MemorySessionRow>();
    const counts = { writes: 0 };
    const store: SessionStore<Record<string, any>> = {
      load: async (sid): Promise<SessionStoreRecord<Record<string, any>> | undefined> => {
        const row = rows.get(sid);
        if (!row || row.expiresAtMs <= Date.now()) return undefined;
        return { version: row.version, data: structuredClone(row.data), expiresAtMs: row.expiresAtMs };
      },
      commit: async (command: SessionStoreMutation<Record<string, any>>) => {
        const now = Date.now();
        const live = (sid: string, version: string) => {
          const row = rows.get(sid);
          return row && row.expiresAtMs > now && row.version === version;
        };
        const make = (sid: string, data: Record<string, any>, ttlMs: number): MemorySessionRow => {
          const expiresAtMs = now + ttlMs;
          return { id: sid, data: structuredClone(data), expiresAtMs, expiration: new Date(expiresAtMs).toISOString(), version: randomUUID() };
        };
        if (command.kind === "create") {
          if (rows.has(command.next.sid)) return "conflict";
          rows.set(command.next.sid, make(command.next.sid, command.next.data, command.next.ttlMs));
        } else if (command.kind === "update") {
          if (!live(command.expected.sid, command.expected.version)) return "conflict";
          rows.set(command.expected.sid, make(command.expected.sid, command.data, command.ttlMs));
        } else if (command.kind === "rotate") {
          if (!live(command.expected.sid, command.expected.version) || rows.has(command.next.sid)) return "conflict";
          rows.delete(command.expected.sid);
          rows.set(command.next.sid, make(command.next.sid, command.next.data, command.next.ttlMs));
        } else {
          if (!live(command.expected.sid, command.expected.version)) return "conflict";
          rows.delete(command.expected.sid);
        }
        counts.writes++;
        return "applied";
      },
    };
    super(config, salt, store);
    this.rows = rows;
    this.counts = counts;
  }

  private readonly counts: { writes: number };
  get saveCalls(): number { return this.counts.writes; }
}
