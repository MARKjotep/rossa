import { describe, expect, it } from "bun:test";
import { z, SchemaError } from "../../src/schema";
import { UnionSchema } from "../../src/schema/union";

const ValueSchema = z.union([z.string(), z.number()]);
type Value = z.infer<typeof ValueSchema>;
const stringValue: Value = "text";
const numberValue: Value = 12;
// @ts-expect-error a union output accepts only one of its branch outputs.
const invalidValue: Value = true;
void [stringValue, numberValue, invalidValue];

describe("union schema", () => {
  it("parses using the first successful branch and its transformed output", () => {
    const schema = z.union([z.coerce.number(), z.string().trim()]);

    expect(schema.parse(" 12 ")).toBe(12);
    expect(schema.parse("word")).toBe("word");

    const firstString = z.union([z.string().trim(), z.string().min(1)]);
    expect(firstString.parse(" word ")).toBe("word");
  });

  it("keeps each branch failure path and reports them in branch order", () => {
    const schema = z.union([
      z.object({ name: z.string() }),
      z.object({ count: z.number() }),
    ]);
    const result = schema.safeParse({ name: 3, count: "many" });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBeInstanceOf(SchemaError);
      expect(result.error.issues).toEqual([
        {
          code: "invalid_union",
          path: ["name"],
          message: "union branch 0: 'name' must be a string",
        },
        {
          code: "invalid_union",
          path: ["count"],
          message: "union branch 1: 'count' must be a number",
        },
      ]);
    }
  });

  it("supports base modifiers without changing the original schema", () => {
    const base = z.union([z.string(), z.number()]);
    const optional = base.optional();
    const nullable = base.nullable();
    const defaulted = base.default("fallback");

    expect(optional.safeParse(undefined)).toEqual({ success: true, data: undefined });
    expect(nullable.safeParse(null)).toEqual({ success: true, data: null });
    expect(defaulted.safeParse(undefined)).toEqual({
      success: true,
      data: "fallback",
    });
    expect(base.safeParse(undefined).success).toBe(false);
  });

  it("emits anyOf JSON Schema and rejects empty branch lists", () => {
    expect(z.union([z.string(), z.number()]).toJSONSchema()).toEqual({
      anyOf: [{ type: "string" }, { type: "number" }],
    });

    const emptyUnionDoesNotCompile = () => {
      // @ts-expect-error the factory requires at least one branch at compile time.
      return z.union([]);
    };
    void emptyUnionDoesNotCompile;
    expect(() => new UnionSchema([] as never)).toThrow(
      "A union schema requires at least one branch",
    );
  });
});
