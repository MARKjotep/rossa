import { Refl } from "@xyrah/u";
import type { StandardSchema, StandardValidateResult, StandardJSONSchemaConverter } from "@/schema/standard";
import { DEFAULT_MAX_SIZE, cachedBodyBytes, readBodyWithinLimit } from "@/guard/shared/body-cap.util";

/** JSON-compatible schema data included in the public operation snapshot. */
export type OperationJSONSchema = Readonly<Record<string, unknown>>;

/**
 * A runtime validator paired with its public wire schema. Supply `wireSchema`
 * when the validator's JSON Schema projection does not describe accepted
 * input (for example, when parsing inserts defaults or strips unknown keys).
 */
export interface OperationValidator<Output = unknown> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => StandardValidateResult<Output> | Promise<StandardValidateResult<Output>>;
    readonly jsonSchema?: StandardJSONSchemaConverter;
    readonly types?: { readonly input?: unknown; readonly output: Output };
  };
}

export interface OperationSchema<S = StandardSchema | OperationValidator> {
  readonly schema: S;
  readonly wireSchema?: OperationJSONSchema;
  readonly outputSchema?: OperationJSONSchema;
}

export interface OperationQuery extends OperationSchema {
  readonly fields: Readonly<Record<string, "scalar" | "repeat">>;
}

export type OperationBodyMedia =
  | (OperationSchema & { readonly codec: "json" | "text" })
  | { readonly codec: "bytes" | "stream" };

export interface OperationBody {
  readonly required?: boolean;
  readonly maxBytes?: number;
  readonly content: Readonly<Record<string, OperationBodyMedia>>;
}

export interface OperationResponse {
  readonly description: string;
  readonly content?: Readonly<Record<string, OperationSchema>>;
}

/** An OpenAPI security requirement object keyed by declared scheme name. */
export type OperationSecurityRequirement = Readonly<
  Record<string, readonly string[]>
>;

export interface OperationSpec {
  /** Explicit, case-sensitive identifier suitable as a TypeScript name. */
  readonly operationId: string;
  readonly params?: OperationSchema;
  readonly query?: OperationQuery;
  readonly headers?: OperationSchema;
  readonly body?: OperationBody;
  /** Concrete status codes only; `default` and ranges are intentionally out. */
  readonly responses: Readonly<Record<string, OperationResponse>>;
  /** Required declaration. An empty array explicitly marks a public operation. */
  readonly security: readonly OperationSecurityRequirement[];
  readonly tags?: readonly string[];
  readonly summary?: string;
  readonly description?: string;
  readonly deprecated?: boolean;
  readonly examples?: Readonly<Record<string, unknown>>;
  readonly components?: Readonly<Record<string, OperationJSONSchema>>;
}

export interface OperationSchemaSnapshot {
  readonly wire: OperationJSONSchema;
  readonly output?: OperationJSONSchema;
}

/** HTTP methods supported by operation declarations. */
export type HttpOperationMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "HEAD"
  | "DELETE"
  | "PATCH"
  | "OPTIONS";

export interface HttpOperationDescriptor {
  readonly operationId: string;
  readonly method: HttpOperationMethod;
  readonly path: string;
  readonly params?: OperationSchemaSnapshot & { readonly fields?: Readonly<Record<string, { readonly required: true }>> };
  readonly query?: OperationSchemaSnapshot & { readonly fields?: Readonly<Record<string, "scalar" | "repeat">> };
  readonly headers?: OperationSchemaSnapshot & { readonly fields?: Readonly<Record<string, { readonly required: boolean }>> };
  readonly body?: {
    readonly content: Readonly<Record<string, { readonly codec: string; readonly schema?: OperationSchemaSnapshot }>>;
    readonly required: boolean;
    readonly maxBytes: number;
  };
  readonly responses: Readonly<Record<string, {
    readonly description: string;
    readonly content?: Readonly<Record<string, OperationJSONSchema>>;
  }>>;
  readonly security: readonly OperationSecurityRequirement[];
  readonly tags?: readonly string[];
  readonly summary?: string;
  readonly description?: string;
  readonly deprecated?: boolean;
  readonly examples?: Readonly<Record<string, unknown>>;
  readonly components?: Readonly<Record<string, OperationJSONSchema>>;
}

