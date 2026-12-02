import { describe, expect, it, spyOn } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import {
  auth,
  authBearer,
  apiKey,
  authorize,
} from "../../src/guard/auth.guard";
import { jwtAuth, jwtRefresh } from "../../src/guard/jwt.guard";
import { session } from "../../src/guard/session.guard";
import {
  SessionAuthInterface,
  type AuthConfig,
} from "../../src/auth/session/auth-interface";
import type { JWTAuthService } from "../../src/auth/jwt/jwt-service";
import { MemorySessionAuth } from "./in-memory-session-auth";
import { SqliteSessionStore } from "../../examples/login/sqlite-session-store";
import { jsonRequest, makeContext, runGuard } from "../helpers";

class SecretValidationSessionAuth extends SessionAuthInterface {
  constructor(secret?: string) {
    const store = { load: async () => undefined, commit: async () => "applied" as const };
    // Simulates an untyped JavaScript caller that omits the signing secret.
    super({} as AuthConfig, secret as string, store);
  }
}

describe("authentication and authorization guards", () => {
  it("shares SQLite session version fences across separate on-disk connections", async () => {
    const directory = mkdtempSync(join(tmpdir(), "rossa-sessions-v2-"));
    const filename = join(directory, "sessions.sqlite");
    const firstDb = new SQL(`sqlite://${filename}`, { max: 1 });
    const secondDb = new SQL(`sqlite://${filename}`, { max: 1 });
    try {
      const first = new SqliteSessionStore<Record<string, any>>(firstDb);
      const second = new SqliteSessionStore<Record<string, any>>(secondDb);
      await first.init();
      const sid = "signed.sid";
      expect(await first.commit({ kind: "create", next: { sid, data: { count: 1 }, ttlMs: 60_000 } })).toBe("applied");
      const observed = await second.load(sid);
      expect(observed?.data).toEqual({ count: 1 });
      expect(observed?.version).toBeTruthy();
      expect(await first.commit({ kind: "update", expected: { sid, version: observed!.version }, data: { count: 2 }, ttlMs: 60_000 })).toBe("applied");
      expect(await second.commit({ kind: "update", expected: { sid, version: observed!.version }, data: { count: 3 }, ttlMs: 60_000 })).toBe("conflict");
      expect((await second.load(sid))?.data).toEqual({ count: 2 });
    } finally {
      await Promise.all([firstDb.close(), secondDb.close()]);
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("requires an explicit non-empty session signing secret", () => {
    expect(() => new SecretValidationSessionAuth()).toThrow(
      "Session signing secret must be provided.",
    );
    expect(() => new SecretValidationSessionAuth("  ")).toThrow(
      "Session signing secret must be provided.",
    );
    expect(() => new SecretValidationSessionAuth("test-only-secret")).not.toThrow();
  });

  it("does not write a bearer session id or adapter error details to logs", async () => {
    const auth = new MemorySessionAuth({}, "session-log-test-secret");
    (auth.store as any).load = async () => { throw new Error("database failure with private-marker"); };
    const sid = auth.generate();
    const errorLog = spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(auth.openSession(sid)).rejects.toThrow();
      const output = errorLog.mock.calls.flat().join(" ");
      expect(output).not.toContain(sid);
      expect(output).not.toContain("private-marker");
    } finally {
      errorLog.mockRestore();
    }
  });

  // ---  ---------------------------------------------------------------

  it("accepts a bearer token and rejects malformed or invalid tokens", async () => {
    const validate = async (_ctx: unknown, token?: string) => token === "valid";
    const guard = authBearer(validate);

    const accepted = await runGuard(
      guard,
      new Request("http://localhost/", {
        headers: { authorization: "bEaReR   valid" },
      }),
    );
    expect(accepted.response.status).toBe(200);
    expect(accepted.nextCalls).toBe(1);

    for (const authorization of [
      undefined,
      "Basic valid",
      "Bearer",
      "Bearer valid extra",
    ]) {
      const headers = authorization ? { authorization } : {};
      const rejected = await runGuard(
        guard,
        new Request("http://localhost/", { headers }),
      );
      expect(rejected.response.status).toBe(401);
      expect(rejected.nextCalls).toBe(0);
    }
  });

  // ---  ---------------------------------------------------------------

  it("validates API keys and multiple header validators", async () => {
    const apiKeyGuard = apiKey((_ctx, key) => key === "secret");
    const accepted = await runGuard(
      apiKeyGuard,
      new Request("http://localhost/", { headers: { "x-api-key": "secret" } }),
    );
    expect(accepted.response.status).toBe(200);

    const missing = await runGuard(
      apiKeyGuard,
      new Request("http://localhost/"),
    );
    expect(missing.response.status).toBe(401);

    const multiHeader = auth({
      "x-tenant": (_ctx, value) => value === "tenant-a",
      "x-role": (_ctx, value) => value === "admin",
    });
    const allowed = await runGuard(
      multiHeader,
      new Request("http://localhost/", {
        headers: { "x-tenant": "tenant-a", "x-role": "admin" },
      }),
    );
    expect(allowed.response.status).toBe(200);

    const denied = await runGuard(
      multiHeader,
      new Request("http://localhost/", {
        headers: { "x-tenant": "tenant-a", "x-role": "user" },
      }),
    );
    expect(denied.response.status).toBe(401);
  });

  it("applies authorization policy to session identity", async () => {
    const request = new Request("http://localhost/");
    const context = makeContext(request);
    context.session = { userId: "u1" } as any;
    const policy = authorize((ctx) => (ctx.session as any)?.userId === "u1");
    const permitted = await runGuard(policy, request, context);
    expect(permitted.response.status).toBe(200);

    context.session = { userId: "u2" } as any;
    const forbidden = await runGuard(policy, request, context);
    expect(forbidden.response.status).toBe(403);
  });

  it("stores assigned session properties and emits a cookie", async () => {
    const nativeRequest = new Request("http://localhost/");
    const service = new MemorySessionAuth();
    const context = makeContext(nativeRequest);
    const result = await session(service)(context, async () => {
      (context.session as any).email = "user@example.com";
      return new Response("saved", { status: 200 });
    });
    expect(result.status).toBe(200);
    expect((context.session as any).email).toBe("user@example.com");
    expect(result.headers.get("set-cookie")).toContain(`session=${context.session!.sid}`);
  });

  it("verifies access tokens and atomically refreshes token pairs", async () => {
    const service = {
      verify: (token: string) =>
        token === "access" ? { sub: "user-1", role: "member" } : null,
      consume: async (token: string) =>
        token === "refresh" ? { sub: "user-1", role: "member" } : null,
      issue: async () => ({
        accessToken: "new-access",
        refreshToken: "new-refresh",
      }),
    } as unknown as JWTAuthService<any>;

    const access = await runGuard(
      jwtAuth(service),
      new Request("http://localhost/", {
        headers: { authorization: "Bearer access" },
      }),
    );
    expect(access.response.status).toBe(200);
    expect(access.context.jwtData.sub).toBe("user-1");

    const invalid = await runGuard(
      jwtAuth(service),
      new Request("http://localhost/", {
        headers: { authorization: "Bearer bad" },
      }),
    );
    expect(invalid.response.status).toBe(401);

    const refreshed = await runGuard(
      jwtRefresh(service),
      new Request("http://localhost/", {
        headers: { "x-refresh-token": "refresh" },
      }),
    );
    expect(refreshed.response.status).toBe(200);
    expect(refreshed.context.data.jwtTokens).toEqual({
      accessToken: "new-access",
      refreshToken: "new-refresh",
    });

    const replay = await runGuard(
      jwtRefresh(service),
      new Request("http://localhost/", {
        headers: { "x-refresh-token": "invalid token" },
      }),
    );
    expect(replay.response.status).toBe(401);
  });
});
