import { expect, test } from "bun:test";
import { Methods, Rossa, ctx, createGuard, operation, operationInput, route, use, z } from "../../src/index";
import { readBodyWithinLimit } from "../../src/guard/shared/body-cap.util";

const requestInputSpec = {
  operationId: "readOperationInput",
  params: { schema: z.object({ id: z.string() }) },
  query: {
    schema: z.object({ page: z.string().optional(), tag: z.array(z.string()).optional() }),
    fields: { page: "scalar", tag: "repeat" },
  },
  headers: { schema: z.object({ "x-trace-id": z.string().optional() }) },
  responses: { "200": { description: "ok" } },
  security: [],
} as const;

@route("/operation-input/:id")
class RequestInputController extends Methods {
  @operation(requestInputSpec)
  get(context: ctx) {
    const input = operationInput(context, requestInputSpec);
    return context.res.json({
      input,
      legacy: context.params,
    });
  }
}

test("operation input decodes paths, projects repeat queries, and reads headers case-insensitively", async () => {
  const app = new Rossa();
  app.register(RequestInputController);
  const response = await app.test(new Request("http://localhost/operation-input/a%2Fb?page=2&tag=a&tag=b", {
    headers: { "X-Trace-Id": "abc" },
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    input: { params: { id: "a/b" }, query: { page: "2", tag: ["a", "b"] }, headers: { "x-trace-id": "abc" } },
    legacy: { id: "a%2Fb" },
  });
});

test("decoded path validation rejects empty and traversal subsegments but accepts encoded slash segments", async () => {
  const app = new Rossa();
  app.register(RequestInputController);
  for (const segment of ["%2F", "a%2F%2E", "a%2F%2E%2E", "%E0%A4%A"]) {
    const response = await app.test(new Request(`http://localhost/operation-input/${segment}`));
    expect(response.status).toBe(400);
  }
  // WHATWG URL parsing removes stand-alone encoded dot segments before routing.
  for (const segment of ["%2E", "%2E%2E"]) {
    const response = await app.test(new Request(`http://localhost/operation-input/${segment}`));
    expect(response.status).toBe(404);
  }
  const accepted = await app.test(new Request("http://localhost/operation-input/a%2Fb"));
  expect((await accepted.json()).input.params).toEqual({ id: "a/b" });
});

test("operation input rejects duplicate scalar query values before the handler", async () => {
  let called = false;
  @route("/operation-input-duplicate/:id")
  class DuplicateScalarController extends Methods {
    @operation({ ...requestInputSpec, operationId: "duplicateScalarInput" })
    get() { called = true; return new Response("unexpected"); }
  }
  const app = new Rossa();
  app.register(DuplicateScalarController);
  const response = await app.test(new Request("http://localhost/operation-input-duplicate/1?page=a&page=b"));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ success: false, error: "Invalid operation input" });
  expect(called).toBe(false);
});

test("missing optional query and header fields default while required headers reject before defaults", async () => {
  const defaults = {
    operationId: "operationInputDefaults",
    query: {
      schema: z.object({ page: z.string().default("1"), tag: z.array(z.string()).default([]) }),
      wireSchema: {
        type: "object",
        properties: { page: { type: "string" }, tag: { type: "array", items: { type: "string" } } },
      },
      fields: { page: "scalar", tag: "repeat" },
    },
    headers: {
      schema: z.object({ "x-required": z.string(), "x-default": z.string().default("fallback"), "x-optional": z.string().optional() }),
      wireSchema: { type: "object", properties: { "x-required": { type: "string" }, "x-default": { type: "string" }, "x-optional": { type: "string" } }, required: ["x-required"] },
    },
    responses: { "200": { description: "ok" } },
    security: [],
  } as const;
  @route("/operation-defaults")
  class DefaultsController extends Methods {
    @operation(defaults)
    get(context: ctx) { return context.res.json(operationInput(context, defaults)); }
  }
  const app = new Rossa();
  app.register(DefaultsController);
  const missingRequired = await app.test(new Request("http://localhost/operation-defaults"));
  expect(missingRequired.status).toBe(400);
  const present = await app.test(new Request("http://localhost/operation-defaults", { headers: { "x-required": "ok" } }));
  expect(await present.json()).toEqual({ query: { page: "1", tag: [] }, headers: { "x-required": "ok", "x-default": "fallback" } });
});