export const OPERATION_KEY = "rossa:operation";

const DECLARABLE_METHOD_NAMES = new Set([
  "get", "post", "put", "head", "delete", "patch", "options",
]);

/**
 * Declares an HTTP operation on the method that handles the request.
 * Existing routes remain undocumented unless explicitly annotated.
 */
export function operation(spec: OperationSpec) {
  const decorate = Refl.decorateArray(OPERATION_KEY, ["method"], [spec]);
  return function <T extends (...args: any[]) => any>(
    target: T,
    context: ClassMethodDecoratorContext,
  ): T | void {
    if (context?.kind !== "method") {
      throw new Error(
        "Invalid decorator usage. Expected an HTTP method, but applied to a " + context.kind + ".",
      );
    }
    if (typeof target !== "function") {
      throw new Error("Invalid @operation usage: target must be a method.");
    }
    if (
      context.static ||
      typeof context.name !== "string" ||
      !DECLARABLE_METHOD_NAMES.has(context.name)
    ) {
      throw new Error(
        "Invalid @operation usage: decorate an instance HTTP handler named get, post, put, head, delete, patch, or options.",
      );
    }
    return decorate(target, context) as T | void;
  };
}

/** Resolve the validated output type described by an operation schema. */
type SuccessfulOutput<R> = R extends { readonly value: infer Output } ? Output : never;
export type OperationOutput<S> = S extends { readonly "~standard": { readonly validate: (...args: any[]) => infer Result } }
  ? [SuccessfulOutput<Awaited<Result>>] extends [never] ? unknown : SuccessfulOutput<Awaited<Result>>
  : unknown;

type SchemaOutput<C> = C extends { readonly schema: infer S } ? OperationOutput<S> : unknown;
type BodyOutput<M, K extends PropertyKey> = K extends keyof M
  ? M[K] extends { readonly codec: "bytes" } ? Uint8Array
    : M[K] extends { readonly codec: "stream" } ? ReadableStream<Uint8Array>
    : SchemaOutput<M[K]>
  : never;
type BodyEnvelopes<B> = B extends { readonly content: infer M extends Record<string, unknown> }
  ? { readonly [K in keyof M]: Readonly<{ contentType: K; value: BodyOutput<M, K> }> }[keyof M]
  : never;
type MayBeAbsent<S> = S extends { readonly required?: infer R }
  ? false extends R ? true : boolean extends R ? true : false
  : false;
type InputField<S, K extends PropertyKey, V> = K extends keyof S
  ? {} extends Pick<S, K> ? { readonly [P in K]?: V } : { readonly [P in K]: V }
  : {};

/** Input values available only while the matching annotated handler runs. */
export type OperationInput<S extends OperationSpec> = Readonly<
  (S extends { readonly params?: infer P } ? InputField<S, "params", SchemaOutput<NonNullable<P>>> : {}) &
  (S extends { readonly query?: infer Q } ? InputField<S, "query", SchemaOutput<NonNullable<Q>>> : {}) &
  (S extends { readonly headers?: infer H } ? InputField<S, "headers", SchemaOutput<NonNullable<H>>> : {}) &
  (S extends { readonly body?: infer B }
    ? InputField<S, "body", BodyEnvelopes<NonNullable<B>> | (MayBeAbsent<NonNullable<B>> extends true ? undefined : never)>
    : {})
>;

const activeOperationInputs = new WeakMap<object, { readonly spec: OperationSpec; readonly value: object; activeCalls: number }>();

