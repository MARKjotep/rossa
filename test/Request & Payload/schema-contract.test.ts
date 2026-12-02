import { describe, expect, it } from "bun:test";
import { json } from "../../src/guard/json.guard";
import { validateForm, validateQuery } from "../../src/guard/queries.guard";
import { z } from "../../src/schema";
import type { Req } from "../../src/http/req";
import { jsonRequest, makeContext, runGuard } from "../helpers";

async function assertRawReadersAreNotValidated(req: Req): Promise<void> {
  const rawJson = await req.json();
  // @ts-expect-error parsed raw JSON remains unknown until a guard validates it
  rawJson.name;

  const autoBody = await req.autoBody();
  if (autoBody.parsedWith === "json") {
    // @ts-expect-error parsed raw JSON remains unknown until a guard validates it
    autoBody.body.name;
  }
}

void assertRawReadersAreNotValidated;

describe("schema and validated context contracts", () => {
  it("keeps raw JSON on Req and exposes only parsed output through ctx.body", async () => {
    const schema = z.object({
      name: z.string().trim().min(1),
      age: z.coerce.number().int().min(0),
    });
    const raw = { name: " Ada ", age: "36", ignored: true };
    const result = await runGuard(
      json(schema),
      jsonRequest("http://localhost/users", raw),
    );

    expect(result.response.status).toBe(200);
    expect(result.context.body).toEqual({ name: "Ada", age: 36 });
    expect((result.context.req as any)._json).toBe(result.context.body);
    expect(await result.context.req.text()).toBe(JSON.stringify(raw));
  });

  it("keeps direct req.json parsing separate from schema validation", async () => {
    const raw = { name: " Ada ", age: "36", ignored: true };
    const context = makeContext(jsonRequest("http://localhost/users", raw));

    expect(await context.req.json()).toEqual(raw);
  });

  it("coerces query strings, strips unknown keys, and retains issue paths", async () => {
    const schema = z.object({
      page: z.coerce.number().int().min(1),
      active: z.coerce.boolean(),
    });
    const accepted = await runGuard(
      validateQuery(schema),
      new Request("http://localhost/search?page=3&active=false&extra=x"),
    );

    expect(accepted.response.status).toBe(200);
    expect(accepted.context.query as any).toEqual({ page: 3, active: false });

    const invalid = schema.safeParse({ page: "nope", active: "yes" });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues.map((issue) => issue.path)).toEqual([
        ["page"],
        ["active"],
      ]);
    }
  });

  it("keeps validation error bodies by default and redacts opt-in details", async () => {
    const sentinel = "secret-sentinel-rejected-value";
    const schema = z.object({ token: z.string().min(80) });
    const requests = [
      {
        guard: json(schema),
        optedGuard: json(schema, { includeIssues: true }),
        request: () => jsonRequest("http://localhost/validate", { token: sentinel }),
        legacyError: "Validation failed: 'token' must have at least 80 characters",
      },
      {
        guard: validateQuery(schema),
        optedGuard: validateQuery(schema, { includeIssues: true }),
        request: () => new Request(`http://localhost/validate?token=${sentinel}`),
        legacyError: "Query Validation Error: 'token' must have at least 80 characters",
      },
      {
        guard: validateForm(schema),
        optedGuard: validateForm(schema, { includeIssues: true }),
        request: () => new Request("http://localhost/validate", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: `token=${sentinel}`,
        }),
        legacyError: "Form Validation Error: 'token' must have at least 80 characters",
      },
    ];

    for (const item of requests) {
      const legacy = await runGuard(item.guard, item.request());
      const legacyBody = await legacy.response.text();
      expect(legacyBody).toBe(JSON.stringify({ success: false, error: item.legacyError }));
      expect(legacyBody).not.toContain(sentinel);

      const opted = await runGuard(item.optedGuard, item.request());
      const optedBody = await opted.response.text();
      expect(optedBody).not.toContain(sentinel);
      expect(JSON.parse(optedBody).details).toEqual({
        issues: [{
          code: "too_small",
          path: ["token"],
          message: "'token' must have at least 80 characters",
        }],
      });
    }
  });

  it("advertises the documented Standard JSON Schema subset", () => {
    const schema = z.object({
      count: z.coerce.number().int().min(1),
      label: z.string().trim().default("item"),
      tags: z.array(z.string()).optional(),
    });

    const advertised = schema["~standard"].jsonSchema;
    expect(advertised.input({ target: "draft-2020-12" })).toEqual({
      type: "object",
      properties: {
        count: { type: "integer", minimum: 1 },
        label: { type: "string", default: "item" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["count"],
      additionalProperties: false,
    });
    expect(advertised.output({ target: "draft-07" })).toEqual(
      advertised.input({ target: "draft-2020-12" }),
    );
    expect(schema["~standard"].validate({ count: "2", extra: true })).toEqual({
      value: { count: 2, label: "item" },
    });
  });
});
