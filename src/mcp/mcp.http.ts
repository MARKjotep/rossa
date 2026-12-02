import { AsyncLocalStorage } from "node:async_hooks";
import {
  createMcpHandler,
  originValidationResponse,
  McpServer,
  type McpRequestContext,
} from "@modelcontextprotocol/server";
import type { ctx as RossaContext } from "@/http/ctx";
import type { McpController } from "./mcp.controller";
import { runWithMcpExchange, type ObservabilityRuntime } from "@/observability";

/**
 * Produces a fresh MCP server for one HTTP exchange. Under the SDK's v2
 * handler the factory runs once per request, so per-request tools are possible.
 * When called through `createMcpRoute`, the second argument is Rossa's context;
 * zero-argument factories remain assignable.
 */
export type McpServerFactory = (
  context: McpRequestContext,
  /** Rossa request context, available when mounted through {@link createMcpRoute}. */
  requestContext?: RossaContext,
) => McpServer | Promise<McpServer>;

export interface McpOptions {
  /**
   * Allowed browser `Origin` values. Entries may be full origins
   * (`https://app.example.com`), plain hostnames (`app.example.com`), or
   * scheme wildcards (`https://*`, `http://*`, `moz-extension://*`). Full
   * origins are matched exactly (scheme, host, and port); hostnames are
   * matched port-agnostically, in either scheme.
   *
   * A scheme wildcard allows every origin that uses that scheme: `https://*`
   * admits any https origin but not http, and `http://*` the reverse. Rossa
   * matches the `http`/`https` forms itself because the underlying MCP SDK
   * wildcard rule only covers non-web schemes; extension wildcards such as
   * `moz-extension://*` are validated by the SDK as before.
   *
   * Requests without an `Origin` header always pass, as non-browser MCP
   * clients do not send one. When omitted, Origin validation is disabled;
   * production apps should set this or use the CORS and IP guards.
   */
  origin?: string | string[];
}

export type McpRequestHandler = (ctx: RossaContext) => Promise<Response>;

/**
 * Wraps an `McpController` class or instance in the per-request SDK factory.
 * A fresh controller is created for every exchange when given a class; an
 * explicitly supplied instance remains shared.
 */
export function createMcpControllerFactory(
  controllerClass: (new () => McpController) | McpController,
): McpServerFactory {
  const Controller =
    typeof controllerClass === "function"
      ? controllerClass
      : controllerClass.constructor as new () => McpController;
  const createController =
    typeof controllerClass === "function"
      ? () => new controllerClass()
      : () => controllerClass;

  return async (_mcpContext, requestContext) => {
    const controller = createController();
    const server = new McpServer({
      name: Controller.name || "McpController",
      version: "0.0.0",
    });
    // Direct SDK users can still use one-argument build methods. Rossa routes
    // always bind and supply the framework context before invoking the factory.
    await controller.build(server, requestContext!);
    return server;
  };
}

interface OriginAllowlist {
  /** Exact origins (scheme, host, port) matched by Rossa. */
  origins: Set<string>;
  /** `http:` / `https:` scheme wildcards matched by Rossa. */
  schemes: Set<string>;
  /** Hostname rules handed to the SDK validator (plain hosts + non-web wildcards). */
  hostnames: string[];
}

/** Matches a bare scheme wildcard such as `https://*` or `moz-extension://*`. */
const SCHEME_WILDCARD = /^([a-z][a-z0-9+.-]*):\/\/\*$/i;

function compileOrigins(origin: string | string[]): OriginAllowlist {
  const allowlist: OriginAllowlist = {
    origins: new Set(),
    schemes: new Set(),
    hostnames: [],
  };

  for (const entry of Array.isArray(origin) ? origin : [origin]) {
    const value = entry.trim();
    if (!value) continue;

    const wildcard = SCHEME_WILDCARD.exec(value);
    if (wildcard) {
      const scheme = `${wildcard[1]!.toLowerCase()}:`;
      // SDK 2.4.0 ignores web-scheme wildcards, so Rossa honours them itself.
      if (scheme === "http:" || scheme === "https:") {
        allowlist.schemes.add(scheme);
      } else {
        allowlist.hostnames.push(value);
      }
      continue;
    }

    try {
      allowlist.origins.add(new URL(value).origin);
    } catch {
      allowlist.hostnames.push(value);
    }
  }

  return allowlist;
}

function validateOrigin(
  request: Request,
  allowlist: OriginAllowlist,
): Response | undefined {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return undefined;

  try {
    const origin = new URL(originHeader);
    if (allowlist.origins.has(origin.origin)) return undefined;
    if (allowlist.schemes.has(origin.protocol)) return undefined;
  } catch {
    // Fall through to the SDK validator so malformed/opaque origins get a 403.
  }

  return originValidationResponse(request, allowlist.hostnames);
}

/**
 * Builds the Rossa route handler for an MCP endpoint. The returned function
 * receives the framework context, normalizes Origin policy, and delegates the
 * untouched web-standard request/response to the SDK handler so SSE streams
 * pass through unchanged.
 */
export function createMcpRoute(
  factory: McpServerFactory,
  options: McpOptions = {},
  routeId = "",
  observability?: ObservabilityRuntime,
): McpRequestHandler {
  // Keep one SDK handler for its event/replay state while binding each active
  // HTTP exchange to its own Rossa context, including when the SDK clones a
  // request while routing legacy protocol traffic.
  const requestContextStorage = new AsyncLocalStorage<RossaContext>();
  const handler = createMcpHandler((mcpContext) => {
    return factory(mcpContext, requestContextStorage.getStore());
  });
  const allowlist =
    options.origin === undefined ? undefined : compileOrigins(options.origin);

  return async (ctx) => {
    if (allowlist) {
      const rejected = validateOrigin(ctx.req.request, allowlist);
      if (rejected) return rejected;
    }

    return runWithMcpExchange(ctx, routeId, observability, () =>
      requestContextStorage.run(ctx, () => handler.fetch(ctx.req.request)),
    );
  };
}
