import type { HttpOperationDescriptor } from "./operation.contract";
import type { OpenAPIRouterSnapshot } from "./openapi";

export type ClientSecurityScheme =
  | { readonly type: "apiKey"; readonly in: "header" | "query"; readonly name: string }
  | { readonly type: "http"; readonly scheme: "bearer" | "basic" };

export interface FetchClientGeneratorOptions {
  /** Security declarations use OpenAPI's API-key and HTTP bearer/basic shapes. */
  readonly securitySchemes?: Readonly<Record<string, ClientSecurityScheme>>;
}

const own = (value: object, key: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(value, key);
const obj = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;
function canonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalJson);
  const object = obj(value);
  if (!object) return value;
  return Object.fromEntries(Object.keys(object).sort(compareText).map((key) => [key, canonicalJson(object[key])]));
}
const stableJson = (value: unknown): string => JSON.stringify(canonicalJson(value));
const RESERVED_IDENTIFIERS = new Set("await break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield abstract declare module namespace type from as asserts is keyof infer satisfies readonly unique unknown never".split(" "));
const SUPPORTED_SCHEMA_KEYWORDS = new Set(["$ref", "$schema", "$id", "title", "description", "default", "examples", "deprecated", "format", "type", "properties", "required", "additionalProperties", "items", "enum", "const", "oneOf", "anyOf", "allOf", "minLength", "maxLength", "pattern", "minimum", "maximum", "minItems", "maxItems"]);
const intersectTypes = (types: readonly string[]): string => types.map((type) => type.includes(" | ") ? `(${type})` : type).join(" & ");

function validateSchemaShape(value: unknown, components: Readonly<Record<string, unknown>>, location: string, refStack = new Set<string>()): void {
  const schema = obj(value);
  if (!schema) throw new Error(`[Client Generator] ${location}: schema must be an object.`);
  for (const keyword of Object.keys(schema)) if (!SUPPORTED_SCHEMA_KEYWORDS.has(keyword)) throw new Error(`[Client Generator] ${location}.${keyword}: unsupported JSON Schema keyword.`);
  if (schema.format !== undefined && schema.format !== "binary") throw new Error(`[Client Generator] ${location}.format: only the binary annotation is supported.`);
  const validTypes = new Set(["null", "boolean", "object", "array", "number", "integer", "string"]);
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.length || types.some((type) => typeof type !== "string" || !validTypes.has(type))) throw new Error(`[Client Generator] ${location}.type: unsupported JSON Schema type declaration.`);
  }
  if (schema.properties !== undefined) {
    const properties = obj(schema.properties);
    if (!properties) throw new Error(`[Client Generator] ${location}.properties: expected an object of schemas.`);
    for (const [name, child] of Object.entries(properties)) validateSchemaShape(child, components, `${location}.properties.${name}`, refStack);
  }
  if (schema.items !== undefined) validateSchemaShape(schema.items, components, `${location}.items`, refStack);
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== "boolean") validateSchemaShape(schema.additionalProperties, components, `${location}.additionalProperties`, refStack);
  for (const keyword of ["oneOf", "anyOf", "allOf"] as const) if (schema[keyword] !== undefined) {
    if (!Array.isArray(schema[keyword])) throw new Error(`[Client Generator] ${location}.${keyword}: expected an array.`);
    (schema[keyword] as unknown[]).forEach((child, index) => validateSchemaShape(child, components, `${location}.${keyword}[${index}]`, refStack));
  }
  if (schema.enum !== undefined && !Array.isArray(schema.enum)) throw new Error(`[Client Generator] ${location}.enum: expected an array.`);
  if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some((name) => typeof name !== "string"))) throw new Error(`[Client Generator] ${location}.required: expected an array of property names.`);
  if (schema.pattern !== undefined) {
    if (typeof schema.pattern !== "string") throw new Error(`[Client Generator] ${location}.pattern: expected a string.`);
    try { new RegExp(schema.pattern); } catch { throw new Error(`[Client Generator] ${location}.pattern: invalid regular expression.`); }
  }
  if (typeof schema.$ref === "string") {
    if (!schema.$ref.startsWith("#/components/schemas/")) throw new Error(`[Client Generator] ${location}.$ref: only local component schema references are supported.`);
    const key = schema.$ref.slice("#/components/schemas/".length).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!own(components, key)) throw new Error(`[Client Generator] ${location}.$ref: unresolved component ${schema.$ref}.`);
    if (!refStack.has(key)) { const next = new Set(refStack); next.add(key); validateSchemaShape(components[key], components, `${location}.$ref(${key})`, next); }
  }
}