/** Retrieves an operation's decoded input during its own handler invocation. */
export function operationInput<const S extends OperationSpec>(context: object, spec: S): OperationInput<S> {
  const active = activeOperationInputs.get(context);
  if (!active || active.spec !== spec) {
    throw new Error("operationInput must be called with the matching spec during its annotated handler invocation.");
  }
  return active.value as OperationInput<S>;
}

/** @internal Bind request-local input for the exact handler lifetime. */
export async function withOperationInput<T>(
  context: object,
  spec: OperationSpec,
  value: object,
  run: () => T | Promise<T>,
): Promise<T> {
  const current = activeOperationInputs.get(context);
  if (current && (current.spec !== spec || current.value !== value)) {
    throw new Error("An operation input binding is already active for this request context.");
  }
  const record = current ?? { spec, value: Object.freeze(value), activeCalls: 0 };
  record.activeCalls++;
  activeOperationInputs.set(context, record);
  try { return await run(); }
  finally {
    record.activeCalls--;
    if (record.activeCalls === 0) activeOperationInputs.delete(context);
  }
}

type RuntimeContext = {
  readonly req: { readonly request: Request; readonly headers: Headers };
  readonly params: Record<string, string>;
  readonly res: { error(code: number, message: Record<string, unknown>): Response };
};

function invalid(ctx: RuntimeContext, code = 400): Response {
  const error = code === 413 ? "Operation body too large" : code === 415 ? "Unsupported operation media type" : "Invalid operation input";
  return ctx.res.error(code, { success: false, error });
}

function declarationCodecNeedsText(declaration: { readonly codec?: string } | undefined): boolean {
  return declaration?.codec === "json" || declaration?.codec === "text";
}

function inputProjection(contract: OperationSchema<any>, where: string): OperationSchemaSnapshot {
  return projectSchema(contract, where).schema;
}

type RuntimeSchema = {
  readonly wire: OperationJSONSchema;
  readonly validate: (value: unknown) => StandardValidateResult<unknown> | Promise<StandardValidateResult<unknown>>;
};

type RuntimeBodyMedia = {
  readonly codec: "json" | "text" | "bytes" | "stream";
  readonly wire?: OperationJSONSchema;
  readonly validate?: RuntimeSchema["validate"];
};

export interface OperationRuntimeConfig {
  readonly operationId: string;
  readonly params?: RuntimeSchema;
  readonly query?: RuntimeSchema & { readonly fields: Readonly<Record<string, "scalar" | "repeat">> };
  readonly headers?: RuntimeSchema;
  readonly body?: {
    readonly required: boolean;
    readonly maxBytes: number;
    readonly content: Readonly<Record<string, RuntimeBodyMedia>>;
  };
}

function captureRuntimeSchema(contract: OperationSchema<any>, snapshot: OperationSchemaSnapshot): RuntimeSchema {
  const standard = contract.schema["~standard"];
  return Object.freeze({
    wire: snapshot.wire,
    validate: standard.validate.bind(standard),
  });
}

