import { isBufferedResponse } from "@/core/lifecycle";
import { sendError } from "@/http/res/error.res";
import { createGuard } from "./@/base.guard";

/** A schema supported by Rossa's native or Standard Schema validation API. */
export type ResponseSchema = {
  safeParse(value: unknown): unknown;
} | {
  readonly "~standard": {
    validate(value: unknown): unknown;
  };
};

export interface ResponseSchemaOptions {
  /** Maximum response body size in bytes. Defaults to 1 MiB. */
  maxSize?: number;
}

const DEFAULT_MAX_SIZE = 1024 * 1024;
const SAFE_FAILURE = () =>
  sendError({ code: 500, message: "Internal Server Error" });

function isJsonMediaType(value: string | null): boolean {
  if (!value) return false;
  const mediaType = value.split(";", 1)[0]!.trim().toLowerCase();
  return mediaType === "application/json" ||
    /^application\/[a-z0-9!#$&^_.+-]+\+json$/.test(mediaType);
}

async function readBounded(response: Response, maxSize: number): Promise<Uint8Array> {
  const body = response.body;
  if (!body) throw new Error("empty body");

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxSize) {
        await reader.cancel();
        throw new Error("body limit exceeded");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function conforms(schema: ResponseSchema, value: unknown): Promise<boolean> {
  try {
    if ("safeParse" in schema && typeof schema.safeParse === "function") {
      const result: any = await schema.safeParse(value);
      return result?.success === true;
    }
    if ("~standard" in schema && typeof schema["~standard"]?.validate === "function") {
      const result: any = await schema["~standard"].validate(value);
      return result != null && result.issues === undefined;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Assert that selected handler responses match their JSON schemas.
 *
 * This guard is opt-in and validates only Rossa-buffered JSON responses whose
 * status appears in `statusSchemas`. Valid responses are returned by identity.
 */
export function responseSchema(
  statusSchemas: Record<number, ResponseSchema>,
  options: ResponseSchemaOptions = {},
) {
  if (!statusSchemas || typeof statusSchemas !== "object" || Array.isArray(statusSchemas)) {
    throw new TypeError("responseSchema requires a status-to-schema object");
  }
  const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE;
  if (!Number.isSafeInteger(maxSize) || maxSize <= 0) {
    throw new RangeError("responseSchema maxSize must be a positive safe integer");
  }

  const schemas = new Map<number, ResponseSchema>();
  for (const [key, schema] of Object.entries(statusSchemas)) {
    const status = Number(key);
    if (!/^\d{3}$/.test(key) || !Number.isInteger(status) || status < 100 || status > 599) {
      throw new RangeError("responseSchema keys must be integer HTTP statuses from 100 to 599");
    }
    if (!schema || typeof schema !== "object" ||
      !(typeof (schema as any).safeParse === "function" ||
        typeof (schema as any)["~standard"]?.validate === "function")) {
      throw new TypeError("responseSchema values must implement safeParse or Standard Schema");
    }
    schemas.set(status, schema);
  }

  return createGuard(async (_ctx, next) => {
    const response = await next();
    const schema = schemas.get(response.status);
    if (!schema) return response;

    try {
      if (!isBufferedResponse(response) || !isJsonMediaType(response.headers.get("content-type"))) {
        return SAFE_FAILURE();
      }
      const encoding = response.headers.get("content-encoding");
      if (encoding && encoding.trim().toLowerCase() !== "identity") return SAFE_FAILURE();

      const bytes = await readBounded(response.clone(), maxSize);
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      const value = JSON.parse(text);
      if (!(await conforms(schema, value))) return SAFE_FAILURE();
      return response;
    } catch {
      return SAFE_FAILURE();
    }
  }, { id: "response-schema" })();
}