function schemaType(schemaValue: unknown, components: Readonly<Record<string, unknown>>, location: string, seen = new Set<string>()): string {
  const schema = obj(schemaValue);
  if (!schema) throw new Error(`[Client Generator] ${location}: schema must be an object.`);
  validateSchemaShape(schema, components, location);
  if (typeof schema.$ref === "string") {
    if (!schema.$ref.startsWith("#/components/schemas/")) throw new Error(`[Client Generator] ${location}.$ref: only local component schema references are supported.`);
    const key = schema.$ref.slice("#/components/schemas/".length).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!own(components, key)) throw new Error(`[Client Generator] ${location}.$ref: unresolved component ${schema.$ref}.`);
    if (seen.has(key)) return "unknown";
    const next = new Set(seen); next.add(key);
    const target = schemaType(components[key], components, `${location}.$ref(${key})`, next);
    const siblings = Object.fromEntries(Object.entries(schema).filter(([name]) => name !== "$ref"));
    return Object.keys(siblings).length ? intersectTypes([target, schemaType(siblings, components, `${location}.$refSiblings`, seen)]) : target;
  }
  const compositionTypes: string[] = [];
  for (const keyword of ["oneOf", "anyOf", "allOf"] as const) if (schema[keyword] !== undefined) {
    const types = (schema[keyword] as unknown[]).map((entry, index) => schemaType(entry, components, `${location}.${keyword}[${index}]`, seen));
    compositionTypes.push(keyword === "allOf" ? intersectTypes(types) || "unknown" : types.join(" | ") || "never");
  }
  if (compositionTypes.length) {
    const siblingSchema = Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "oneOf" && key !== "anyOf" && key !== "allOf"));
    const siblings = schemaType(siblingSchema, components, `${location}.compositionSiblings`, seen);
    return intersectTypes([...compositionTypes, siblings]);
  }
  if (Array.isArray(schema.enum)) return schema.enum.map((value) => JSON.stringify(value)).join(" | ") || "never";
  if (own(schema, "const")) return JSON.stringify(schema.const);
  const type = schema.type;
  if (Array.isArray(type)) return type.map((entry) => schemaType({ ...schema, type: entry }, components, location, seen)).join(" | ");
  if (type === "string") return "string";
  if (type === "number" || type === "integer") return "number";
  if (type === "boolean") return "boolean";
  if (type === "null") return "null";
  if (type === "array") return `ReadonlyArray<${schemaType(schema.items ?? {}, components, `${location}.items`, seen)}>`;
  if (type === "object" || schema.properties || schema.additionalProperties !== undefined) {
    const properties = obj(schema.properties) ?? {};
    const required = new Set(Array.isArray(schema.required) ? schema.required.filter((name): name is string => typeof name === "string") : []);
    const fields = Object.keys(properties).sort(compareText).map((name) => `${JSON.stringify(name)}${required.has(name) ? "" : "?"}: ${schemaType(properties[name], components, `${location}.properties.${name}`, seen)}`).join("; ");
    const extra = schema.additionalProperties === true ? "[key: string]: unknown" : obj(schema.additionalProperties) ? `[key: string]: ${schemaType(schema.additionalProperties, components, `${location}.additionalProperties`, seen)}` : "";
    return `{ ${[fields, extra].filter(Boolean).join("; ")} }`;
  }
  if (type === undefined) return "unknown";
  throw new Error(`[Client Generator] ${location}.type: unsupported JSON Schema type ${String(type)}.`);
}

