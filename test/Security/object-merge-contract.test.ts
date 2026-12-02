import { describe, expect, it } from "bun:test";
import { Heder } from "../../src/http/headr";
import { sanitize } from "../../src/guard/sanitize.guard";
import { makeContext, runGuard } from "../helpers";

const specialKeys = () =>
  JSON.parse(
    '{"__proto__":{"X-Injected":"attacker"},"constructor":{"prototype":{"polluted":true}},"prototype":{"polluted":true}}',
  ) as Record<string, unknown>;

describe("prototype-sensitive object merges", () => {
  it("stores JSON special keys as own data without changing prototypes", () => {
    const input = specialKeys();
    const headers = Heder.$.merge(input as any);
    const merged = headers.done;
    const values = merged as Record<string, unknown>;

    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(Object.hasOwn(merged, "__proto__")).toBe(true);
    expect(values["__proto__"]).toEqual({ "X-Injected": "attacker" });
    expect(Object.hasOwn(merged, "constructor")).toBe(true);
    expect(values["constructor"]).toEqual({ prototype: { polluted: true } });
    expect(Object.hasOwn(merged, "prototype")).toBe(true);
    expect(values.prototype).toEqual({ polluted: true });
    expect(values["X-Injected"]).toBeUndefined();
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);

    const context = makeContext(new Request("http://localhost/"));
    const response = context.res.header(headers).text("safe");
    expect(response.headers.has("x-injected")).toBe(false);
  });

  it("keeps special JSON keys inert through input sanitization and header merge", async () => {
    const input = specialKeys();
    const context = makeContext(new Request("http://localhost/"));
    context.query = input as typeof context.query;
    context.form = input as typeof context.form;
    context.body = input;
    (context.req as any)["_json"] = input;

    const result = await runGuard(
      sanitize(),
      new Request("http://localhost/"),
      context,
    );

    const sanitizedValues = [
      result.context.query as Record<string, unknown>,
      result.context.form as Record<string, unknown>,
      result.context.body as Record<string, unknown>,
    ];
    for (const sanitized of sanitizedValues) {
      expect(Object.getPrototypeOf(sanitized)).toBeNull();
      expect(Object.hasOwn(sanitized, "__proto__")).toBe(true);
      expect(Object.hasOwn(sanitized, "constructor")).toBe(true);
      expect(Object.hasOwn(sanitized, "prototype")).toBe(true);
      expect(sanitized["__proto__"]).toEqual({ "X-Injected": "attacker" });
      expect(sanitized["constructor"]).toEqual({ prototype: { polluted: true } });
      expect(sanitized.prototype).toEqual({ polluted: true });
    }

    const merged = Heder.$.merge(result.context.body as Record<string, string>);
    expect(Object.getPrototypeOf(merged.done)).toBe(Object.prototype);
    expect(merged.done["X-Injected"]).toBeUndefined();
    expect(Object.hasOwn(merged.done, "__proto__")).toBe(true);
    expect(Object.hasOwn(merged.done, "constructor")).toBe(true);
    expect(Object.hasOwn(merged.done, "prototype")).toBe(true);
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
  });
});