/** Decode and validate operation wire inputs after the local guard chain. */
export async function prepareOperationInput(
  context: RuntimeContext,
  runtime: OperationRuntimeConfig,
  rawParams: Readonly<Record<string, string>>,
  paramNames: readonly string[],
): Promise<Record<string, unknown> | Response> {
  const output: Record<string, unknown> = Object.create(null);
  const validateAt = async (contract: RuntimeSchema, raw: Record<string, unknown>) => {
    const schema = contract.wire;
    const required = Array.isArray(schema.required) ? schema.required as string[] : [];
    if (required.some((name) => !Object.hasOwn(raw, name))) return { response: invalid(context) };
    const resultValue = await contract.validate(raw);
    const result = !resultValue || typeof resultValue !== "object"
      ? (() => { throw new Error("Invalid Standard Schema result"); })()
      : "issues" in resultValue && resultValue.issues
        ? { ok: false as const }
        : "value" in resultValue
          ? { ok: true as const, value: resultValue.value }
          : (() => { throw new Error("Invalid Standard Schema result"); })();
    return result.ok ? { value: result.value } : { response: invalid(context) };
  };
  if (runtime.params) {
    const raw: Record<string, unknown> = Object.create(null);
    try {
      for (const name of paramNames) {
        const decoded = decodeURIComponent(rawParams[name] ?? "");
        if (decoded.split("/").some((segment) => !segment || segment === "." || segment === "..")) return invalid(context);
        raw[name] = decoded;
      }
    } catch { return invalid(context); }
    const result = await validateAt(runtime.params, raw);
    if (result.response) return result.response;
    output.params = result.value;
  }
  if (runtime.query) {
    const raw: Record<string, unknown> = Object.create(null);
    const url = new URL(context.req.request.url);
    for (const [key, mode] of Object.entries(runtime.query.fields)) {
      const values = url.searchParams.getAll(key);
      if (!values.length) continue;
      if (mode === "scalar") {
        if (values.length !== 1) return invalid(context);
        raw[key] = values[0];
      } else raw[key] = values;
    }
    const result = await validateAt(runtime.query, raw);
    if (result.response) return result.response;
    output.query = result.value;
  }
  if (runtime.headers) {
    const raw: Record<string, unknown> = Object.create(null);
    const props = runtime.headers.wire.properties as Record<string, unknown>;
    for (const key of Object.keys(props)) {
      const value = context.req.headers.get(key);
      if (value !== null) raw[key] = value;
    }
    const result = await validateAt(runtime.headers, raw);
    if (result.response) return result.response;
    output.headers = result.value;
  }
  if (runtime.body) {
    const body = runtime.body;
    const request = context.req.request;
    const cached = cachedBodyBytes(request);
    const hasBody = request.body !== null || cached !== undefined;
    if (!hasBody) {
      if (body.required) return invalid(context);
      output.body = undefined;
      return output;
    }
    const mediaMap = body.content;
    const length = context.req.headers.get("content-length");
    if (length !== null && !/^\d+$/.test(length)) return invalid(context);
    if (length !== null && !Number.isSafeInteger(Number(length))) return invalid(context);
    if ((request.bodyUsed || request.body?.locked) && cached === undefined) throw new Error("Operation request body was consumed or locked without an exact-byte cache");
    const header = context.req.headers.get("content-type");
    const parts = header?.split(";") ?? [];
    const media = parts.shift()?.trim().toLowerCase();
    const declaration = media ? mediaMap[media] : undefined;
    if (declaration?.codec === "stream") {
      if (request.bodyUsed || !request.body || request.body.locked) throw new Error("Operation request stream is already consumed or locked");
      output.body = Object.freeze({ contentType: media!, value: request.body });
      return output;
    }

    const max = body.maxBytes;
    if (length !== null && Number(length) > max) return invalid(context, 413);
    let bytes: Uint8Array;
    try {
      const read = await readBodyWithinLimit(request, max);
      if (read instanceof Response) return invalid(context, 413);
      bytes = read;
    } catch { return invalid(context); }
    if (!bytes.byteLength) {
      if (body.required) return invalid(context);
      output.body = undefined;
      return output;
    }
    if (!header || !media || !declaration) return invalid(context, 415);
    const charsets = parts.map((part) => {
      const equals = part.indexOf("=");
      const name = (equals < 0 ? part : part.slice(0, equals)).trim().toLowerCase();
      const value = equals < 0 ? "" : part.slice(equals + 1).trim().replace(/^"|"$/g, "").toLowerCase();
      return name === "charset" ? value : undefined;
    }).filter((value): value is string => value !== undefined);
    if (declarationCodecNeedsText(declaration) && charsets.some((charset) => charset !== "utf-8")) return invalid(context, 415);
    if (declaration.codec === "bytes") output.body = Object.freeze({ contentType: media, value: bytes });
    else {
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { return invalid(context); }
      let value: unknown = text;
      if (declaration.codec === "json") {
        try { value = JSON.parse(text); } catch { return invalid(context); }
      }
      if (!declaration.validate) return invalid(context, 415);
      const result = await declaration.validate(value);
      if (!result || typeof result !== "object") throw new Error("Invalid Standard Schema result");
      if ("issues" in result && result.issues) return invalid(context);
      if (!("value" in result)) throw new Error("Invalid Standard Schema result");
      output.body = Object.freeze({ contentType: media, value: result.value });
    }
  }
  return output;
}

