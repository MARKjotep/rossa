import type { HttpOperationDescriptor, OperationJSONSchema } from "./operation.contract";

export interface HttpRouteFact {
  readonly path: string;
  readonly methods: readonly string[];
}

export interface OpenAPIRouterSnapshot {
  readonly operations: readonly HttpOperationDescriptor[];
  readonly routes: readonly HttpRouteFact[];
}

export interface OpenAPIDocumentOptions {
  readonly title: string;
  readonly version: string;
  readonly description?: string;
  readonly servers?: readonly { readonly url: string; readonly description?: string }[];
  readonly securitySchemes?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

type JsonObject = Record<string, unknown>;
const COMPONENT_KEY = /^[a-zA-Z0-9._-]+$/;
const hasOwn = (value: object, key: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(value, key);
const nullRecord = (): JsonObject => Object.create(null) as JsonObject;

const asObject = (value: unknown): JsonObject | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : undefined;
const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

function canonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalJson);
  const object = asObject(value);
  if (!object) return value;
  return Object.fromEntries(Object.keys(object).sort(compareText).map((key) => [key, canonicalJson(object[key])]));
}

function stableJson(value: unknown): string {
  return JSON.stringify(canonicalJson(value));
}

function fail(location: string, message: string): never {
  throw new Error(`[OpenAPI Error] ${location}: ${message}`);
}

function openApiPath(path: string): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

function templateShape(path: string): string {
  return path.split("/").map((segment) => /^:[A-Za-z0-9_]+$/.test(segment) ? ":" : segment).join("/");
}

function pathsOverlap(left: string, right: string): boolean {
  const a = left.split("/");
  const b = right.split("/");
  if (a.length !== b.length) return false;
  return a.every((part, index) => part.startsWith(":") || b[index]?.startsWith(":") || part === b[index]);
}

function validateRefs(value: unknown, root: JsonObject, location: string): void {
  if (Array.isArray(value)) {
    value.forEach((child, index) => validateRefs(child, root, `${location}[${index}]`));
    return;
  }
  const object = asObject(value);
  if (!object) return;
  if (typeof object.$ref === "string") {
    if (!object.$ref.startsWith("#/")) fail(`${location}.$ref`, `only local references are supported; received ${object.$ref}.`);
    let cursor: unknown = root;
    for (const segment of object.$ref.slice(2).split("/")) {
      const key = segment.replace(/~1/g, "/").replace(/~0/g, "~");
      if ((cursor === null || (typeof cursor !== "object" && typeof cursor !== "function")) || !hasOwn(cursor, key)) {
        fail(`${location}.$ref`, `unresolved reference ${object.$ref}.`);
      }
      cursor = (cursor as Record<string, unknown>)[key];
    }
  }
  for (const [key, child] of Object.entries(object)) validateRefs(child, root, `${location}.${key}`);
}

function validateSecurity(operation: HttpOperationDescriptor, schemes: JsonObject): void {
  for (const [index, requirement] of operation.security.entries()) {
    for (const name of Object.keys(requirement)) {
      if (!hasOwn(schemes, name) || !schemes[name]) fail(`operation ${operation.operationId}.security[${index}].${name}`, "security scheme is not declared in document options.");
    }
  }
}

function schemaParams(
  schema: OperationJSONSchema | undefined,
  location: string,
  inValue: "path" | "query" | "header",
  queryFields?: Readonly<Record<string, "scalar" | "repeat">>,
): JsonObject[] {
  if (!schema) return [];
  const properties = asObject(schema.properties);
  if (!properties) return [];
  const required = Array.isArray(schema.required) ? schema.required : [];
  return Object.keys(properties).sort(compareText).map((name) => {
    const value = properties[name];
    const parameterSchema = asObject(value);
    if (!parameterSchema) fail(`${location}.${name}`, "parameter schema must be an object.");
    return {
      name,
      in: inValue,
      required: inValue === "path" || required.includes(name),
      schema: parameterSchema,
      ...(inValue === "query" ? { style: "form", explode: queryFields?.[name] === "repeat" } : {}),
    };
  });
}