function resolveRefs(value: unknown, components: Readonly<Record<string, unknown>>, location: string, stack = new Set<string>()): unknown {
  if (Array.isArray(value)) return value.map((entry, index) => resolveRefs(entry, components, `${location}[${index}]`, stack));
  const object = obj(value);
  if (!object) return value;
  if (typeof object.$ref === "string") {
    if (!object.$ref.startsWith("#/components/schemas/")) throw new Error(`[Client Generator] ${location}.$ref: only local component schema references are supported.`);
    const key = object.$ref.slice("#/components/schemas/".length).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!own(components, key)) throw new Error(`[Client Generator] ${location}.$ref: unresolved component ${object.$ref}.`);
    if (stack.has(key)) throw new Error(`[Client Generator] ${location}.$ref: recursive schemas cannot be embedded for runtime validation.`);
    const next = new Set(stack); next.add(key);
    const resolved = resolveRefs(components[key], components, `${location}.$ref(${key})`, next);
    const siblings = Object.fromEntries(Object.entries(object).filter(([name]) => name !== "$ref"));
    return Object.keys(siblings).length
      ? { allOf: [resolved, resolveRefs(siblings, components, `${location}.$refSiblings`, stack)] }
      : resolved;
  }
  return Object.fromEntries(Object.keys(object).sort(compareText).map((key) => [key, resolveRefs(object[key], components, `${location}.${key}`, stack)]));
}

function propertyType(operation: HttpOperationDescriptor, member: "params" | "query" | "headers", components: Readonly<Record<string, unknown>>): string {
  const descriptor = operation[member];
  if (!descriptor) return "never";
  const base = obj(descriptor.wire) ?? {};
  const props = obj(base.properties) ?? {};
  const required = new Set(Array.isArray(base.required) ? base.required.filter((name): name is string => typeof name === "string") : []);
  const fields = Object.keys(props).sort(compareText).map((name) => {
    const schema = props[name];
    let typeSchema = schema;
    let repeated = false;
    if (member === "query") {
      typeSchema = resolveRefs(schema, components, `operation ${operation.operationId}.query.${name}`);
      const resolved = obj(typeSchema) ?? {};
      if (descriptor.fields?.[name] === "repeat") {
        if (resolved.type !== "array" || !resolved.items) throw new Error(`[Client Generator] operation ${operation.operationId}.query.${name}: repeated query fields must use an array schema with items.`);
        typeSchema = resolved.items;
        repeated = true;
      } else if (resolved.type !== "string") throw new Error(`[Client Generator] operation ${operation.operationId}.query.${name}: scalar query fields must use a string schema.`);
    }
    const itemType = schemaType(typeSchema, components, `operation ${operation.operationId}.${member}.${name}`);
    const valueType = repeated ? `ReadonlyArray<${itemType}>` : itemType;
    const headerField = member === "headers" ? descriptor.fields?.[name] as { readonly required?: boolean } | undefined : undefined;
    const isRequired = member === "params" || (member === "headers" ? headerField?.required === true : required.has(name));
    return `${JSON.stringify(name)}${isRequired ? "" : "?"}: ${valueType}`;
  });
  return `{ ${fields.join("; ")} }`;
}

function bodyType(operation: HttpOperationDescriptor, components: Readonly<Record<string, unknown>>): string {
  if (!operation.body) return "never";
  return Object.keys(operation.body.content).sort(compareText).map((contentType) => {
    const body = operation.body!.content[contentType]!;
    const value = body.codec === "bytes" ? "Uint8Array" : body.codec === "stream" ? "ReadableStream<Uint8Array>" : body.codec === "text" ? "string" : schemaType(body.schema?.wire ?? {}, components, `operation ${operation.operationId}.requestBody.${contentType}`);
    return `{ readonly contentType: ${JSON.stringify(contentType)}; readonly value: ${value} }`;
  }).join(" | ") || "never";
}

function canonicalMediaType(mediaType: string): string {
  return mediaType.split(";")[0]!.trim().toLowerCase();
}

function responseCodec(mediaType: string): "json" | "text" | "bytes" {
  const normalized = canonicalMediaType(mediaType);
  return normalized === "application/json" || normalized.endsWith("+json") ? "json" : normalized.startsWith("text/") ? "text" : "bytes";
}

