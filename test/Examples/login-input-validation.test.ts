import { describe, expect, it } from "bun:test";
import { req } from "../../src/http/req/req.http";
import {
  loginInputSchema,
  registrationInputSchema,
} from "../../examples/login/input-schemas";

describe("login example input schemas", () => {
  it("parses valid bodies and trims email values", () => {
    expect(
      registrationInputSchema.safeParse({
        email: "  Ada@Example.com  ",
        password: "a-long-password",
        ignored: true,
      }),
    ).toEqual({
      success: true,
      data: { email: "Ada@Example.com", password: "a-long-password" },
    });
    expect(
      loginInputSchema.safeParse({ email: "ada@example.com", password: "x" }),
    ).toEqual({
      success: true,
      data: { email: "ada@example.com", password: "x" },
    });
  });

  it("rejects malformed JSON after the request reader's empty-object fallback", async () => {
    const request = new req(
      new Request("http://localhost/auth/register", {
        method: "POST",
        body: "{invalid",
        headers: { "content-type": "application/json" },
      }),
    );
    const raw: unknown = await request.json();

    expect(registrationInputSchema.safeParse(raw).success).toBe(false);
    expect(loginInputSchema.safeParse(raw).success).toBe(false);
  });

  it("rejects missing fields, wrong field types, invalid email, and weak passwords", () => {
    const invalidBodies: unknown[] = [
      {},
      { email: "ada@example.com" },
      { email: 42, password: "a-long-password" },
      { email: "not-an-email", password: "a-long-password" },
      { email: "ada@example.com", password: 42 },
      { email: "ada@example.com", password: "short" },
    ];

    for (const body of invalidBodies) {
      expect(registrationInputSchema.safeParse(body).success).toBe(false);
    }

    for (const body of [
      {},
      { email: "ada@example.com" },
      { email: false, password: "x" },
      { email: "invalid", password: "x" },
      { email: "ada@example.com", password: "" },
      { email: "ada@example.com", password: 1 },
    ]) {
      expect(loginInputSchema.safeParse(body).success).toBe(false);
    }
  });
});
