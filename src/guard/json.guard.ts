import { createGuard } from "./@/base.guard";
import { sendError } from "@/http/res";
import type { AnySchema } from "@/schema";
import {
  checkContentLength,
  readBodyWithinLimit,
  resolveMaxSize,
} from "./shared/body-cap.util";
import { RequestBodyTooLargeError } from "@/http/req/req.http";

const ALLOWED_METHODS = ["POST", "PUT", "PATCH"];

export const DEFAULT_MAX_SIZE = 1 * 1024 * 1024; // Default 1 MB limit

function validateStructuralLimit(value: number | undefined, name: string): void {
  if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0)) {
    throw new RangeError(`${name} must be a positive safe integer`);
  }
}

/** Returns whether the JSON value exceeds either configured structural cap. */
function exceedsStructure(
  root: Record<string, unknown> | unknown[],
  maxDepth: number | undefined,
  maxNodes: number | undefined,
): boolean {
  let nodes = 1; // Include the root object or array.
  if (maxNodes !== undefined && nodes > maxNodes) return true;
  if (maxDepth !== undefined && maxDepth < 1) return true;

  // Walk iteratively with one cursor per active container, avoiding recursion
  // and avoiding a stack containing every value in a wide JSON object/array.
  const stack: Array<{
    container: Record<string, unknown> | unknown[];
    depth: number;
    keys?: string[];
    index: number;
  }> = [{ container: root, depth: 1, index: 0 }];

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    const container = frame.container;
    let keys: string[] | undefined;
    let length: number;
    if (Array.isArray(container)) {
      length = container.length;
    } else {
      keys = frame.keys ??= Object.keys(container);
      length = keys.length;
    }
    if (frame.index >= length) {
      stack.pop();
      continue;
    }

    const index = frame.index++;
    const value = Array.isArray(container)
      ? container[index]
      : container[keys![index]!];
    nodes++;
    if (maxNodes !== undefined && nodes > maxNodes) return true;

    if (value !== null && typeof value === "object") {
      const depth = frame.depth + 1;
      if (maxDepth !== undefined && depth > maxDepth) return true;
      stack.push({ container: value as Record<string, unknown> | unknown[], depth, index: 0 });
    }
  }
  return false;
}

/**
 * Parses and validates JSON request bodies for POST, PUT, and PATCH requests.
 *
 * The validated value is stored on `ctx.body` (the same field populated by
 * `keys([...])`) and, for backwards compatibility, on the request as `_json`.
 * Handlers should read `ctx.body`; `ctx.req._json` remains supported.
 *
 * @param schema - Schema used to validate the parsed JSON object.
 * @returns A guard factory that accepts a schema and optional error config.
 */
export const json = createGuard<AnySchema>(
  async (ctx, next, schema, errorConfig) => {
    validateStructuralLimit(errorConfig.maxDepth, "maxDepth");
    validateStructuralLimit(errorConfig.maxNodes, "maxNodes");
    if (!ALLOWED_METHODS.includes(ctx.req.method.toUpperCase())) {
      return await next();
    }

    const contentType = ctx.req.headers
      .get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase();
    if (contentType !== "application/json") {
      return sendError({
        code: 415,
        message: "Content-Type must be application/json",
      });
    }

    // 1. Check Payload Size Limit via Content-Length
    const maxAllowedBytes = resolveMaxSize(errorConfig.maxSize);
    const declaredError = checkContentLength(ctx.req.headers, maxAllowedBytes);
    if (declaredError) return declaredError;

    // 2. Read raw string to detect empty body and validate raw JSON syntax
    let rawText = "";
    try {
      const body = await readBodyWithinLimit(ctx.req.request, maxAllowedBytes);
      if (body instanceof Response) return body;
      rawText = new TextDecoder().decode(body);
      // Keep later request helpers coherent after this guard consumes the body.
      ctx.req["_txt"] = rawText;
    } catch {
      return sendError({
        code: 400,
        message: "Failed to read request stream",
      });
    }

    if (!rawText || rawText.trim().length === 0) {
      return sendError({
        code: 400,
        message: "Request body cannot be empty",
      });
    }

    // 3. Parse JSON syntax (catches trailing commas, single quotes, malformed syntax)
    let body: any;
    try {
      body = JSON.parse(rawText);
    } catch (e: any) {
      return sendError({
        code: 400,
        message: `Invalid JSON syntax: ${e.message}`,
      });
    }

    // 4. Ensure payload is a JSON object (rejects primitive values like raw numbers/strings)
    if (typeof body !== "object" || body === null) {
      return sendError({
        code: 400,
        message: "JSON payload must be a valid JSON object or array",
      });
    }

    if (
      exceedsStructure(body, errorConfig.maxDepth, errorConfig.maxNodes)
    ) {
      return sendError({ code: 413, message: "JSON structure exceeded configured limits" });
    }

    // 5. Validate the parsed object against the supplied schema
    const result = schema.safeParse(body);

    if (!result.success) {
      return sendError({
        ...errorConfig,
        message: `Validation failed: ${result.error.issues
          .map((issue) => issue.message)
          .join(", ")}`,
      }, errorConfig.includeIssues ? {
        issues: result.error.issues.map((issue) => ({
          code: issue.code ?? "custom",
          path: issue.path,
          message: issue.message,
        })),
      } : undefined);
    }

    ctx.req["_json"] = result.data;
    ctx.body = result.data;

    return await next();
  },
  { id: "json-validator", code: 400 },
);

/*
-------------------------

-------------------------
*/
export interface RequireKeysOptions {
  keys: string[];
}

/**
 * Requires the JSON request body to contain each listed key and stores the
 * parsed body in `ctx.body`.
 *
 * @param keys - Required top-level body keys.
 * @returns A guard factory that accepts required keys and optional error config.
 */
export const keys = createGuard<string[]>(
  async (ctx, next, keys, errorConfig) => {
    if (
      errorConfig.maxSize !== undefined &&
      (!Number.isSafeInteger(errorConfig.maxSize) || errorConfig.maxSize <= 0)
    ) {
      throw new RangeError("maxSize must be a positive safe integer");
    }
    let body: Record<string, any>;
    try {
      const bodyOptions =
        errorConfig.maxSize === undefined
          ? undefined
          : { maxSize: errorConfig.maxSize };
      body = await ctx.req.json(bodyOptions);
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError) {
        return sendError({ code: 413, message: error.message });
      }
      throw error;
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return sendError({ code: 400, message: "JSON body must be an object" });
    }
    const missingKeys = keys.filter((key) => !Object.hasOwn(body, key));

    if (missingKeys.length > 0) {
      return sendError({
        code: 400,
        message: `Missing required fields: ${missingKeys.join(", ")}`,
      });
    }

    ctx.body = body;
    return await next();
  },
  { id: "require-keys", code: 400 },
);
