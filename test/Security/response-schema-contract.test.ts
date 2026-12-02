import { describe, expect, test } from "bun:test";
import { Methods, responseSchema, Rossa, route, use, z } from "../../src/index";
import { markBufferedResponse } from "../../src/core/lifecycle";
import type { ctx } from "../../src/http/ctx";

const acceptsObject = {
  safeParse(value: unknown) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? { success: true, data: value }
      : { success: false, error: new Error("shape mismatch") };
  },
};

const run = (guard: ReturnType<typeof responseSchema>, response: Response) =>
  guard(null as any, () => response);

const userOutput = z.object({ id: z.number() });

@route("/response-valid")
@use(responseSchema({ 200: userOutput }))
class ValidResponseController extends Methods {
  get({ res }: ctx): Response {
    return res.json({ id: 7 });
  }
}

@route("/response-invalid")
@use(responseSchema({ 200: userOutput }))
class InvalidResponseController extends Methods {
  get({ res }: ctx): Response {
    return res.json({ id: "bad" } as any);
  }
}

describe("responseSchema guard", () => {
  test("validates only configured statuses and preserves a valid response by identity", async () => {
    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "X-Response": "kept",
    });
    headers.append("Set-Cookie", "first=1; Path=/");
    headers.append("Set-Cookie", "second=2; Path=/");
    const valid = markBufferedResponse(new Response('{"ok":true}', { status: 201, headers }));
    const guard = responseSchema({ 201: acceptsObject });
    expect(await run(guard, valid)).toBe(valid);
    expect(valid.status).toBe(201);
    expect(valid.headers.get("x-response")).toBe("kept");
    expect(valid.headers.getSetCookie()).toEqual(["first=1; Path=/", "second=2; Path=/"]);
    expect(await valid.text()).toBe('{"ok":true}');

    const unmatched = new Response("not json", { status: 202, headers: { "Content-Type": "text/plain" } });
    expect(await run(guard, unmatched)).toBe(unmatched);
  });

  test("fails safely for schema mismatch, malformed JSON and non-JSON content", async () => {
    const guard = responseSchema({ 200: acceptsObject });
    for (const response of [
      markBufferedResponse(new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } })),
      markBufferedResponse(new Response("{", { status: 200, headers: { "Content-Type": "application/json" } })),
      markBufferedResponse(new Response("{}", { status: 200, headers: { "Content-Type": "text/plain" } })),
    ]) {
      const failed = await run(guard, response);
      expect(failed.status).toBe(500);
      expect(await failed.text()).toBe('{"success":false,"error":"Internal Server Error"}');
    }
  });

  test("accepts the exact byte cap and rejects one byte over it", async () => {
    const guard = responseSchema({ 200: acceptsObject }, { maxSize: 7 });
    const exact = markBufferedResponse(new Response("{}     ", { status: 200, headers: { "Content-Type": "application/json" } }));
    expect(await run(guard, exact)).toBe(exact);
    const over = markBufferedResponse(new Response("{}      ", { status: 200, headers: { "Content-Type": "application/json" } }));
    expect((await run(guard, over)).status).toBe(500);
  });

  test("rejects streaming and unmarked responses without reading their body", async () => {
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new TextEncoder().encode("{}"));
        controller.close();
      },
    });
    const response = new Response(stream, { status: 200, headers: { "Content-Type": "application/json" } });
    const failed = await run(responseSchema({ 200: acceptsObject }), response);
    expect(failed.status).toBe(500);
    expect(response.bodyUsed).toBe(false);
    expect(await response.text()).toBe("{}");
  });

  test("validates configuration eagerly", () => {
    expect(() => responseSchema({ 99: acceptsObject })).toThrow();
    expect(() => responseSchema({ 200: acceptsObject }, { maxSize: 0 })).toThrow();
    expect(() => responseSchema({ 200: {} as any })).toThrow();
  });

  test("runs through registered controller guards in the Rossa test pipeline", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ValidResponseController, InvalidResponseController);

    const valid = await app.test(new Request("http://localhost/response-valid"));
    expect(valid.status).toBe(200);
    expect(await valid.json()).toEqual({ id: 7 });

    const invalid = await app.test(new Request("http://localhost/response-invalid"));
    expect(invalid.status).toBe(500);
    expect(await invalid.text()).toBe(
      '{"success":false,"error":"Internal Server Error"}',
    );
  });
});
