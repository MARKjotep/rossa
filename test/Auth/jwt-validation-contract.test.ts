import { createHmac } from "node:crypto";
import { describe, expect, it, spyOn } from "bun:test";
import { JwtEngine } from "../../src/auth/jwt/jwt-engine";
import { JWTAuthService } from "../../src/auth/jwt/jwt-service";
import { jwtAuth } from "../../src/guard/jwt.guard";
import { runGuard } from "../helpers";

const TEST_SECRET = "synthetic-jwt-validation-secret-for-tests";
const FIXED_NOW_MS = 1_700_000_000_000;

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function rawToken(header: unknown, payload: string): string {
  const unsigned = `${encode(header)}.${payload}`;
  const signature = createHmac("sha256", TEST_SECRET)
    .update(unsigned)
    .digest("base64url");
  return `${unsigned}.${signature}`;
}

function token(header: unknown, payload: unknown): string {
  return rawToken(header, encode(payload));
}

describe("JWT validation contract", () => {
  const engine = new JwtEngine<{ sub: string }>(TEST_SECRET);

  it("fails closed on malformed token shape and JSON", () => {
    const invalidTokens = [
      "",
      "one.two",
      "one.two.three.extra",
      "!.e30.signature",
      rawToken({ alg: "HS256", typ: "JWT" }, "%%%"),
      rawToken({ alg: "HS256", typ: "JWT" }, encode("not-an-object")),
      rawToken({ alg: "HS256", typ: "JWT" }, encode({ sub: "user" })),
    ];

    for (const value of invalidTokens) {
      expect(engine.inspect(value)).toEqual({ ok: false, reason: "invalid" });
      expect(engine.verify(value)).toBeNull();
    }
  });

  it("requires the exact HS256 JWT header even with a valid MAC", () => {
    const payload = { sub: "user-1", iat: 1_700_000_000, exp: 1_700_000_100 };
    for (const header of [
      { alg: "none", typ: "JWT" },
      { alg: "HS384", typ: "JWT" },
      { alg: "HS256", typ: "OTHER" },
      { alg: "HS256" },
    ]) {
      expect(engine.inspect(token(header, payload))).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
  });

  it("rejects a tampered signature and accepts a correctly signed unexpired token", () => {
    const restoreClock = spyOn(Date, "now").mockReturnValue(FIXED_NOW_MS);
    try {
      const valid = token(
        { alg: "HS256", typ: "JWT" },
        { sub: "user-1", iat: 1_699_999_900, exp: 1_700_000_001 },
      );
      const [header, payload, signature] = valid.split(".");
      const tampered = `${header}.${payload}.${signature!.slice(0, -1)}x`;

      expect(engine.inspect(tampered)).toEqual({ ok: false, reason: "invalid" });
      expect(engine.inspect(valid)).toMatchObject({
        ok: true,
        payload: { sub: "user-1", iat: 1_699_999_900, exp: 1_700_000_001 },
      });
    } finally {
      restoreClock.mockRestore();
    }
  });

  it("distinguishes a valid signature with expired exp", () => {
    const restoreClock = spyOn(Date, "now").mockReturnValue(FIXED_NOW_MS);
    try {
      const expired = token(
        { alg: "HS256", typ: "JWT" },
        { sub: "user-1", iat: 1_699_999_000, exp: 1_700_000_000 },
      );
      expect(engine.inspect(expired)).toEqual({ ok: false, reason: "expired" });
      expect(engine.verify(expired)).toBeNull();
    } finally {
      restoreClock.mockRestore();
    }
  });

  it("rejects missing or malformed bearer credentials without exposing the token", async () => {
    const service = new JWTAuthService(
      { save: async () => {}, consume: async () => false },
      TEST_SECRET,
    );
    const requests = [
      new Request("http://localhost/"),
      new Request("http://localhost/", { headers: { authorization: "Basic abc" } }),
      new Request("http://localhost/", { headers: { authorization: "Bearer" } }),
      new Request("http://localhost/", {
        headers: { authorization: "Bearer first second" },
      }),
      new Request("http://localhost/", {
        headers: { authorization: "Bearer synthetic-invalid-token" },
      }),
    ];

    for (const request of requests) {
      const result = await runGuard(jwtAuth(service), request);
      expect(result.response.status).toBe(401);
      expect(result.response.headers.get("www-authenticate")).toBe("Bearer");
      expect(await result.response.text()).not.toContain("synthetic-invalid-token");
      expect(result.nextCalls).toBe(0);
    }
  });
});