test("operation input validates JSON after guards and applies validator defaults", async () => {
  const bodySpec = {
    operationId: "createOperationInput",
    body: {
      content: {
        "application/json": {
          codec: "json",
          schema: z.object({ name: z.string().default("draft") }),
          wireSchema: { type: "object", properties: { name: { type: "string" } } },
        },
      },
    },
    responses: { "200": { description: "ok" } },
    security: [],
  } as const;
  @route("/operation-input-body")
  class JsonBodyController extends Methods {
    @operation(bodySpec)
    async post(context: ctx) {
      return context.res.json({ ...operationInput(context, bodySpec), raw: await context.req.text() });
    }
  }
  const app = new Rossa();
  app.register(JsonBodyController);
  const response = await app.test(new Request("http://localhost/operation-input-body", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ body: { contentType: "application/json", value: { name: "draft" } }, raw: "{}" });
});

test("operation body codecs preserve bytes, decode text, and transfer streams", async () => {
  const codecs = {
    operationId: "bodyCodecs",
    body: {
      required: true,
      maxBytes: 8,
      content: {
        "application/octet-stream": { codec: "bytes" },
        "text/plain": { codec: "text", schema: z.string() },
        "application/x-stream": { codec: "stream" },
      },
    },
    responses: { "200": { description: "ok" } },
    security: [],
  } as const;
  @route("/operation-codecs")
  class CodecController extends Methods {
    @operation(codecs)
    post(context: ctx) {
      const body = operationInput(context, codecs).body!;
      return new Response(body.contentType === "application/x-stream"
        ? (body.value as ReadableStream<Uint8Array>)
        : body.value instanceof Uint8Array ? Array.from(body.value).join(",") : String(body.value));
    }
  }
  const app = new Rossa();
  app.register(CodecController);
  const bytes = await app.test(new Request("http://localhost/operation-codecs", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array([0, 255, 1, 2, 3, 4, 5, 6]) }));
  expect(await bytes.text()).toBe("0,255,1,2,3,4,5,6");
  const aboveCap = await app.test(new Request("http://localhost/operation-codecs", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array([0, 255, 1, 2, 3, 4, 5, 6, 7]) }));
  expect(aboveCap.status).toBe(413);
  const text = await app.test(new Request("http://localhost/operation-codecs", { method: "POST", headers: { "content-type": "text/plain; charset=utf-8" }, body: "hello" }));
  expect(await text.text()).toBe("hello");
  const stream = await app.test(new Request("http://localhost/operation-codecs", { method: "POST", headers: { "content-type": "application/x-stream" }, body: "streamed" }));
  expect(await stream.text()).toBe("streamed");
});

test("operation body failures use the stable envelope and skip the handler", async () => {
  let called = false;
  const limited = {
    operationId: "limitedBody",
    body: { required: true, maxBytes: 2, content: { "application/json": { codec: "json", schema: z.object({ ok: z.boolean() }) } } },
    responses: { "200": { description: "ok" } },
    security: [],
  } as const;
  @route("/operation-limited")
  class LimitedController extends Methods {
    @operation(limited)
    post() { called = true; return new Response("unexpected"); }
  }
  const app = new Rossa();
  app.register(LimitedController);
  const unsupported = await app.test(new Request("http://localhost/operation-limited", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }));
  expect(unsupported.status).toBe(415);
  expect(await unsupported.json()).toEqual({ success: false, error: "Unsupported operation media type" });
  const malformed = await app.test(new Request("http://localhost/operation-limited", { method: "POST", headers: { "content-type": "application/json" }, body: "{" }));
  expect(malformed.status).toBe(400);
  expect(await malformed.json()).toEqual({ success: false, error: "Invalid operation input" });
  const oversized = await app.test(new Request("http://localhost/operation-limited", { method: "POST", headers: { "content-type": "application/json" }, body: "123" }));
  expect(oversized.status).toBe(413);
  expect(await oversized.json()).toEqual({ success: false, error: "Operation body too large" });
  expect(called).toBe(false);
});