function allowsStringValue(schemaValue: unknown): boolean {
  const schema = obj(schemaValue) ?? {};
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.includes("string")) return false;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((value) => typeof value === "string")) return false;
  if (own(schema, "const") && typeof schema.const !== "string") return false;
  for (const keyword of ["oneOf", "anyOf"] as const) if (Array.isArray(schema[keyword]) && !(schema[keyword] as unknown[]).some(allowsStringValue)) return false;
  if (Array.isArray(schema.allOf) && !(schema.allOf as unknown[]).every(allowsStringValue)) return false;
  return true;
}

function responseType(operation: HttpOperationDescriptor, components: Readonly<Record<string, unknown>>): string {
  const cases: string[] = [];
  for (const [status, response] of Object.entries(operation.responses).sort(([a], [b]) => compareText(a, b))) {
    const media = response.content ? Object.entries(response.content).map(([name, schema]) => [canonicalMediaType(name), schema, name] as const).sort(([a], [b]) => compareText(a, b)) : [];
    if (new Set(media.map(([name]) => name)).size !== media.length) throw new Error(`[Client Generator] operation ${operation.operationId}.responses.${status}.content: media keys collide after normalization.`);
    if (!media.length) cases.push(`{ readonly kind: "response"; readonly status: ${status}; readonly mediaType?: undefined; readonly data?: undefined }`);
    for (const [mediaType, schema, declaredMediaType] of media) {
      const resolved = resolveRefs(schema, components, `operation ${operation.operationId}.responses.${status}.${declaredMediaType}`);
      const location = `operation ${operation.operationId}.responses.${status}.${declaredMediaType}`;
      const schemaTsType = schemaType(resolved, components, location);
      const codec = responseCodec(mediaType);
      if (codec !== "json" && !allowsStringValue(resolved)) throw new Error(`[Client Generator] ${location}: ${codec} media requires a string-compatible response schema.`);
      const dataType = codec === "json" ? schemaTsType : codec === "text" ? "string" : "Uint8Array";
      cases.push(`{ readonly kind: "response"; readonly status: ${status}; readonly mediaType: ${JSON.stringify(mediaType)}; readonly data: ${dataType} }`);
    }
  }
  return cases.length ? cases.join(" | ") : "never";
}

function validateScheme(name: string, scheme: ClientSecurityScheme): void {
  if (!scheme || typeof scheme !== "object") throw new Error(`[Client Generator] securitySchemes.${name}: expected a supported scheme.`);
  if (scheme.type === "apiKey" && ["header", "query"].includes(scheme.in) && scheme.name) return;
  if (scheme.type === "http" && ["bearer", "basic"].includes(scheme.scheme)) return;
  throw new Error(`[Client Generator] securitySchemes.${name}: supported schemes are apiKey in header/query and HTTP bearer/basic.`);
}