/** Runtime-only declaration binding. This is never returned by RouterManager. */
export interface OperationBinding {
  readonly spec: OperationSpec;
  readonly runtime: OperationRuntimeConfig;
  readonly paramNames: readonly string[];
}

const HTTP_OPERATION_METHODS = new Set([
  "GET", "POST", "PUT", "HEAD", "DELETE", "PATCH", "OPTIONS",
]);

function cloneAndFreeze<T>(value: T, where: string, seen = new WeakSet<object>()): T {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "object") {
    throw new Error("[Contract Error] " + where + " must contain JSON-compatible data.");
  }
  if (seen.has(value)) {
    throw new Error("[Contract Error] " + where + " cannot contain circular references.");
  }
  seen.add(value);
  let copy: unknown;
  if (Array.isArray(value)) {
    copy = value.map((entry, index) => cloneAndFreeze(entry, where + "[" + index + "]", seen));
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("[Contract Error] " + where + " must contain plain JSON objects.");
    }
    const record: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      record[key] = cloneAndFreeze(entry, where + "." + key, seen);
    }
    copy = record;
  }
  seen.delete(value);
  return Object.freeze(copy) as T;
}

function projectSchema(contract: OperationSchema<any>, location: string): {
  schema: OperationSchemaSnapshot;
  validator: StandardSchema | OperationValidator;
} {
  const validator = contract?.schema;
  const converters = validator?.["~standard"]?.jsonSchema;
  if (!validator || typeof validator["~standard"]?.validate !== "function") {
    throw new Error("[Contract Error] " + location + " must provide a Standard Schema validator.");
  }
  let wire: unknown;
  let output: unknown;
  try {
    wire = contract.wireSchema ?? converters?.input?.({ target: "draft-2020-12" });
    output = contract.outputSchema ?? converters?.output?.({ target: "draft-2020-12" });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error("[Contract Error] " + location + " schema projection failed: " + reason);
  }
  if (!wire || typeof wire !== "object" || Array.isArray(wire)) {
    throw new Error("[Contract Error] " + location + " wire schema must be a JSON Schema object.");
  }
  return {
    schema: {
      wire: cloneAndFreeze(wire as OperationJSONSchema, location + " wire schema"),
      ...(output && typeof output === "object" && !Array.isArray(output)
        ? { output: cloneAndFreeze(output as OperationJSONSchema, location + " output schema") }
        : {}),
    },
    validator,
  };
}

function copyOptionalMetadata(spec: OperationSpec): Partial<HttpOperationDescriptor> {
  const result: { -readonly [K in keyof HttpOperationDescriptor]?: HttpOperationDescriptor[K] } = {};
  if (spec.tags !== undefined) result.tags = cloneAndFreeze(spec.tags, "operation tags");
  if (spec.summary !== undefined) result.summary = spec.summary;
  if (spec.description !== undefined) result.description = spec.description;
  if (spec.deprecated !== undefined) result.deprecated = spec.deprecated;
  if (spec.examples !== undefined) result.examples = cloneAndFreeze(spec.examples, "operation examples");
  if (spec.components !== undefined) result.components = cloneAndFreeze(spec.components, "operation components");
  return result;
}

function validateRequiredNames(schema: OperationJSONSchema, fields: readonly string[], location: string): string[] {
  const required = schema.required;
  if (required === undefined) return [];
  if (!Array.isArray(required) || required.some((name) => typeof name !== "string" || !fields.includes(name)) || new Set(required).size !== required.length) {
    throw new Error("[Contract Error] " + location + " required must contain unique declared field names.");
  }
  return required as string[];
}