test("required and optional body distinguish absent, zero-byte, and present payloads", async () => {
  const optionalSpec = { operationId: "optionalBody", body: { required: false, content: { "application/octet-stream": { codec: "bytes" } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  const requiredSpec = { operationId: "requiredBody", body: { required: true, content: { "application/octet-stream": { codec: "bytes" } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  @route("/operation-body-optional")
  class OptionalBodyController extends Methods {
    @operation(optionalSpec)
    post(context: ctx) {
      const input = operationInput(context, optionalSpec);
      return context.res.json({ hasBody: Object.hasOwn(input, "body"), body: input.body });
    }
  }
  @route("/operation-body-required")
  class RequiredBodyController extends Methods {
    @operation(requiredSpec)
    post(context: ctx) { return context.res.json(operationInput(context, requiredSpec)); }
  }
  const app = new Rossa();
  app.register(OptionalBodyController, RequiredBodyController);
  const absentOptional = await app.test(new Request("http://localhost/operation-body-optional", { method: "POST" }));
  expect(await absentOptional.json()).toEqual({ hasBody: true });
  const emptyOptional = await app.test(new Request("http://localhost/operation-body-optional", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array() }));
  expect(await emptyOptional.json()).toEqual({ hasBody: true });
  const absentRequired = await app.test(new Request("http://localhost/operation-body-required", { method: "POST" }));
  expect(absentRequired.status).toBe(400);
  const emptyRequired = await app.test(new Request("http://localhost/operation-body-required", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Uint8Array() }));
  expect(emptyRequired.status).toBe(400);
});

test("UTF-8 charset, malformed bytes, malformed length, and understated observed size are enforced", async () => {
  const textSpec = { operationId: "utf8Body", body: { maxBytes: 3, content: { "text/plain": { codec: "text", schema: z.string() }, "application/json": { codec: "json", schema: z.object({}) } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  @route("/operation-utf8")
  class Utf8Controller extends Methods {
    @operation(textSpec)
    post(context: ctx) { return context.res.json(operationInput(context, textSpec)); }
  }
  const app = new Rossa();
  app.register(Utf8Controller);
  const wrongCharset = await app.test(new Request("http://localhost/operation-utf8", { method: "POST", headers: { "content-type": "text/plain; charset=latin1" }, body: "x" }));
  expect(wrongCharset.status).toBe(415);
  const invalidText = await app.test(new Request("http://localhost/operation-utf8", { method: "POST", headers: { "content-type": "text/plain; charset=utf-8" }, body: new Uint8Array([0xff]) }));
  expect(invalidText.status).toBe(400);
  const invalidJson = await app.test(new Request("http://localhost/operation-utf8", { method: "POST", headers: { "content-type": "application/json" }, body: new Uint8Array([0xff]) }));
  expect(invalidJson.status).toBe(400);
  const malformedLength = await app.test(new Request("http://localhost/operation-utf8", { method: "POST", headers: { "content-type": "text/plain", "content-length": "bad" }, body: "x" }));
  expect(malformedLength.status).toBe(400);
  const understated = await app.test(new Request("http://localhost/operation-utf8", { method: "POST", headers: { "content-type": "text/plain", "content-length": "1" }, body: "four" }));
  expect(understated.status).toBe(413);
});

test("guard rejection precedes operation body reads and compatible legacy reads share exact bytes", async () => {
  const rejected = new Rossa();
  rejected.use(createGuard(async (context) => context.res.error(401, { success: false, error: "denied" }))());
  @route("/operation-guard-order")
  class GuardedBody extends Methods {
    @operation({ operationId: "guardedBody", body: { content: { "application/json": { codec: "json", schema: z.object({}) } } }, responses: { "200": { description: "ok" } }, security: [] })
    post() { return new Response("unexpected"); }
  }
  rejected.register(GuardedBody);
  const guardedRequest = new Request("http://localhost/operation-guard-order", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  const denied = await rejected.test(guardedRequest);
  expect(denied.status).toBe(401);
  expect(guardedRequest.bodyUsed).toBe(false);

  const cacheGuard = createGuard(async (context, next) => {
    const bytes = await readBodyWithinLimit(context.req.request, 1024);
    expect(bytes).not.toBeInstanceOf(Response);
    return next();
  })();
  const cacheSpec = { operationId: "cachedBody", body: { content: { "application/json": { codec: "json", schema: z.object({ value: z.string() }) } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  @route("/operation-cache")
  @use(cacheGuard)
  class CachedBody extends Methods {
    @operation(cacheSpec)
    async post(context: ctx) {
      const input = operationInput(context, cacheSpec);
      return new Response(JSON.stringify({ input, legacy: await context.req.text() }));
    }
  }
  const cached = new Rossa();
  cached.register(CachedBody);
  const result = await cached.test(new Request("http://localhost/operation-cache", { method: "POST", headers: { "content-type": "application/json" }, body: '{"value":"exact"}' }));
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ input: { body: { contentType: "application/json", value: { value: "exact" } } }, legacy: '{"value":"exact"}' });
});

test("async validation-only Standard Schema works and operation input expires after the handler", async () => {
  const asyncString = {
    "~standard": {
      version: 1 as const,
      vendor: "async-fixture",
      validate: async (value: unknown) => value !== null && typeof value === "object" && typeof (value as { id?: unknown }).id === "string"
        ? { value: { id: (value as { id: string }).id.toUpperCase() } }
        : { issues: [{ message: "do not expose this issue" }] },
    },
  };
  const asyncSpec = {
    operationId: "asyncOperationInput",
    params: { schema: asyncString, wireSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
    responses: { "200": { description: "ok" } },
    security: [],
  } as const;
  let captured: ctx | undefined;
  let wrongIdentityRejected = false;
  @route("/operation-async/:id")
  class AsyncInputController extends Methods {
    @operation(asyncSpec)
    get(context: ctx) {
      captured = context;
      try { operationInput(context, { ...asyncSpec }); }
      catch { wrongIdentityRejected = true; }
      return context.res.json(operationInput(context, asyncSpec));
    }
  }
  const app = new Rossa();
  app.register(AsyncInputController);
  const response = await app.test(new Request("http://localhost/operation-async/abc"));
  expect(await response.json()).toEqual({ params: { id: "ABC" } });
  expect(wrongIdentityRejected).toBe(true);
  expect(() => operationInput(captured!, asyncSpec)).toThrow("matching spec during its annotated handler invocation");
  expect(() => operationInput(captured!, { ...asyncSpec })).toThrow("matching spec during its annotated handler invocation");
});

test("consumed or locked streams without the exact-byte cache follow the 500 path", async () => {
  const streamSpec = { operationId: "streamOwnership", body: { content: { "application/x-stream": { codec: "stream" } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  const consume = createGuard(async (context, next) => { await context.req.request.text(); return next(); })();
  @route("/operation-consumed-stream")
  @use(consume)
  class ConsumedStream extends Methods {
    @operation(streamSpec)
    post(context: ctx) { return context.res.json(operationInput(context, streamSpec)); }
  }
  const app = new Rossa();
  app.register(ConsumedStream);
  const consumed = await app.test(new Request("http://localhost/operation-consumed-stream", { method: "POST", headers: { "content-type": "application/x-stream" }, body: "data" }));
  expect(consumed.status).toBe(500);

  const lock = createGuard(async (context, next) => { context.req.request.body!.getReader(); return next(); })();
  const lockedSpec = { ...streamSpec, operationId: "lockedStream" } as const;
  @route("/operation-locked-stream")
  @use(lock)
  class LockedStream extends Methods {
    @operation(lockedSpec)
    post(context: ctx) { return context.res.json(operationInput(context, lockedSpec)); }
  }
  const lockedApp = new Rossa();
  lockedApp.register(LockedStream);
  const locked = await lockedApp.test(new Request("http://localhost/operation-locked-stream", { method: "POST", headers: { "content-type": "application/x-stream" }, body: "data" }));
  expect(locked.status).toBe(500);
});

test("concurrent requests and routers keep operation inputs isolated", async () => {
  const spec = { operationId: "isolatedOperationInput", params: { schema: z.object({ id: z.string() }) }, responses: { "200": { description: "ok" } }, security: [] } as const;
  @route("/operation-isolation/:id")
  class IsolatedController extends Methods {
    @operation(spec)
    async get(context: ctx) {
      const input = operationInput(context, spec);
      await Promise.resolve();
      return context.res.json(input);
    }
  }
  const first = new Rossa();
  const second = new Rossa();
  first.register(IsolatedController);
  second.register(IsolatedController);
  const [left, sameRouter, right] = await Promise.all([
    first.test(new Request("http://localhost/operation-isolation/left")),
    first.test(new Request("http://localhost/operation-isolation/same-router")),
    second.test(new Request("http://localhost/operation-isolation/right")),
  ]);
  expect(await left.json()).toEqual({ params: { id: "left" } });
  expect(await sameRouter.json()).toEqual({ params: { id: "same-router" } });
  expect(await right.json()).toEqual({ params: { id: "right" } });
});

test("registered runtime config stays aligned with the frozen descriptor after source mutation", async () => {
  const mutableSpec: any = {
    operationId: "capturedRuntimeConfig",
    query: {
      schema: z.object({ tag: z.string().optional() }),
      wireSchema: { type: "object", properties: { tag: { type: "string" } } },
      fields: { tag: "scalar" },
    },
    body: { maxBytes: 64, content: { "application/json": { codec: "json", schema: z.object({ name: z.string() }) } } },
    responses: { "200": { description: "ok" } },
    security: [],
  };
  @route("/operation-captured-config")
  class CapturedConfig extends Methods {
    @operation(mutableSpec)
    post(context: ctx) { return context.res.json(operationInput(context, mutableSpec)); }
  }
  const app = new Rossa();
  app.register(CapturedConfig);
  const descriptor = app.getHttpOperations()[0]!;
  mutableSpec.query.fields.tag = "repeat";
  mutableSpec.query.schema = z.object({ tag: z.array(z.string()).optional() });
  mutableSpec.body.maxBytes = 1;
  mutableSpec.body.content["application/json"].codec = "bytes";
  mutableSpec.body.content["application/json"].schema = z.object({ changed: z.boolean() });

  expect(descriptor.query?.fields?.tag).toBe("scalar");
  const duplicate = await app.test(new Request("http://localhost/operation-captured-config?tag=a&tag=b", { method: "POST" }));
  expect(duplicate.status).toBe(400);
  const accepted = await app.test(new Request("http://localhost/operation-captured-config?tag=a", { method: "POST", headers: { "content-type": "application/json" }, body: '{"name":"original"}' }));
  expect(await accepted.json()).toEqual({ query: { tag: "a" }, body: { contentType: "application/json", value: { name: "original" } } });
});

test("optional empty buffered body without media is undefined; required empty body is 400", async () => {
  const optional = { operationId: "optionalEmptyNoMedia", body: { required: false, content: { "application/octet-stream": { codec: "bytes" } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  const required = { operationId: "requiredEmptyNoMedia", body: { required: true, content: { "application/octet-stream": { codec: "bytes" } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  @route("/operation-no-media-optional")
  class OptionalNoMedia extends Methods {
    @operation(optional)
    post(context: ctx) { const input = operationInput(context, optional); return context.res.json({ hasBody: Object.hasOwn(input, "body"), body: input.body }); }
  }
  @route("/operation-no-media-required")
  class RequiredNoMedia extends Methods {
    @operation(required)
    post(context: ctx) { return context.res.json(operationInput(context, required)); }
  }
  const app = new Rossa();
  app.register(OptionalNoMedia, RequiredNoMedia);
  const emptyOptional = await app.test(new Request("http://localhost/operation-no-media-optional", { method: "POST", body: new Uint8Array() }));
  expect(await emptyOptional.json()).toEqual({ hasBody: true });
  const emptyRequired = await app.test(new Request("http://localhost/operation-no-media-required", { method: "POST", body: new Uint8Array() }));
  expect(emptyRequired.status).toBe(400);
});

test("observed cap wins over unsupported media and stream length bypasses buffered maxBytes", async () => {
  const config = { operationId: "bodyPrecedence", body: { maxBytes: 2, content: { "application/x-stream": { codec: "stream" }, "application/json": { codec: "json", schema: z.object({}) } } }, responses: { "200": { description: "ok" } }, security: [] } as const;
  @route("/operation-precedence")
  class Precedence extends Methods {
    @operation(config)
    async post(context: ctx) {
      const body = operationInput(context, config).body!;
      if (body.contentType === "application/x-stream") return new Response(await new Response(body.value as ReadableStream<Uint8Array>).text());
      return new Response("buffered");
    }
  }
  const app = new Rossa();
  app.register(Precedence);
  const overCapUnsupported = await app.test(new Request("http://localhost/operation-precedence", { method: "POST", headers: { "content-type": "application/unknown" }, body: "three" }));
  expect(overCapUnsupported.status).toBe(413);
  const stream = await app.test(new Request("http://localhost/operation-precedence", { method: "POST", headers: { "content-type": "application/x-stream", "content-length": "3" }, body: "abc" }));
  expect(stream.status).toBe(200);
  expect(await stream.text()).toBe("abc");
});