function validateMedia(content: unknown, location: string): asserts content is JsonObject {
  const object = asObject(content);
  if (!object) fail(location, "content must be an object keyed by supported media types.");
  for (const media of Object.keys(object)) {
    if (!/^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+(?:\s*;\s*[\w!#$&^_.+-]+=[\w!#$&^_.+-]+)*$/.test(media)) {
      fail(`${location}.${media}`, "unsupported media type key.");
    }
  }
}

/** Generate a deterministic OpenAPI 3.1 document and reject invalid routing or schema references. */
export function generateOpenAPIDocument(snapshot: OpenAPIRouterSnapshot, options: OpenAPIDocumentOptions): JsonObject {
  if (!options || typeof options.title !== "string" || !options.title || typeof options.version !== "string" || !options.version) {
    fail("info", "title and version are required strings.");
  }
  const schemes = nullRecord();
  for (const [name, scheme] of Object.entries(options.securitySchemes ?? {})) {
    if (!COMPONENT_KEY.test(name)) fail(`components.securitySchemes.${name}`, "component name must match ^[a-zA-Z0-9._-]+$.");
    schemes[name] = scheme;
  }
  const routeByOperation = new Map<string, HttpRouteFact>();
  const descriptorIds = new Set<string>();
  for (let index = 0; index < snapshot.routes.length; index += 1) {
    const route = snapshot.routes[index]!;
    for (const later of snapshot.routes.slice(index + 1)) {
      if (templateShape(route.path) === templateShape(later.path) && route.path !== later.path) {
        fail(`route ${later.path}`, `template-equivalent route conflicts with earlier ${route.path}.`);
      }
    }
  }
  for (const operation of snapshot.operations) {
    const fact = snapshot.routes.find((route) => route.methods.includes(operation.method) && route.path === operation.path);
    if (!fact) fail(`operation ${operation.operationId}`, `route ${operation.method} ${operation.path} is missing from the router snapshot.`);
    routeByOperation.set(operation.operationId, fact);
    if (descriptorIds.has(operation.operationId)) fail(`operation ${operation.operationId}.operationId`, "duplicate operationId.");
    descriptorIds.add(operation.operationId);
    validateSecurity(operation, schemes);
  }

  const allPaths = new Map<string, string>();
  const componentSchemas = nullRecord();
  for (const operation of snapshot.operations) {
    const path = openApiPath(operation.path);
    const shape = templateShape(operation.path);
    const previousShape = allPaths.get(shape);
    if (previousShape && previousShape !== operation.path) {
      fail(`route ${operation.method} ${operation.path}`, `template-equivalent route conflicts with ${previousShape}.`);
    }
    allPaths.set(shape, operation.path);
    for (const [name, schema] of Object.entries(operation.components ?? {})) {
      if (!COMPONENT_KEY.test(name)) fail(`operation ${operation.operationId}.components.${name}`, "component name must match ^[a-zA-Z0-9._-]+$.");
      if (hasOwn(componentSchemas, name) && stableJson(componentSchemas[name]) !== stableJson(schema)) {
        fail(`operation ${operation.operationId}.components.${name}`, "component schema conflicts with another declaration.");
      }
      componentSchemas[name] = schema;
    }
    // Keep a path placeholder's wire schema usable as an object schema. Unsupported projections
    // are rejected at registration; here we require every exposed projection to be JSON Schema.
    for (const [location, projection] of Object.entries({ params: operation.params?.wire, query: operation.query?.wire, headers: operation.headers?.wire })) {
      if (projection && !asObject(projection)) fail(`operation ${operation.operationId}.${location}`, "unsupported schema projection.");
    }
    if (operation.body) {
      for (const [media, body] of Object.entries(operation.body.content)) {
        if (!["json", "text", "bytes", "stream"].includes(body.codec)) fail(`operation ${operation.operationId}.requestBody.${media}`, `unsupported codec ${body.codec}.`);
        if (body.schema && !asObject(body.schema.wire)) fail(`operation ${operation.operationId}.requestBody.${media}.schema`, "unsupported schema projection.");
      }
    }
    for (const [status, response] of Object.entries(operation.responses)) {
      if (!/^([1-5][0-9]{2})$/.test(status)) fail(`operation ${operation.operationId}.responses.${status}`, "only concrete HTTP status codes are supported.");
      if (response.content) validateMedia(response.content, `operation ${operation.operationId}.responses.${status}.content`);
    }
  }

  const paths: JsonObject = {};
  const methodToOpenApi: Record<string, string> = { GET: "get", POST: "post", PUT: "put", HEAD: "head", DELETE: "delete", PATCH: "patch", OPTIONS: "options" };
  for (const operation of snapshot.operations) {
    const route = routeByOperation.get(operation.operationId)!;
    for (const earlier of snapshot.routes.slice(0, snapshot.routes.indexOf(route))) {
      if (!earlier.methods.includes(operation.method) || !pathsOverlap(earlier.path, route.path)) continue;
      if (templateShape(earlier.path) === templateShape(route.path)) continue;
      const earlierIsDocumented = snapshot.operations.some((candidate) => candidate.method === operation.method && candidate.path === earlier.path);
      const earlierIsLiteral = !earlier.path.split("/").some((segment) => segment.startsWith(":"));
      const currentIsLiteral = !route.path.split("/").some((segment) => segment.startsWith(":"));
      if (!earlierIsDocumented) {
        fail(`operation ${operation.operationId} route ${operation.method} ${route.path}`, `dispatch is shadowed by earlier undocumented route ${operation.method} ${earlier.path}.`);
      }
      if (earlierIsLiteral && !currentIsLiteral) continue;
      fail(`operation ${operation.operationId} route ${operation.method} ${route.path}`, `OpenAPI path precedence and dispatch order disagree with earlier ${operation.method} ${earlier.path}.`);
    }

    const path = openApiPath(operation.path);
    const item = asObject(paths[path]) ?? {};
    const method = methodToOpenApi[operation.method];
    if (!method) fail(`operation ${operation.operationId}.method`, `unsupported OpenAPI method ${operation.method}.`);
    if (item[method]) fail(`operation ${operation.operationId}`, `duplicate ${operation.method} ${path} operation.`);
    const parameters = [
      ...schemaParams(operation.params?.wire, `operation ${operation.operationId}.params`, "path"),
      ...schemaParams(operation.query?.wire, `operation ${operation.operationId}.query`, "query", operation.query?.fields),
      ...schemaParams(operation.headers?.wire, `operation ${operation.operationId}.headers`, "header"),
    ];
    const requestContent: JsonObject = {};
    for (const [media, body] of Object.entries(operation.body?.content ?? {})) {
      validateMedia({ [media]: body }, `operation ${operation.operationId}.requestBody.content`);
      requestContent[media] = body.schema
        ? { schema: body.schema.wire }
        : body.codec === "bytes" || body.codec === "stream"
          ? { schema: { type: "string", format: "binary" } }
          : fail(`operation ${operation.operationId}.requestBody.${media}.schema`, `codec ${body.codec} requires a declared schema projection.`);
    }
    const responses: JsonObject = {};
    for (const [status, response] of Object.entries(operation.responses)) {
      const content: JsonObject = {};
      for (const [media, schema] of Object.entries(response.content ?? {})) content[media] = { schema };
      responses[status] = { description: response.description, ...(Object.keys(content).length ? { content } : {}) };
    }
    item[method] = {
      operationId: operation.operationId,
      ...(operation.tags ? { tags: operation.tags } : {}),
      ...(operation.summary ? { summary: operation.summary } : {}),
      ...(operation.description ? { description: operation.description } : {}),
      ...(operation.deprecated === undefined ? {} : { deprecated: operation.deprecated }),
      ...(parameters.length ? { parameters } : {}),
      ...(operation.security.length ? { security: operation.security } : { security: [] }),
      ...(Object.keys(requestContent).length ? { requestBody: { required: operation.body?.required ?? false, content: requestContent } } : {}),
      responses,
      ...(operation.examples ? { "x-rossa-examples": operation.examples } : {}),
    };
    paths[path] = item;
  }

  const document: JsonObject = {
    openapi: "3.1.0",
    info: { title: options.title, version: options.version, ...(options.description ? { description: options.description } : {}) },
    ...(options.servers ? { servers: options.servers } : {}),
    paths,
    components: {
      ...(Object.keys(componentSchemas).length ? { schemas: componentSchemas } : {}),
      ...(Object.keys(schemes).length ? { securitySchemes: schemes } : {}),
    },
  };
  validateRefs(document, document, "document");
  return canonicalJson(document) as JsonObject;
}

/** Return an explicit HTML shell for caller-hosted OpenAPI UI assets. */
export function openAPIDocsHTML(specUrl: string, uiAssetUrl: string): Response {
  const safeUrl = (value: string, name: string): string => {
    let parsed: URL;
    try { parsed = new URL(value); } catch { return fail(name, "must be an absolute HTTP(S) URL."); }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") fail(name, "must use HTTP or HTTPS.");
    return parsed.href;
  };
  const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const spec = escape(safeUrl(specUrl, "specUrl"));
  const asset = escape(safeUrl(uiAssetUrl, "uiAssetUrl"));
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API documentation</title></head><body><redoc spec-url="${spec}"></redoc><script src="${asset}"></script></body></html>`, {
    headers: { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff" },
  });
}
