import { Methods } from "../router/methods.router";
import type { methodsKeys } from "../router/methods.router";
import { prepareOperationInput, withOperationInput } from "../contracts/operation.contract";
import type { PortableContext } from "../http/ctx/portable";
import type { PortableRes } from "../http/res/portable";
import type { PortableGuard } from "../guard/@/portable.guard";
import type { HttpRouteConfig, HttpRouteMatch, HttpPathPolicy, FallbackRouteConfig } from "../router/router.portable";
import type { OperationBinding } from "../contracts/operation.contract";

export interface HttpCoordinatorHost {
  readonly globalGuards: readonly PortableGuard[];
  readonly methodNotAllowed: boolean;
  readonly observabilityRuntime: unknown;
  readonly httpRoutes: readonly HttpRouteConfig[];
  match(method: methodsKeys, path: string): HttpRouteMatch;
  getFallback(path: string): FallbackRouteConfig | undefined;
  inspectHttpPath(path: string): HttpPathPolicy | undefined;
  getOperationBinding(id: string): OperationBinding | undefined;
  processWSS(context: PortableContext, path: string, onUpgrade?: (success: boolean | undefined, data?: Record<string, unknown>) => void): Response | Promise<Response>;
  errorHandler(response: PortableRes, error: unknown): Response;
}

export function asResponse(value: unknown): Response {
  if (value instanceof Response) return value;

  console.error(
    "[rossa] Guard factory not invoked? Expected a Response but got:",
    value,
  );
  return new Response("Internal Server Error: guard factory not invoked", {
    status: 500,
  });
}

export function cancelledResponse(): Response {
  return new Response(null, { status: 499, headers: { "cache-control": "no-store" } });
}


export type GuardNext = () => Promise<Response> | Response;
export type GuardTerminal = () => Promise<Response> | Response;
type GuardMiddleware<Context> = (ctx: Context, next: GuardNext) => Promise<Response>;

/**
 * Creates the continuation for one guard stage.
 *
 * Every invocation of the returned `next` advances a single per-request
 * cursor. Guards still receive a `next` continuation, but the continuation is
 * no longer an async recursive closure per guard: the stage owns one cursor
 * and one terminal, and `next` calls the current guard directly. Reaching the
 * end of the stage calls the terminal (route dispatch or the handler), which
 * is also what a repeated `next()` does once the cursor is exhausted.
 */
export function createGuardStage<Context>(
  ctx: Context,
  guards: readonly GuardMiddleware<Context>[],
  terminal: GuardTerminal,
): GuardNext {
  const state = { index: 0 };
  const next: GuardNext = () => {
    if (state.index >= guards.length) return terminal();
    return guards[state.index++]!(ctx, next);
  };
  return next;
}


export async function pipeline(this: HttpCoordinatorHost,
    ctx: PortableContext,
    onWssUpgrade?: (
      success: boolean | undefined,
      data?: Record<string, unknown>,
    ) => void,
  ) {
    try {
      if (ctx.req.request.signal.aborted) return cancelledResponse();
      // With no global guards the recursive continuation is pure overhead:
      // dispatch straight into the router, which may in turn call a terminal
      // handler synchronously.
      if (this.globalGuards.length === 0) {
        const result = processRouter.call(this, ctx, onWssUpgrade);
        const response = result instanceof Response ? result : asResponse(await result);
        return ctx.synthesizedHead ? withoutHeadBody(response) : response;
      }

      // If the global chain finishes successfully, hand the request off to
      // the Router. The guard array is read live: registration mutates it in
      // place, so guards added before a request still run in the same order.
      const nextGlobal = createGuardStage(ctx, this.globalGuards, () =>
        processRouter.call(this, ctx, onWssUpgrade),
      );

      const response = asResponse(await nextGlobal());
      return ctx.synthesizedHead ? withoutHeadBody(response) : response;
    } catch (error: any) {
      const signal = ctx.req.request.signal;
      if (signal.aborted && (error === signal.reason || error?.name === "AbortError")) {
        return cancelledResponse();
      }
      const response = this.errorHandler(ctx.res, error);
      return ctx.synthesizedHead ? withoutHeadBody(response) : response;
    }
}

export function withoutHeadBody(response: Response): Response {
    if (response.body) {
      try { void response.body.cancel().catch(() => {}); } catch {}
    }
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
}

