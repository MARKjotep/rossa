import { describe, expect, it } from "bun:test";
import { createGuard, Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

const encoder = new TextEncoder();

const bytesOf = (value: string): Uint8Array => encoder.encode(value);

const bodyBytes = async (response: Response): Promise<Uint8Array> =>
  new Uint8Array(await response.arrayBuffer());

const setCookieHeaders = (headers: Headers): string[] => {
  const withGetter = headers as Headers & { getSetCookie?: () => string[] };
  if (withGetter.getSetCookie) return withGetter.getSetCookie();
  const value = headers.get("set-cookie");
  return value ? [value] : [];
};

const MULTIBYTE = "héllo ✓ 世界";

@route("/assembly/:kind")
class Assembly extends Methods {
  get({ params, res }: ctx): Response {
    switch (params.kind) {
      case "ascii":
        return res.text("hello");
      case "multibyte":
        return res.text(MULTIBYTE);
      case "multibyte-json":
        return res.json({ label: MULTIBYTE });
      case "json-null":
        return res.json(null as unknown as Record<string, any>);
      case "json-to-undefined":
        return res.json({ toJSON: () => undefined });
      case "empty":
        return res.text();
      case "created":
        return res.status(201).text("created");
      case "error":
        return res.error(503, { ok: false });
      case "override":
        return res
          .header({ "content-TYPE": "text/csv; charset=utf-16" })
          .text("a,b");
      case "custom-header":
        return res.header({ "X-Custom": "value" }).text("with header");
      case "cookies":
        return res.setCookie("one", "1").setCookie("two", "2").text("cookies");
      case "lone-surrogate":
        return res.text("\uD800");
      default:
        return res.text("fallback");
    }
  }
}

@route("/guard-header")
class GuardHeader extends Methods {
  get({ res }: ctx): Response {
    return res.text("guarded body");
  }
}

const makeApp = (encoding: "none" | "br" = "none"): Rossa => {
  const app = new Rossa({ Encoding: encoding });
  app.register(Assembly);
  app.register(GuardHeader);
  return app;
};

const testRequest = (app: Rossa, path: string, headers?: HeadersInit) =>
  app.test(
    new Request(`http://localhost${path}`, headers ? { headers } : undefined),
  );

const expectTextWire = async (
  response: Response,
  status: number,
  contentType: string,
  body: string,
) => {
  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toBe(contentType);
  expect(response.headers.get("content-length")).toBe(
    String(bytesOf(body).byteLength),
  );
  expect(await bodyBytes(response)).toEqual(bytesOf(body));
};

describe("response assembly fast path", () => {
  it("preserves ASCII text status, content type, length and bytes", async () => {
    const app = makeApp();
    await expectTextWire(
      await testRequest(app, "/assembly/ascii"),
      200,
      "text/plain; charset=utf-8",
      "hello",
    );
  });

  it("counts UTF-8 bytes rather than string length for multibyte text", async () => {
    const app = makeApp();
    const response = await testRequest(app, "/assembly/multibyte");
    expect(MULTIBYTE.length).not.toBe(bytesOf(MULTIBYTE).byteLength);
    await expectTextWire(
      response,
      200,
      "text/plain; charset=utf-8",
      MULTIBYTE,
    );
  });

  it("counts UTF-8 bytes for multibyte JSON", async () => {
    const app = makeApp();
    const serialized = JSON.stringify({ label: MULTIBYTE });
    const response = await testRequest(app, "/assembly/multibyte-json");
    expect(response.headers.get("content-type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(response.headers.get("content-length")).toBe(
      String(bytesOf(serialized).byteLength),
    );
    expect(await bodyBytes(response)).toEqual(bytesOf(serialized));
  });

  it("preserves the existing empty-body behavior for JSON null", async () => {
    const response = await testRequest(makeApp(), "/assembly/json-null");
    expect(response.headers.get("content-length")).toBe("0");
    expect(await bodyBytes(response)).toEqual(new Uint8Array());
  });

  it("preserves the empty-body behavior when toJSON returns undefined", async () => {
    const response = await testRequest(makeApp(), "/assembly/json-to-undefined");
    expect(response.headers.get("content-length")).toBe("0");
    expect(await bodyBytes(response)).toEqual(new Uint8Array());
  });

  it("emits an explicit zero length for an empty body", async () => {
    const app = makeApp();
    const response = await testRequest(app, "/assembly/empty");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(response.headers.get("content-length")).toBe("0");
    expect(await bodyBytes(response)).toEqual(new Uint8Array());
  });

  it("preserves non-200 statuses for text and JSON error helpers", async () => {
    const app = makeApp();
    await expectTextWire(
      await testRequest(app, "/assembly/created"),
      201,
      "text/plain; charset=utf-8",
      "created",
    );

    const error = await testRequest(app, "/assembly/error");
    const serialized = JSON.stringify({ ok: false });
    expect(error.status).toBe(503);
    expect(error.headers.get("content-type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(error.headers.get("content-length")).toBe(
      String(bytesOf(serialized).byteLength),
    );
    expect(await bodyBytes(error)).toEqual(bytesOf(serialized));
  });

  it("honors a mixed-case Content-Type override through the sanitized path", async () => {
    const app = makeApp();
    const response = await testRequest(app, "/assembly/override");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-16");
    expect(response.headers.get("content-length")).toBe(
      String(bytesOf("a,b").byteLength),
    );
    expect(await bodyBytes(response)).toEqual(bytesOf("a,b"));
  });

  it("keeps custom headers on the sanitized path with defaults intact", async () => {
    const app = makeApp();
    const response = await testRequest(app, "/assembly/custom-header");
    expect(response.headers.get("x-custom")).toBe("value");
    await expectTextWire(
      response,
      200,
      "text/plain; charset=utf-8",
      "with header",
    );
  });

  it("keeps every repeated Set-Cookie field on the sanitized path", async () => {
    const app = makeApp();
    const response = await testRequest(app, "/assembly/cookies");
    const cookies = setCookieHeaders(response.headers);
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toContain("one=1");
    expect(cookies[1]).toContain("two=2");
    await expectTextWire(
      response,
      200,
      "text/plain; charset=utf-8",
      "cookies",
    );
  });

  it("replaces lone surrogates exactly like the shared UTF-8 encoder", async () => {
    const app = makeApp();
    const response = await testRequest(app, "/assembly/lone-surrogate");
    const expected = encoder.encode("\uD800");
    expect(expected.byteLength).toBe(3);
    expect(expected).toEqual(new Uint8Array([0xef, 0xbf, 0xbd]));
    expect(response.headers.get("content-length")).toBe("3");
    expect(await bodyBytes(response)).toEqual(expected);
  });

  it("takes the identity fast path when compression is configured but not negotiated", async () => {
    const app = makeApp("br");
    const response = await testRequest(app, "/assembly/ascii");
    expect(response.headers.has("content-encoding")).toBe(false);
    await expectTextWire(
      response,
      200,
      "text/plain; charset=utf-8",
      "hello",
    );
  });

  it("keeps headers set by a global guard on the sanitized path", async () => {
    const app = makeApp();
    const setHeader = createGuard(async (ctx, next) => {
      ctx.res.header({ "X-Guard": "set" });
      return await next();
    })();
    app.use(setHeader);

    const response = await testRequest(app, "/guard-header");
    expect(response.headers.get("x-guard")).toBe("set");
    await expectTextWire(
      response,
      200,
      "text/plain; charset=utf-8",
      "guarded body",
    );
  });

  it("matches listener wire output for identity bodies", async () => {
    const app = makeApp();
    const server = app.serve({
      hostname: "127.0.0.1",
      port: await getFreePort(),
    });

    try {
      const origin = `http://127.0.0.1:${server.port}`;
      const cases = [
        ["/assembly/ascii", "hello"],
        ["/assembly/multibyte", MULTIBYTE],
        ["/assembly/empty", ""],
      ] as const;

      for (const [path, expected] of cases) {
        const socketless = await testRequest(app, path);
        const socketlessBytes = await bodyBytes(socketless);
        expect(socketlessBytes).toEqual(bytesOf(expected));

        const wire = await fetch(origin + path);
        expect(wire.status).toBe(socketless.status);
        expect(wire.headers.get("content-type")).toBe(
          socketless.headers.get("content-type"),
        );
        expect(wire.headers.get("content-length")).toBe(
          String(socketlessBytes.byteLength),
        );
        expect(await bodyBytes(wire)).toEqual(socketlessBytes);
      }
    } finally {
      await server.stop(true);
    }
  });

  it("keeps guard-set headers on a 404 handled by the request builder", async () => {
    const app = makeApp();
    const setHeader = createGuard(async (ctx, next) => {
      ctx.res.header({ "X-Guard": "404" });
      return await next();
    })();
    app.use(setHeader);

    const response = await testRequest(app, "/missing-route");
    expect(response.status).toBe(404);
    expect(response.headers.get("x-guard")).toBe("404");
  });
});
