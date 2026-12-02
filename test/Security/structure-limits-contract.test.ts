import { describe, expect, it } from "bun:test";
import { json } from "../../src/guard/json.guard";
import { multipart } from "../../src/guard/multipart.guard";
import { jsonRequest, runGuard } from "../helpers";

const identitySchema = {
  safeParse(value: unknown) {
    return { success: true as const, data: value };
  },
} as any;

function multipartRequest(entries: Array<[string, string | File]>): Request {
  const form = new FormData();
  for (const [name, value] of entries) form.append(name, value);
  return new Request("http://localhost/upload", { method: "POST", body: form });
}

describe("JSON and multipart structural limits", () => {
  it("accepts exact JSON depth and node limits and preserves parsed output", async () => {
    const value = { nested: [1, { keep: true }] };
    // Root + nested array + first element + nested object + its property value.
    const result = await runGuard(
      json(identitySchema, { maxDepth: 3, maxNodes: 5 }),
      jsonRequest("http://localhost/data", value),
    );

    expect(result.response.status).toBe(200);
    expect(result.nextCalls).toBe(1);
    expect(result.context.body).toEqual(value);
  });

  it("rejects JSON exceeding either structural limit before schema validation", async () => {
    const value = { nested: [1, { keep: true }] };
    for (const config of [{ maxDepth: 2 }, { maxNodes: 4 }]) {
      const result = await runGuard(
        json(identitySchema, config),
        jsonRequest("http://localhost/data", value),
      );
      expect(result.response.status).toBe(413);
      expect(result.nextCalls).toBe(0);
      expect(await result.response.json()).toEqual({
        success: false,
        error: "JSON structure exceeded configured limits",
      });
    }
  });

  it("keeps structural limits opt-in and validates their values", async () => {
    const value = { a: { b: [1, 2] } };
    const unchanged = await runGuard(
      json(identitySchema),
      jsonRequest("http://localhost/data", value),
    );
    expect(unchanged.response.status).toBe(200);
    expect(unchanged.context.body).toEqual(value);

    for (const key of ["maxDepth", "maxNodes"] as const) {
      for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
        await expect(
          runGuard(
            json(identitySchema, { [key]: invalid } as any),
            jsonRequest("http://localhost/data", value),
          ),
        ).rejects.toThrow(new RangeError(`${key} must be a positive safe integer`));
      }
    }
  });

  it("accepts exactly maxParts including file and empty entries", async () => {
    const file = new File([""], "empty.txt", { type: "text/plain" });
    const result = await runGuard(
      multipart({ maxParts: 3 }),
      multipartRequest([["empty", ""], ["upload", file], ["last", "ok"]]),
    );

    expect(result.response.status).toBe(200);
    expect(result.nextCalls).toBe(1);
    expect(result.context.form.empty).toBe("");
    expect((result.context.form.upload as File).name).toBe("empty.txt");
    expect(result.context.form.last).toBe("ok");
  });

  it("rejects excess multipart entries before assigning ctx.form", async () => {
    const result = await runGuard(
      multipart({ maxParts: 2 }),
      multipartRequest([["one", ""], ["two", ""], ["three", ""]]),
    );

    expect(result.response.status).toBe(413);
    expect(result.nextCalls).toBe(0);
    expect(result.context.form).toEqual({});
  });

  it("validates multipart maxParts and leaves the default unlimited", async () => {
    const request = multipartRequest([["one", "1"], ["two", "2"]]);
    const unchanged = await runGuard(multipart(), request.clone());
    expect(unchanged.response.status).toBe(200);
    expect(unchanged.context.form).toEqual({ one: "1", two: "2" });

    for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(
        runGuard(multipart({ maxParts: invalid }), request.clone()),
      ).rejects.toThrow(new RangeError("maxParts must be a positive safe integer"));
    }
  });
});
