import { describe, expect, it } from "bun:test";
import { generateOpenAPIDocument, openAPIDocsHTML } from "../../src/contracts/openapi";
import type { HttpOperationDescriptor } from "../../src/contracts/operation.contract";
import type { OpenAPIRouterSnapshot } from "../../src/contracts/openapi";
import { Methods, RouterManager, operation, route } from "../../src/index";

@route("/atomic/:id")
class AtomicController extends Methods {
  @operation({ operationId: "atomicRead", params: { schema: { "~standard": { version: 1, vendor: "test", validate: (value: unknown) => ({ value }) } }, wireSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } }, responses: { "200": { description: "ok" } }, security: [] })
  get() { return new Response(); }
}

@route("/undocumented")
class UndocumentedController extends Methods {
  get() { return new Response(); }
}

function descriptor(overrides: Partial<HttpOperationDescriptor> = {}): HttpOperationDescriptor {
  return {
    operationId: "readItem",
    method: "GET",
    path: "/items/:id",
    params: {
      wire: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      fields: { id: { required: true } },
    },
    query: {
      wire: { type: "object", properties: { tag: { type: "string" } } },
      fields: { tag: "repeat" },
    },
    body: {
      content: {
        "application/json": { codec: "json", schema: { wire: { type: "object", properties: { name: { type: "string" } } } } },
        "application/octet-stream": { codec: "bytes" },
      },
      required: true,
      maxBytes: 1024,
    },
    responses: {
      "200": { description: "item found", content: { "application/json": { $ref: "#/components/schemas/Item" } } },
      "404": { description: "item missing" },
    },
    security: [{ bearerAuth: [] }],
    tags: ["items"],
    summary: "Read an item",
    description: "Returns the requested item and its declared status variants.",
    deprecated: true,
    examples: { basic: { id: "one" } },
    components: { Item: { type: "object", properties: { id: { type: "string" } } } },
    ...overrides,
  };
}

const options = {
  title: "Example API",
  version: "1.0.0",
  servers: [{ url: "https://api.example.test" }],
  securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
};

function reverseObjectMaps(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseObjectMaps);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reverseObjectMaps(entry)]));
  }
  return value;
}