export function processRouter(this: HttpCoordinatorHost,
    ctx: PortableContext,
    onWssUpgrade?: (
      success: boolean | undefined,
      data?: Record<string, unknown>,
    ) => void,
  ): Response | Promise<Response> {
    //

    const method = ctx.req.method as methodsKeys;
    const currentPathname = ctx.req.routePath;

    // STEP A: Intercept WebSocket Upgrade Requests

    if (ctx.req.isWSS) {
      return this.processWSS(ctx, currentPathname, onWssUpgrade);
      // return the websocket object
    }

    // --- Get the path ---------------------------------------------------------------

    const _method = ctx.req.isEventStream ? "EVENT" : method;

    let dispatchMethod = _method;
    let selected = this.match(_method, currentPathname);
    let synthesizedHead = false;
    let fallbackSelected = false;
    if (_method === "HEAD" && !selected.handler) {
      const getRoute = this.match("GET", currentPathname);
      if (getRoute.handler && getRoute.headFallback) {
        selected = getRoute;
        dispatchMethod = "GET";
        synthesizedHead = true;
      }
    }

    let handler: ((context: PortableContext) => Response | Promise<Response>) | undefined =
      selected.handler as ((context: PortableContext) => Response | Promise<Response>) | undefined;
    let {
      guards = [],
      params,
      methodKeys = [],
      controller,
      operation,
    } = selected;

    if (!handler) {
      const fallback =
        _method === "GET" || _method === "HEAD"
          ? this.getFallback(currentPathname)
          : undefined;
      const pathPolicy =
        _method !== "EVENT" && (this.methodNotAllowed || fallback !== undefined)
          ? this.inspectHttpPath(currentPathname)
          : undefined;
      if (!pathPolicy && fallback) {
        let fallbackMethod = _method;
        let fallbackSynthesizedHead = false;
        let fallbackEntry = fallback.methods[_method];
        if (_method === "HEAD" && !fallbackEntry && fallback.methods.GET) {
          fallbackMethod = "GET";
          fallbackEntry = fallback.methods.GET;
          fallbackSynthesizedHead = true;
        }
        if (fallbackEntry) {
          guards = fallbackEntry.guards;
          handler = fallbackEntry.handler as (context: PortableContext) => Response | Promise<Response>;
          params = {};
          methodKeys = fallback.methodKeys;
          controller = fallback.controller;
          dispatchMethod = fallbackMethod;
          synthesizedHead = fallbackSynthesizedHead;
          fallbackSelected = true;
        }
      }
      if (!handler) {
        if (this.methodNotAllowed && pathPolicy && _method !== "EVENT") {
          return ctx.res.header({ Allow: pathPolicy.methods.join(", ") }).null(405);
        }
        return ctx.res.null(404);
      }
    }

    if (this.observabilityRuntime) {
      ctx.observabilityRouteId = fallbackSelected ? "<fallback>" :
        this.httpRoutes.find(
          (entry) =>
            entry.controller === controller &&
            entry.methodKeys.includes(dispatchMethod) &&
            entry.regex.test(currentPathname),
        )?.path ?? "<matched>";
    }

    ctx.params = params;
    ctx.method = _method;
    ctx.methods = [...methodKeys];
    if (dispatchMethod === "GET" && synthesizedHead && !ctx.methods.includes("HEAD")) ctx.methods.push("HEAD");
    ctx.synthesizedHead = synthesizedHead;

    // Ordinary unguarded routes have no continuation to build: call the
    // handler directly. Its `Response` is returned as-is, promises are
    // assimilated by the caller, and synchronous throws surface to the
    // pipeline's error handling exactly like the nested closure did.
    // Programmatic routes (MCP) keep the existing flow in this experiment.
    if (
      guards.length === 0 &&
      !operation &&
      dispatchMethod !== "EVENT" &&
      controller?.prototype instanceof Methods
    ) {
      return handler(ctx);
    }

    const capturedParams = Object.freeze({ ...params });
    const operationBinding = operation
      ? this.getOperationBinding(operation.operationId)
      : undefined;
    let preparation: ReturnType<typeof prepareOperationInput> | undefined;

    const terminal: GuardTerminal = operationBinding
      ? async () => {
          preparation ??= prepareOperationInput(
            ctx,
            operationBinding.runtime,
            capturedParams,
            operationBinding.paramNames,
          );
          const input = await preparation;
          if (input instanceof Response) return input;
          return await withOperationInput(
            ctx,
            operationBinding.spec,
            input,
            () => handler(ctx),
          );
        }
      : () => handler(ctx);

    // ---  ---------------------------------------------------------------

    return createGuardStage(ctx, guards, terminal)();
  }
