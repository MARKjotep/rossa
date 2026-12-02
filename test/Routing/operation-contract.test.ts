import { describe, expect, it } from "bun:test";
import { Methods, Rossa, RouterManager, operation, route, z } from "../../src/index";

const response = z.object({ id: z.string() });
const params = { schema: z.object({ id: z.string() }) };

function spec(operationId: string) {
  return {
    operationId,
    params,
    responses: { "200": { description: "ok", content: { "application/json": { schema: response } } } },
    security: [],
  } as const;
}

function noParamsSpec(operationId: string) {
  return {
    operationId,
    responses: { "200": { description: "ok" } },
    security: [],
  } as const;
}

class ItemBaseController extends Methods {
  @operation(spec("readItem"))
  get() { return new Response(); }
}

@route("/items/:id")
class ItemController extends ItemBaseController {}

@route("/inherited/:id")
class InheritedItemController extends ItemBaseController {}

@route("/override/:id")
class UndocumentedOverrideController extends ItemBaseController {
  get() { return new Response(); }
}

@route("/duplicate-a")
class DuplicateOperationA extends Methods {
  @operation(noParamsSpec("duplicateOperation"))
  get() { return new Response(); }
}

@route("/duplicate-b")
class DuplicateOperationB extends Methods {
  @operation(noParamsSpec("duplicateOperation"))
  get() { return new Response(); }
}

@route("/wire/:id")
class WireInputController extends Methods {
  @operation({
    ...spec("wireInput"),
    body: {
      content: {
        "application/json": {
          codec: "json",
        schema: z.object({ name: z.string().default("anonymous") }),
        wireSchema: {
          type: "object",
          properties: { name: { type: "string" } },
          additionalProperties: false,
        },
        },
      },
    },
  })
  post() { return new Response(); }
}

@route("/operation-dispatch/:id")
class OperationDispatchController extends Methods {
  @operation(spec("operationDispatch"))
  get({ params }: { params: Record<string, string> }) {
    return new Response(params.id);
  }
}