/** Build and validate a public snapshot plus its private validator binding. */
export function resolveOperation(
  spec: OperationSpec,
  method: string,
  path: string,
  paramNames: readonly string[],
): { descriptor: HttpOperationDescriptor; binding: OperationBinding } {
  if (!HTTP_OPERATION_METHODS.has(method)) {
    throw new Error("[Contract Error] @operation is not supported on " + method + " handlers.");
  }
  if (!spec || typeof spec !== "object") throw new Error("[Contract Error] @operation requires a declaration object.");
  if (typeof spec.operationId !== "string" || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(spec.operationId)) {
    throw new Error("[Contract Error] operationId must be an explicit case-sensitive TypeScript identifier.");
  }
  const operationId = spec.operationId;
  if (!spec.responses || typeof spec.responses !== "object" || Array.isArray(spec.responses) || Object.keys(spec.responses).length === 0) {
    throw new Error("[Contract Error] operation " + operationId + " must declare at least one concrete response status.");
  }
  if (!Array.isArray(spec.security)) {
    throw new Error("[Contract Error] operation " + operationId + " must explicitly declare security (use [] for public access).");
  }
  for (const [index, requirement] of spec.security.entries()) {
    if (!requirement || typeof requirement !== "object" || Array.isArray(requirement) || Object.keys(requirement).length === 0) {
      throw new Error("[Contract Error] operation " + operationId + " security[" + index + "] must name at least one scheme.");
    }
    for (const [scheme, scopes] of Object.entries(requirement)) {
      if (!scheme || !Array.isArray(scopes) || scopes.some((scope) => typeof scope !== "string")) {
        throw new Error("[Contract Error] operation " + operationId + " has an invalid security scheme declaration.");
      }
    }
  }
  for (const [key, value] of Object.entries({ summary: spec.summary, description: spec.description })) {
    if (value !== undefined && typeof value !== "string") {
      throw new Error("[Contract Error] operation " + operationId + " " + key + " must be a string.");
    }
  }
  if (spec.deprecated !== undefined && typeof spec.deprecated !== "boolean") {
    throw new Error("[Contract Error] operation " + operationId + " deprecated must be a boolean.");
  }
  if (spec.tags !== undefined && (!Array.isArray(spec.tags) || spec.tags.some((tag) => typeof tag !== "string" || !tag))) {
    throw new Error("[Contract Error] operation " + operationId + " tags must be nonempty strings.");
  }

  const projectInput = (contract: OperationSchema<any> | undefined, location: string) => {
    if (!contract) return undefined;
    const projected = projectSchema(contract, "operation " + operationId + " " + location);
    return projected.schema;
  };
  const params = projectInput(spec.params, "params");
  if (paramNames.length > 0 && !params) {
    throw new Error("[Contract Error] operation " + operationId + " must declare params for: " + paramNames.join(", ") + ".");
  }
  if (params) {
    const properties = params.wire.properties;
    if (!properties || typeof properties !== "object" || Array.isArray(properties)) {
      throw new Error("[Contract Error] operation " + operationId + " params must provide an enumerable object wire shape.");
    }
    const propertyShapes = properties as Record<string, Record<string, unknown>>;
    const declared = Object.keys(propertyShapes);
    const missing = paramNames.filter((name) => !declared.includes(name));
    const extra = declared.filter((name) => !paramNames.includes(name));
    if (missing.length || extra.length) {
      throw new Error("[Contract Error] operation " + operationId + " params must exactly match path names (" + (paramNames.join(", ") || "none") + "); missing: " + (missing.join(", ") || "none") + "; extra: " + (extra.join(", ") || "none") + ".");
    }
    const required = validateRequiredNames(params.wire, declared, "operation " + operationId + " params");
    const optional = paramNames.filter((name) => !required.includes(name));
    if (optional.length) {
      throw new Error("[Contract Error] operation " + operationId + " path params must be required: " + optional.join(", ") + ".");
    }
    for (const name of paramNames) if (propertyShapes[name]?.type !== "string") {
      throw new Error("[Contract Error] operation " + operationId + " path param " + name + " must accept a string wire value.");
    }
    (params as OperationSchemaSnapshot & { fields?: unknown }).fields = Object.freeze(Object.fromEntries(paramNames.map((name) => [name, Object.freeze({ required: true as const })])));
  }
  const query = projectInput(spec.query, "query");
  if (query) {
    const properties = query.wire.properties as Record<string, unknown> | undefined;
    const keys = properties ? Object.keys(properties) : [];
    const declared = Object.keys(spec.query!.fields ?? {});
    if (!properties || keys.length !== declared.length || keys.some((key) => !Object.hasOwn(spec.query!.fields, key))) {
      throw new Error("[Contract Error] operation " + operationId + " query fields must exactly match its enumerable wire properties.");
    }
    validateRequiredNames(query.wire, keys, "operation " + operationId + " query");
    const fields: Record<string, "scalar" | "repeat"> = {};
    for (const key of keys) {
      const mode = spec.query!.fields[key];
      const shape = properties[key] as Record<string, unknown> | undefined;
      const type = shape?.type;
      if ((mode !== "scalar" && mode !== "repeat") || (mode === "scalar" && type !== "string") || (mode === "repeat" && (type !== "array" || (shape?.items as Record<string, unknown> | undefined)?.type !== "string"))) {
        throw new Error("[Contract Error] operation " + operationId + " query field " + key + " has ambiguous wire cardinality.");
      }
      fields[key] = mode;
    }
    (query as OperationSchemaSnapshot & { fields?: unknown }).fields = Object.freeze(fields);
  }
  const headers = projectInput(spec.headers, "headers");
  if (headers) {
    const properties = headers.wire.properties as Record<string, unknown> | undefined;
    if (!properties || typeof properties !== "object" || Array.isArray(properties)) throw new Error("[Contract Error] operation " + operationId + " headers must provide an enumerable object wire shape.");
    const keys = properties ? Object.keys(properties) : [];
    const required = validateRequiredNames(headers.wire, keys, "operation " + operationId + " headers");
    const fields: Record<string, { required: boolean }> = {};
    for (const key of keys) {
      const shape = properties![key] as Record<string, unknown> | undefined;
      if (key !== key.toLowerCase() || !/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(key) || ["accept", "content-type", "authorization"].includes(key) || shape?.type !== "string") {
        throw new Error("[Contract Error] operation " + operationId + " header " + key + " must be a lowercase string field and cannot declare accept, content-type, or authorization.");
      }
      fields[key] = Object.freeze({ required: required.includes(key) });
    }
    (headers as OperationSchemaSnapshot & { fields?: unknown }).fields = Object.freeze(fields);
  }
  let body: HttpOperationDescriptor["body"];
  if (spec.body !== undefined) {
    if (spec.body.required !== undefined && typeof spec.body.required !== "boolean") {
      throw new Error("[Contract Error] operation " + operationId + " body required must be a boolean.");
    }
    if (!spec.body.content || typeof spec.body.content !== "object" || Array.isArray(spec.body.content) || !Object.keys(spec.body.content).length) throw new Error("[Contract Error] operation " + operationId + " body requires a nonempty media map.");
    if (spec.body.maxBytes !== undefined && (!Number.isSafeInteger(spec.body.maxBytes) || spec.body.maxBytes <= 0)) throw new Error("[Contract Error] operation " + operationId + " body maxBytes must be a positive safe integer.");
    if (method === "GET" || method === "HEAD") throw new Error("[Contract Error] operation " + operationId + " cannot declare a request body on " + method + ".");
    const content: Record<string, { codec: string; schema?: OperationSchemaSnapshot }> = {};
    for (const [media, declaration] of Object.entries(spec.body.content)) {
      if (media !== media.toLowerCase() || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(media)) throw new Error("[Contract Error] operation " + operationId + " has invalid body media " + media + ".");
      let schema: OperationSchemaSnapshot | undefined;
      if (declaration.codec === "json" || declaration.codec === "text") schema = projectInput(declaration, "body " + media);
      else if (declaration.codec !== "bytes" && declaration.codec !== "stream") throw new Error("[Contract Error] operation " + operationId + " has an unknown body codec.");
      content[media] = Object.freeze({ codec: declaration.codec, ...(schema ? { schema } : {}) });
    }
    body = Object.freeze({ content: cloneAndFreeze(content, "operation " + operationId + " body"), required: spec.body.required ?? true, maxBytes: spec.body.maxBytes ?? DEFAULT_MAX_SIZE });
  }

  const responses: Record<string, HttpOperationDescriptor["responses"][string]> = {};
  for (const [status, response] of Object.entries(spec.responses)) {
    if (!/^[1-5][0-9]{2}$/.test(status)) {
      throw new Error("[Contract Error] operation " + operationId + " response status " + status + " must be a concrete HTTP status.");
    }
    if (!response || typeof response.description !== "string" || !response.description.trim()) {
      throw new Error("[Contract Error] operation " + operationId + " response " + status + " requires a description.");
    }
    const content: Record<string, OperationJSONSchema> = {};
    for (const [mediaType, contract] of Object.entries(response.content ?? {})) {
      if (!mediaType.trim()) throw new Error("[Contract Error] operation " + operationId + " response " + status + " has an empty media type.");
      const projected = projectSchema(contract, "operation " + operationId + " response " + status + " " + mediaType);
      if (projected.schema.output) content[mediaType] = projected.schema.output;
    }
    responses[status] = Object.freeze({
      description: response.description,
      ...(Object.keys(content).length ? { content: cloneAndFreeze(content, "operation " + operationId + " responses") } : {}),
    });
  }

  const descriptor: HttpOperationDescriptor = {
    operationId,
    method: method as HttpOperationDescriptor["method"],
    path,
    ...(params ? { params } : {}),
    ...(query ? { query } : {}),
    ...(headers ? { headers } : {}),
    ...(body ? { body } : {}),
    responses: cloneAndFreeze(responses, "operation " + operationId + " responses"),
    security: cloneAndFreeze(spec.security, "operation " + operationId + " security"),
    ...copyOptionalMetadata(spec),
  };
  const runtimeContent: Record<string, RuntimeBodyMedia> = {};
  if (spec.body) {
    for (const [media, declaration] of Object.entries(spec.body.content)) {
      const schemaSnapshot = body?.content[media]?.schema;
      const captured = (declaration.codec === "json" || declaration.codec === "text") && schemaSnapshot
        ? captureRuntimeSchema(declaration, schemaSnapshot)
        : undefined;
      runtimeContent[media] = Object.freeze({
        codec: declaration.codec,
        ...(captured ? { wire: captured.wire, validate: captured.validate } : {}),
      });
    }
  }
  const runtime: OperationRuntimeConfig = Object.freeze({
    operationId,
    ...(spec.params && params ? { params: captureRuntimeSchema(spec.params, params) } : {}),
    ...(spec.query && query ? { query: Object.freeze({ ...captureRuntimeSchema(spec.query, query), fields: Object.freeze({ ...spec.query.fields }) }) } : {}),
    ...(spec.headers && headers ? { headers: captureRuntimeSchema(spec.headers, headers) } : {}),
    ...(spec.body && body ? { body: Object.freeze({ required: body.required, maxBytes: body.maxBytes, content: Object.freeze(runtimeContent) }) } : {}),
  });
  return {
    descriptor: cloneAndFreeze(descriptor, "operation " + operationId),
    binding: Object.freeze({ spec, runtime, paramNames: Object.freeze([...paramNames]) }),
  };
}