/** Generate deterministic, dependency-free TypeScript Fetch client source for an immutable router snapshot. */
export function generateFetchClient(snapshot: OpenAPIRouterSnapshot, options: FetchClientGeneratorOptions = {}): string {
  const schemes = options.securitySchemes ?? {};
  for (const [name, scheme] of Object.entries(schemes)) validateScheme(name, scheme);
  const ids = new Set<string>();
  const operations = [...snapshot.operations].sort((a, b) => compareText(a.operationId, b.operationId));
  const components: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const operation of operations) for (const [name, schema] of Object.entries(operation.components ?? {})) {
    if (own(components, name) && stableJson(components[name]) !== stableJson(schema)) {
      throw new Error(`[Client Generator] operation ${operation.operationId}.components.${name}: component conflicts with another operation declaration.`);
    }
    components[name] = schema;
  }
  const reserved = new Set([
    "AuthValue", "AuthValues", "AuthProvider", "FetchClientOptions", "CallOptions", "FetchError", "AuthError", "InputError",
    "DecodeError", "UnexpectedStatus", "AnyRecord", "operations", "schemes", "FetchClient", "createClient", "validate",
  ]);
  const generatedNames = new Set<string>();
  for (const operation of operations) {
    if (!/^[A-Za-z_$][\w$]*$/.test(operation.operationId)) throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: must be a valid TypeScript identifier.`);
    if (RESERVED_IDENTIFIERS.has(operation.operationId)) throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: reserved keyword cannot be used as a generated identifier.`);
    if (ids.has(operation.operationId)) throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: duplicate operationId.`);
    ids.add(operation.operationId);
    for (const name of [operation.operationId, `${operation.operationId}Input`, `${operation.operationId}Result`]) {
      if (reserved.has(name) || generatedNames.has(name)) throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: generated identifier ${name} conflicts with another generated declaration.`);
      generatedNames.add(name);
    }
    for (const [index, requirement] of operation.security.entries()) for (const name of Object.keys(requirement)) {
      if (!own(schemes, name)) throw new Error(`[Client Generator] operation ${operation.operationId}.security[${index}].${name}: security scheme is not declared in generator options.`);
    }
    for (const [location, schema] of Object.entries({ params: operation.params?.wire, query: operation.query?.wire, headers: operation.headers?.wire })) if (schema) schemaType(schema, components, `operation ${operation.operationId}.${location}`);
    const placeholders = [...operation.path.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => match[1]!);
    const paramFields = obj(obj(operation.params?.wire)?.properties) ?? {};
    for (const name of placeholders) if (!own(paramFields, name)) throw new Error(`[Client Generator] operation ${operation.operationId}.params.${name}: path placeholder has no declared parameter schema.`);
    for (const name of Object.keys(paramFields)) if (!placeholders.includes(name)) throw new Error(`[Client Generator] operation ${operation.operationId}.params.${name}: declared path parameter does not occur in operation path.`);
  }
  const declarations = operations.map((operation) => {
    const p = propertyType(operation, "params", components);
    const q = propertyType(operation, "query", components);
    const h = propertyType(operation, "headers", components);
    const b = bodyType(operation, components);
    const queryRequired = Array.isArray(operation.query?.wire.required) && operation.query.wire.required.length > 0;
    const headersRequired = Object.values(operation.headers?.fields ?? {}).some((field) => field.required);
    const inputKeys = [operation.params && `params: ${p}`, operation.query && `query${queryRequired ? "" : "?"}: ${q}`, operation.headers && `headers${headersRequired ? "" : "?"}: ${h}`, operation.body && `body${operation.body.required ? "" : "?"}: ${b}`].filter(Boolean);
    const input = `{ ${inputKeys.join("; ")} }`;
    const response = responseType(operation, components);
    const normalized = {
      method: operation.method,
      path: operation.path,
      params: operation.params?.wire ? resolveRefs(operation.params.wire, components, `operation ${operation.operationId}.params`) : undefined,
      query: operation.query?.wire ? resolveRefs(operation.query.wire, components, `operation ${operation.operationId}.query`) : undefined,
      queryFields: operation.query?.fields ?? {},
      headers: operation.headers?.wire ? resolveRefs(operation.headers.wire, components, `operation ${operation.operationId}.headers`) : undefined,
      body: operation.body ? { required: operation.body.required, content: Object.fromEntries(Object.entries(operation.body.content).map(([media, body]) => [media, { codec: body.codec, schema: body.schema?.wire ? resolveRefs(body.schema.wire, components, `operation ${operation.operationId}.requestBody.${media}`) : undefined }])) } : undefined,
      responses: Object.fromEntries(Object.entries(operation.responses).map(([status, response]) => [status, response.content ? Object.fromEntries(Object.entries(response.content).map(([media, schema]) => [media, resolveRefs(schema, components, `operation ${operation.operationId}.responses.${status}.${media}`)])) : null])),
      security: operation.security,
    };
    return `export type ${operation.operationId}Input = ${input};\nexport type ${operation.operationId}Result = ${response} | UnexpectedStatus | DecodeError | FetchError | AuthError | InputError;\nexport const ${operation.operationId} = (client: FetchClient, input: ${operation.operationId}Input, options?: CallOptions): Promise<${operation.operationId}Result> => client.call(${JSON.stringify(operation.operationId)}, input, options);\n`;
  }).join("\n");
  const data = Object.fromEntries(operations.map((operation) => {
    return [operation.operationId, {
      method: operation.method, path: operation.path,
      params: operation.params?.wire ? resolveRefs(operation.params.wire, components, `${operation.operationId}.params`) : null,
      query: operation.query?.wire ? resolveRefs(operation.query.wire, components, `${operation.operationId}.query`) : null,
      queryFields: operation.query?.fields ?? {},
      headers: operation.headers?.wire ? resolveRefs(operation.headers.wire, components, `${operation.operationId}.headers`) : null,
      body: operation.body ? { required: operation.body.required, content: Object.fromEntries(Object.entries(operation.body.content).map(([m, b]) => [m, { codec: b.codec, schema: b.schema?.wire ? resolveRefs(b.schema.wire, components, `${operation.operationId}.requestBody.${m}`) : null }])) } : null,
      responses: Object.fromEntries(Object.entries(operation.responses).map(([s, r]) => [s, r.content ? Object.fromEntries(Object.entries(r.content).map(([m, schema]) => [canonicalMediaType(m), resolveRefs(schema, components, `${operation.operationId}.responses.${s}.${m}`)])) : null])),
      security: operation.security,
    }];
  }));
  return `/* Generated by Rossa. This module uses only TypeScript and web platform APIs. */
export type AuthValue = string | { readonly value: string } | { readonly username: string; readonly password: string };
export type AuthValues = Readonly<Record<string, AuthValue>>;
export type AuthProvider = (operationId: string, alternatives: readonly (readonly string[])[]) => AuthValues | Promise<AuthValues>;
export interface FetchClientOptions { readonly baseUrl: string | URL; readonly fetch?: typeof fetch; readonly credentials?: RequestCredentials; readonly auth?: AuthValues | AuthProvider }
export interface CallOptions { readonly signal?: AbortSignal; readonly credentials?: RequestCredentials }
export interface FetchError { readonly kind: "fetch-error"; readonly cause: unknown; readonly aborted: boolean }
export interface AuthError { readonly kind: "auth-error"; readonly message: string }
export interface InputError { readonly kind: "input-error"; readonly message: string }
export interface DecodeError { readonly kind: "decode-error"; readonly status: number; readonly mediaType?: string; readonly message: string }
export interface UnexpectedStatus { readonly kind: "unexpected-status"; readonly status: number; readonly mediaType?: string; readonly body?: Uint8Array }
type AnyRecord = Record<string, any>;
const operations = ${JSON.stringify(canonicalJson(data))} as const;
const schemes = ${JSON.stringify(canonicalJson(schemes))} as const;
${declarations}
export interface FetchClient { call(operationId: keyof typeof operations, input: AnyRecord, options?: CallOptions): Promise<any> }
export function createClient(options: FetchClientOptions): FetchClient {
  const base = new URL(String(options.baseUrl)); const fetcher = options.fetch ?? fetch;
  return { async call(operationId, input, callOptions = {}) {
    const op = operations[operationId] as AnyRecord; const headers = new Headers();
    let url: URL; let authProcessing = false; let fetchStarted = false;
    try {
      let path = op.path.replace(/:([A-Za-z0-9_]+)/g, (_match: string, name: string) => {
        const value = input?.params?.[name]; if (value === undefined || value === null) throw new Error("Missing path parameter " + name);
        return encodeURIComponent(String(value));
      });
      const prefix = base.pathname.replace(/\\/$/, ""); path = prefix + "/" + path.replace(/^\\//, "");
      url = new URL(path, base.origin); const query = input?.query;
      if (query && typeof query === "object") for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null) continue;
        const values = op.queryFields[key] === "repeat" && Array.isArray(value) ? value : [value];
        for (const entry of values) { if (entry === undefined || entry === null) continue; url.searchParams.append(key, String(entry)); }
      }
      const declaredHeaders = input?.headers;
      if (declaredHeaders && typeof declaredHeaders === "object") for (const [key, value] of Object.entries(declaredHeaders)) if (value !== undefined && value !== null) headers.set(key, String(value));
      let body: BodyInit | undefined; let streamingBody = false;
      if (input?.body !== undefined && input.body !== null) {
        const selected = input.body; const declaration = op.body?.content?.[selected.contentType];
        if (!declaration) throw new Error("Undeclared request media type " + selected.contentType);
        headers.set("content-type", selected.contentType);
        if (declaration.codec === "json") body = JSON.stringify(selected.value);
        else if (declaration.codec === "text") body = String(selected.value);
        else { body = selected.value as BodyInit; streamingBody = declaration.codec === "stream"; }
      } else if (op.body?.required) throw new Error("Missing required request body");
      const alternatives: string[][] = op.security.length ? op.security.map((requirement: AnyRecord) => Object.keys(requirement)) : [[]];
      let authValues: AuthValues = {};
      if (op.security.length) {
        authProcessing = true;
        const hasAnonymousAlternative = op.security.some((requirement: AnyRecord) => Object.keys(requirement).length === 0);
        let supplied: AuthValues | undefined;
        if (options.auth !== undefined) supplied = typeof options.auth === "function" ? await options.auth(String(operationId), alternatives) : options.auth;
        if (supplied === undefined && hasAnonymousAlternative) supplied = {};
        if (!supplied || typeof supplied !== "object" || Array.isArray(supplied)) return { kind: "auth-error", message: "Authentication required; select one declared security alternative." } as AuthError;
        authValues = supplied;
        const suppliedKeys = Object.keys(authValues).sort();
        const selected = op.security.find((requirement: AnyRecord) => JSON.stringify(Object.keys(requirement).sort()) === JSON.stringify(suppliedKeys));
        if (!selected) return { kind: "auth-error", message: "Auth values must match exactly one declared security alternative." } as AuthError;
        for (const [name, credential] of Object.entries(authValues)) {
          const scheme = (schemes as AnyRecord)[name]; if (!scheme) return { kind: "auth-error", message: "Unknown security scheme " + name } as AuthError;
          if (scheme.type === "apiKey") {
            const value = typeof credential === "string" ? credential : String((credential as { readonly value?: string }).value ?? "");
            if (scheme.in === "header") { if (headers.has(scheme.name)) return { kind: "auth-error", message: "Auth cannot replace declared header " + scheme.name } as AuthError; headers.set(scheme.name, value); }
            else { if (url.searchParams.has(scheme.name)) return { kind: "auth-error", message: "Auth cannot replace declared query parameter " + scheme.name } as AuthError; url.searchParams.set(scheme.name, value); }
          } else {
            const value = typeof credential === "string" ? credential : "username" in credential ? btoa(credential.username + ":" + credential.password) : (credential as { readonly value?: string }).value ?? "";
            if (headers.has("authorization")) return { kind: "auth-error", message: "Auth cannot replace declared Authorization header." } as AuthError;
            headers.set("authorization", scheme.scheme === "bearer" ? "Bearer " + value : "Basic " + value);
          }
        }
        authProcessing = false;
      }
      const requestCredentials = callOptions.credentials ?? options.credentials;
      const requestInit: RequestInit & { duplex?: "half" } = {
        method: op.method,
        headers,
        ...(body === undefined ? {} : { body }),
        ...(requestCredentials === undefined ? {} : { credentials: requestCredentials }),
        ...(callOptions.signal === undefined ? {} : { signal: callOptions.signal }),
      };
      if (streamingBody) requestInit.duplex = "half";
      fetchStarted = true;
      const response = await fetcher(url, requestInit);
      const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      const responseMedia = op.responses[String(response.status)];
      if (responseMedia === undefined) return { kind: "unexpected-status", status: response.status, ...(mediaType ? { mediaType } : {}), body: new Uint8Array(await response.arrayBuffer()) } as UnexpectedStatus;
      if (responseMedia === null) return { kind: "response", status: response.status };
      if (!mediaType || !Object.prototype.hasOwnProperty.call(responseMedia, mediaType)) return { kind: "decode-error", status: response.status, ...(mediaType ? { mediaType } : {}), message: "Response media type was not declared." } as DecodeError;
      const schema = responseMedia[mediaType]; let value: unknown;
      try {
        const codec = mediaType === "application/json" || mediaType.endsWith("+json") ? "json" : mediaType.startsWith("text/") ? "text" : "bytes";
        value = codec === "json" ? await response.json() : codec === "text" ? await response.text() : new Uint8Array(await response.arrayBuffer());
        if (codec === "json" || codec === "text") { const issue = validate(value, schema); if (issue) throw new Error(issue); }
      } catch (error) { return { kind: "decode-error", status: response.status, mediaType, message: error instanceof Error ? error.message : String(error) } as DecodeError; }
      return { kind: "response", status: response.status, mediaType, data: value };
    } catch (error) {
      if (authProcessing) return { kind: "auth-error", message: error instanceof Error ? error.message : String(error) } as AuthError;
      if (!fetchStarted) return { kind: "input-error", message: error instanceof Error ? error.message : String(error) } as InputError;
      return { kind: "fetch-error", cause: error, aborted: (error as { name?: string })?.name === "AbortError" } as FetchError;
    }
  } };
}
function validate(value: unknown, schema: AnyRecord): string | undefined {
  if (!schema || typeof schema !== "object") return undefined;
  const jsonEqual = (left: unknown, right: unknown): boolean => {
    if (left === right) return true;
    if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((entry, index) => jsonEqual(entry, right[index]));
    if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
      const a = Object.keys(left as AnyRecord).sort(); const b = Object.keys(right as AnyRecord).sort();
      return a.length === b.length && a.every((key, index) => key === b[index] && jsonEqual((left as AnyRecord)[key], (right as AnyRecord)[key]));
    }
    return false;
  };
  if (schema.enum && !schema.enum.some((entry: unknown) => jsonEqual(entry, value))) return "Value is outside the declared enum.";
  if (Object.prototype.hasOwnProperty.call(schema, "const") && !jsonEqual(schema.const, value)) return "Value does not match the declared constant.";
  const expected = schema.type; const types = Array.isArray(expected) ? expected : expected ? [expected] : [];
  if (types.length && !types.some((type: string) => type === "null" ? value === null : type === "array" ? Array.isArray(value) : type === "object" ? value !== null && typeof value === "object" && !Array.isArray(value) : type === "integer" ? Number.isInteger(value) : typeof value === type)) return "Value does not match declared type " + types.join(" | ") + ".";
  if (Array.isArray(schema.oneOf)) { let matches = 0; for (const child of schema.oneOf) if (!validate(value, child)) matches++; if (matches !== 1) return "Value must match exactly one declared schema alternative."; }
  if (Array.isArray(schema.anyOf) && !schema.anyOf.some((child: AnyRecord) => !validate(value, child))) return "Value does not match a declared schema alternative.";
  if (Array.isArray(schema.allOf)) for (const child of schema.allOf) { const issue = validate(value, child); if (issue) return issue; }
  if (typeof value === "string") { const characters = Array.from(value).length; if (schema.minLength !== undefined && characters < schema.minLength) return "String is shorter than minLength."; if (schema.maxLength !== undefined && characters > schema.maxLength) return "String exceeds maxLength."; if (schema.pattern && !(new RegExp(schema.pattern).test(value))) return "String does not match pattern."; }
  if (typeof value === "number") { if (schema.minimum !== undefined && value < schema.minimum || schema.maximum !== undefined && value > schema.maximum) return "Number is outside the declared bounds."; }
  if (Array.isArray(value)) { if (schema.minItems !== undefined && value.length < schema.minItems || schema.maxItems !== undefined && value.length > schema.maxItems) return "Array length is outside declared bounds."; if (schema.items) for (const entry of value) { const issue = validate(entry, schema.items); if (issue) return issue; } }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const name of schema.required ?? []) if (!Object.prototype.hasOwnProperty.call(value, name)) return "Missing required property " + name + ".";
    for (const [name, child] of Object.entries(schema.properties ?? {})) if (Object.prototype.hasOwnProperty.call(value, name)) { const issue = validate((value as AnyRecord)[name], child as AnyRecord); if (issue) return "Property " + name + ": " + issue; }
    for (const [name, extra] of Object.entries(value)) if (!Object.prototype.hasOwnProperty.call(schema.properties ?? {}, name)) {
      if (schema.additionalProperties === false) return "Unexpected property " + name + ".";
      if (schema.additionalProperties && typeof schema.additionalProperties === "object") { const issue = validate(extra, schema.additionalProperties as AnyRecord); if (issue) return "Additional property " + name + ": " + issue; }
    }
  }
  return undefined;
}
`;
}

/** Compatibility alias with the OpenAPI-oriented naming used by Rossa tooling. */
export const generateTypeScriptFetchClient = generateFetchClient;