describe("OpenAPI 3.1 generation", () => {
  it("emits byte-stable JSON across equivalent reordered operations and object maps", () => {
    const first = descriptor();
    const secondBase = descriptor({ operationId: "writeOther", method: "POST", path: "/other", security: [{ apiKeyAuth: [] }], components: { Other: { type: "object", properties: { alpha: { type: "string" }, beta: { type: "number" } } } } });
    const { params: _params, ...second } = secondBase;
    const snapshot: OpenAPIRouterSnapshot = {
      operations: [first, second],
      routes: [{ path: first.path, methods: [first.method] }, { path: second.path, methods: [second.method] }],
    };
    const schemes = {
      bearerAuth: { type: "http", scheme: "bearer" },
      apiKeyAuth: { type: "apiKey", in: "header", name: "x-key" },
    };
    const firstOutput = JSON.stringify(generateOpenAPIDocument(snapshot, { ...options, securitySchemes: schemes }));
    const reorderedSnapshot = reverseObjectMaps({ ...snapshot, operations: [...snapshot.operations].reverse(), routes: [...snapshot.routes].reverse() }) as OpenAPIRouterSnapshot;
    const reorderedOptions = reverseObjectMaps({ ...options, securitySchemes: schemes }) as typeof options;
    const secondOutput = JSON.stringify(generateOpenAPIDocument(reorderedSnapshot, reorderedOptions));
    expect(secondOutput).toBe(firstOutput);
  });

  it("captures operation descriptors and ordered route facts atomically without runtime closures", () => {
    const router = new RouterManager();
    router.register(AtomicController, UndocumentedController);
    const snapshot = router.getOpenAPISnapshot();
    expect(snapshot.operations.map((item) => item.operationId)).toEqual(["atomicRead"]);
    expect(snapshot.routes).toEqual([
      { path: "/atomic/:id", methods: ["GET", "OPTIONS"] },
      { path: "/undocumented", methods: ["GET", "OPTIONS"] },
    ]);
    expect(JSON.stringify(snapshot)).not.toMatch(/handler|guard|validate|request/i);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.routes[0])).toBe(true);
  });

  it("generates a document from descriptors while carrying media, response variants, and metadata", async () => {
    const document = generateOpenAPIDocument({
      operations: [descriptor()],
      routes: [{ path: "/items/:id", methods: ["GET"] }, { path: "/hidden", methods: ["POST"] }],
    }, options);
    expect(document.openapi).toBe("3.1.0");
    const paths = document.paths as Record<string, Record<string, any>>;
    expect(paths["/items/{id}"]!.get).toMatchObject({
      operationId: "readItem",
      tags: ["items"],
      description: "Returns the requested item and its declared status variants.",
      deprecated: true,
      security: [{ bearerAuth: [] }],
      requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
      responses: { "200": { description: "item found" }, "404": { description: "item missing" } },
      "x-rossa-examples": { basic: { id: "one" } },
    });
    expect(paths["/items/{id}"]!.get.parameters).toContainEqual({ name: "tag", in: "query", required: false, schema: { type: "string" }, style: "form", explode: true });
    expect((document.components as any).schemas.Item).toEqual(descriptor().components!.Item);
    expect(document).toEqual(await Bun.file(new URL("./openapi.fixture.json", import.meta.url)).json());
  });

  it("rejects unknown schemes, unresolved local refs and external refs with field locations", () => {
    expect(() => generateOpenAPIDocument({ operations: [descriptor({ security: [{ missing: [] }] })], routes: [{ path: "/items/:id", methods: ["GET"] }] }, options)).toThrow("operation readItem.security[0].missing");
    expect(() => generateOpenAPIDocument({ operations: [descriptor({ security: [{ toString: [] }] })], routes: [{ path: "/items/:id", methods: ["GET"] }] }, { ...options, securitySchemes: {} })).toThrow("operation readItem.security[0].toString");
    const missingRef = descriptor({ responses: { "200": { description: "ok", content: { "application/json": { $ref: "#/components/schemas/Absent" } } } } });
    const inheritedRef = descriptor({ responses: { "200": { description: "ok", content: { "application/json": { $ref: "#/components/schemas/toString" } } } } });
    const externalRef = descriptor({ responses: { "200": { description: "ok", content: { "application/json": { $ref: "https://example.test/schema" } } } } });
    const routes = [{ path: "/items/:id", methods: ["GET"] }];
    expect(() => generateOpenAPIDocument({ operations: [missingRef], routes }, options)).toThrow("unresolved reference");
    expect(() => generateOpenAPIDocument({ operations: [inheritedRef], routes }, options)).toThrow("unresolved reference");
    expect(() => generateOpenAPIDocument({ operations: [externalRef], routes }, options)).toThrow("only local references are supported");
  });

  it("validates component keys and safely supports inherited-looking valid names", () => {
    const { params: _params, ...base } = descriptor();
    const constructorComponent: HttpOperationDescriptor = {
      ...base,
      components: { constructor: { type: "string" } },
      responses: { "200": { description: "ok", content: { "application/json": { $ref: "#/components/schemas/constructor" } } } },
    };
    const document = generateOpenAPIDocument({ operations: [constructorComponent], routes: [{ path: "/items/:id", methods: ["GET"] }] }, options);
    expect((document.components as any).schemas.constructor).toEqual({ type: "string" });
    expect(() => generateOpenAPIDocument({
      operations: [descriptor({ components: { "bad/name": { type: "string" } } })],
      routes: [{ path: "/items/:id", methods: ["GET"] }],
    }, options)).toThrow("operation readItem.components.bad/name");
    expect(() => generateOpenAPIDocument({ operations: [descriptor({ security: [{ "bad/name": [] }] })], routes: [{ path: "/items/:id", methods: ["GET"] }] }, { ...options, securitySchemes: { "bad/name": { type: "http", scheme: "bearer" } } })).toThrow("components.securitySchemes.bad/name");
  });

  it("rejects template-equivalent paths and dispatch-order shadows", () => {
    expect(() => generateOpenAPIDocument({ operations: [descriptor()], routes: [{ path: "/items/:id", methods: ["GET"] }, { path: "/items/:name", methods: ["GET"] }] }, options)).toThrow("template-equivalent");
    expect(() => generateOpenAPIDocument({
      operations: [descriptor({ path: "/items/:id" })],
      routes: [{ path: "/items/fixed", methods: ["GET"] }, { path: "/items/:id", methods: ["GET"] }],
    }, options)).toThrow("undocumented route");
    const { params: _params, ...base } = descriptor();
    const fixedOperation: HttpOperationDescriptor = { ...base, operationId: "readFixed", path: "/items/fixed" };
    const concreteFirst = generateOpenAPIDocument({
      operations: [fixedOperation, descriptor()],
      routes: [{ path: "/items/fixed", methods: ["GET"] }, { path: "/items/:id", methods: ["GET"] }],
    }, options);
    expect((concreteFirst.paths as any)["/items/fixed"].get.operationId).toBe("readFixed");
    expect((concreteFirst.paths as any)["/items/{id}"].get.operationId).toBe("readItem");
    expect(() => generateOpenAPIDocument({
      operations: [descriptor(), fixedOperation],
      routes: [{ path: "/items/:id", methods: ["GET"] }, { path: "/items/fixed", methods: ["GET"] }],
    }, options)).toThrow("OpenAPI path precedence");
  });

  it("projects byte and stream request bodies as binary strings", () => {
    const document = generateOpenAPIDocument({
      operations: [descriptor({ method: "POST", body: { required: true, maxBytes: 10, content: { "application/octet-stream": { codec: "bytes" }, "application/x-stream": { codec: "stream" } } } })],
      routes: [{ path: "/items/:id", methods: ["POST"] }],
    }, options);
    const operation = (document.paths as any)["/items/{id}"].post;
    expect(operation.requestBody.content["application/octet-stream"].schema).toEqual({ type: "string", format: "binary" });
    expect(operation.requestBody.content["application/x-stream"].schema).toEqual({ type: "string", format: "binary" });
  });

  it("returns a safe UI shell for caller supplied HTTP URLs without mounting a route", async () => {
    const response = openAPIDocsHTML("https://api.example/openapi.json?x=\"<&", "https://cdn.example/ui.js");
    const html = await response.text();
    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(html).toContain("%22%3C&amp;");
    expect(html).toContain("<redoc spec-url=");
    expect(html).toContain("<script src=\"https://cdn.example/ui.js\"></script>");
    expect(() => openAPIDocsHTML("javascript:alert(1)", "https://cdn.example/ui.js")).toThrow("must use HTTP or HTTPS");
  });
});