describe("HTTP operation registration contract", () => {
  it("registers a prefixed route descriptor with schemas and explicit security", () => {
    const router = new RouterManager("/api");
    router.register(ItemController);
    const descriptor = router.getHttpOperations()[0]!;

    expect(descriptor).toMatchObject({
      operationId: "readItem",
      method: "GET",
      path: "/api/items/:id",
      params: { wire: { properties: { id: { type: "string" } }, required: ["id"] } },
      responses: { "200": { description: "ok", content: { "application/json": { type: "object" } } } },
      security: [],
    });
    expect(Object.isFrozen(router.getHttpOperations())).toBe(true);
    expect(Object.isFrozen(descriptor)).toBe(true);
    expect(Object.isFrozen(descriptor.params?.wire.properties)).toBe(true);
    expect(() => (descriptor.security as unknown[]).push({ apiKey: [] })).toThrow();
  });

  it("keeps inherited declarations and leaves an undeclared override unannotated", () => {
    const inherited = new RouterManager();
    inherited.register(InheritedItemController);
    expect(inherited.getHttpOperations().map(({ path, operationId }) => ({ path, operationId }))).toEqual([
      { path: "/inherited/:id", operationId: "readItem" },
    ]);

    const overridden = new RouterManager();
    overridden.register(UndocumentedOverrideController);
    expect(overridden.getHttpOperations()).toEqual([]);
  });

  it("does not commit route or descriptor entries when operation IDs collide in a batch", () => {
    const router = new RouterManager();
    expect(() => router.register(DuplicateOperationA, DuplicateOperationB)).toThrow("duplicate operationId");
    expect(router.httpRoutes).toEqual([]);
    expect(router.getHttpOperations()).toEqual([]);
  });

  it("rejects duplicate operation IDs across calls without changing prior registrations", () => {
    const router = new RouterManager();
    router.register(DuplicateOperationA);
    const originalOperations = router.getHttpOperations();
    const originalPaths = router.httpRoutes.map(({ path }) => path);

    expect(() => router.register(DuplicateOperationB)).toThrow("duplicate operationId");
    expect(router.httpRoutes.map(({ path }) => path)).toEqual(originalPaths);
    expect(router.getHttpOperations()).toEqual(originalOperations);
    expect(router.getHttpOperations()).toHaveLength(1);
  });

  it("isolates snapshots between router instances", () => {
    const first = new RouterManager("/one");
    const second = new RouterManager("/two");
    first.register(ItemController);
    second.register(ItemController);
    expect(first.getHttpOperations()[0]?.path).toBe("/one/items/:id");
    expect(second.getHttpOperations()[0]?.path).toBe("/two/items/:id");
    expect(first.getHttpOperations()).not.toBe(second.getHttpOperations());
  });

  it("preserves explicit wire schema for defaulted body inputs", () => {
    const router = new RouterManager();
    router.register(WireInputController);
    const body = router.getHttpOperations()[0]?.body;
    expect(body?.required).toBe(true);
    expect(body?.content["application/json"]?.schema?.wire.required).toBeUndefined();
    expect((body?.content["application/json"]?.schema?.output?.properties as Record<string, unknown>).name).toEqual({ type: "string", default: "anonymous" });
  });

  it("rejects ambiguous query/header shapes, malformed required names, and invalid media declarations", () => {
    @route("/bad-query-cardinality")
    class BadQuery extends Methods {
      @operation({ ...noParamsSpec("badQueryCardinality"), query: { schema: z.object({ tag: z.array(z.string()) }), fields: { tag: "scalar" } } as any })
      get() { return new Response(); }
    }
    @route("/bad-header-shape")
    class BadHeader extends Methods {
      @operation({ ...noParamsSpec("badHeaderShape"), headers: { schema: z.object({ "x-count": z.number() }) } })
      get() { return new Response(); }
    }
    @route("/bad-required-name/:id")
    class BadRequiredName extends Methods {
      @operation({ ...spec("badRequiredName"), params: { schema: z.object({ id: z.string() }), wireSchema: { type: "object", properties: { id: { type: "string" } }, required: ["missing"] } } })
      get() { return new Response(); }
    }
    @route("/malformed-required/:id")
    class MalformedRequired extends Methods {
      @operation({ ...spec("malformedRequired"), params: { schema: z.object({ id: z.string() }), wireSchema: { type: "object", properties: { id: { type: "string" } }, required: "id" } as any } })
      get() { return new Response(); }
    }
    const invalidBody = (operationId: string, body: unknown) => ({ ...noParamsSpec(operationId), body } as any);
    @route("/bad-media-key")
    class BadMediaKey extends Methods {
      @operation(invalidBody("badMediaKey", { content: { "Application/JSON": { codec: "json", schema: z.object({}) } } }))
      post() { return new Response(); }
    }
    @route("/bad-body-cap")
    class BadBodyCap extends Methods {
      @operation(invalidBody("badBodyCap", { maxBytes: 0, content: { "application/json": { codec: "json", schema: z.object({}) } } }))
      post() { return new Response(); }
    }
    @route("/get-body")
    class GetBody extends Methods {
      @operation(invalidBody("getBody", { content: { "application/json": { codec: "json", schema: z.object({}) } } }))
      get() { return new Response(); }
    }
    @route("/head-body")
    class HeadBody extends Methods {
      @operation(invalidBody("headBody", { content: { "application/json": { codec: "json", schema: z.object({}) } } }))
      head() { return new Response(); }
    }
    for (const controller of [BadQuery, BadHeader, BadRequiredName, MalformedRequired, BadMediaKey, BadBodyCap, GetBody, HeadBody]) {
      expect(() => new RouterManager().register(controller)).toThrow("[Contract Error]");
    }
  });

  it("rejects incomplete or mismatched path parameter declarations atomically", () => {
    @route("/missing/:slug")
    class MissingPathParameter extends Methods {
      @operation(noParamsSpec("missingPathParam"))
      get() { return new Response(); }
    }
    const router = new RouterManager();
    expect(() => router.register(ItemController, MissingPathParameter)).toThrow("must declare params for: slug");
    expect(router.httpRoutes).toEqual([]);
    expect(router.getHttpOperations()).toEqual([]);
  });

  it("rejects decorators on methods outside the discovered HTTP handler set", () => {
    expect(() => {
      @route("/unsupported-operation")
      class UnsupportedOperation extends Methods {
        @operation(noParamsSpec("customOperation"))
        custom() { return new Response(); }
      }
      new RouterManager().register(UnsupportedOperation);
    }).toThrow("decorate an instance HTTP handler named get, post, put, head, delete, patch, or options");

    expect(() => {
      @route("/static-operation")
      class StaticOperation extends Methods {
        @operation(noParamsSpec("staticOperation"))
        static get() { return new Response(); }
      }
      new RouterManager().register(StaticOperation);
    }).toThrow("decorate an instance HTTP handler named get, post, put, head, delete, patch, or options");
  });

  it("keeps an annotated handler on normal dispatch with legacy raw parameter captures", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(OperationDispatchController);

    const response = await app.test(
      new Request("http://localhost/operation-dispatch/a%2Fb"),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("a%2Fb");
    expect(app.getHttpOperations()).toMatchObject([
      { operationId: "operationDispatch", method: "GET", path: "/operation-dispatch/:id" },
    ]);
  });
});
