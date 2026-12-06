import { ctx } from "@/http/ctx";
import { Req } from "@/http/req";
import { Res } from "@/http/res";
import type { ContentEncodingType } from "@/http/res/res.compressor";
import { Methods, route, RouterManager } from "@/router";
import type { methodsKeys } from "@/router/methods.router";
import { log } from "@xyrah/u";
import type { SocketAddress, WebSocketHandler } from "bun";
import type { TrustProxyPolicy } from "@/http/req/client-ip";
import { StaticFileServer } from "./static-server";
import { dirname, isAbsolute, join } from "path";
import { logger, loggerFN } from "@/guard/logger.guard";
import { isBufferedResponse, ManagedLifecycle } from "./lifecycle";
import {
  prepareOperationInput,
  withOperationInput,
} from "@/contracts/operation.contract";
import {
  createSocketConfig,
  WSSMAN,
  type WssMessageRateLimit,
  type WssResourceLimits,
  type wssMessage,
} from "@/wss/config.wss";
import {
  createObservabilityRuntime,
  emitHttpOutcome,
  observeDatabase,
  resolveCorrelationId,
  trustedTraceContext,
  type MetricSnapshot,
  type ObservabilityOptions,
  type ObservabilityRuntime,
} from "@/observability";
import {
  PluginManager,
  PluginStartupError,
  type RossaPlugin,
} from "@/plugins/plugin.main";
import {
  createDiagnosticsSnapshot,
  type DiagnosticsSnapshot,
} from "@/observability/diagnostics";
import type { WssSharedStateOptions } from "../wss/wss-manager";
//-- Types

export interface dev {
  path?: string;
  hostname?: string;
  method?: string;
  port?: number;
}

export interface serverOptions {
  server: Partial<Bun.Serve.Options<any, never>> &
    dev & {
      /** Maximum number of in-flight HTTP requests accepted by this server. */
      maxConcurrentRequests?: number;
      /**
       * Called after Bun has bound the server, so `port` is the port actually
       * in use (including an OS-assigned ephemeral port when `port: 0`).
       *
       * The second argument is the bound `Bun.Server`; its `url` reflects the
       * effective host, port, and `https` scheme when `tls` is set.
       */
      fn?: (port: number, server: Bun.Server<any>) => void;
    };
  wss?: RossaWebSocketOptions | undefined;
}

export type RossaWebSocketOptions = Partial<WebSocketHandler<any>> & {
  /** Optional fixed-window incoming message limit applied separately per socket. */
  messageRateLimit?: WssMessageRateLimit;
  /** Maximum number of pending upgrades and open sockets accepted by this server. */
  maxConnections?: number;
  /** Process-wide maximum distinct topic state entries in the WSS manager. */
  maxTopics?: number;
  /** Process-wide maximum queued/running history saves per topic. Overflow skips the history copy. */
  maxPendingHistorySaves?: number;
  /** Explicit Redis-compatible shared presence and live broadcast capabilities. */
  sharedState?: WssSharedStateOptions;
};

export interface RossaTestOptions {
  /** Explicit transport peer for in-process tests. */
  peerIP?: SocketAddress | null;
}

export interface RossaOptions {
  /** Opt in to forwarded client addresses only through trusted proxies. */
  trustProxy?: TrustProxyPolicy;
  basePath?: string;
  clientPath?: string;
  dirPath?: string;
  /** Return 405 with Allow for known ordinary HTTP paths on method misses. */
  methodNotAllowed?: boolean;

  /** Additional static-file extensions to recognize, with or without a leading dot. */
  fileExtensions?: string[];
  logError?: boolean | undefined;
  Encoding?: ContentEncodingType;
  /** Optional best-effort sink for sanitized framework outcome events. */
  observability?: ObservabilityOptions;
}

//-- Rossa

/**
 * Turns a pipeline result into a `Response`.
 *
 * Guards and handlers are expected to return a `Response`. When a guard factory
 * is mounted without invoking it (`@use(createGuard(...))` instead of
 * `@use(createGuard(...)(...))`), the factory is called with `(ctx, next)` and
 * returns the inner interceptor. Bun would then serve its default page, so this
 * check answers with an explicit 500 instead.
 */
function asResponse(value: unknown): Response {
  if (value instanceof Response) return value;

  console.error(
    "[rossa] Guard factory not invoked? Expected a Response but got:",
    value,
  );
  return new Response("Internal Server Error: guard factory not invoked", {
    status: 500,
  });
}

function cancelledResponse(): Response {
  return new Response(null, { status: 499, headers: { "cache-control": "no-store" } });
}

function recordHttpResponse(
  runtime: ObservabilityRuntime | undefined,
  correlationId: string | undefined,
  started: number,
  response: Response,
  routeId: string,
  forced?: "admission_rejected" | "error",
): Response {
  if (!runtime || correlationId === undefined) return response;
  const status = response.status;
  const outcome =
    forced ??
    (status === 499
      ? "cancelled"
      : status === 404
      ? "unmatched_route"
      : status >= 500
        ? "error"
        : status === 401 || status === 403 || status === 429 || status === 503
          ? "short_circuit"
          : status >= 400
            ? "malformed_input"
            : "success");
  emitHttpOutcome(
    runtime,
    correlationId,
    routeId,
    status,
    Math.max(0, performance.now() - started),
    outcome,
  );
  return response;
}

type GuardNext = () => Promise<Response> | Response;
type GuardTerminal = () => Promise<Response> | Response;
type GuardMiddleware = (ctx: ctx, next: GuardNext) => Promise<Response>;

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
function createGuardStage(
  ctx: ctx,
  guards: readonly GuardMiddleware[],
  terminal: GuardTerminal,
): GuardNext {
  const state = { index: 0 };
  const next: GuardNext = () => {
    if (state.index >= guards.length) return terminal();
    return guards[state.index++]!(ctx, next);
  };
  return next;
}

export class Rossa extends RouterManager {
  /** Explicit readiness and bounded shutdown controls for the current server. */
  readonly lifecycle = new ManagedLifecycle();
  protected options: Omit<
    Required<RossaOptions>,
    "fileExtensions" | "observability" | "methodNotAllowed" | "trustProxy"
  >;
  declare fileServer: StaticFileServer;
  private fileDetector?: {
    server: StaticFileServer;
    method: StaticFileServer["isFile"];
    bound: StaticFileServer["isFile"];
  };
  private clientRoot: string;
  private readonly methodNotAllowed: boolean;
  private readonly trustProxy: TrustProxyPolicy | undefined;
  private readonly observabilityRuntime: ObservabilityRuntime | undefined;
  private readonly plugins = new PluginManager();
  private pluginStartAttempted = false;
  constructor(options: RossaOptions = {}) {
    super(options.basePath || "");
    this.methodNotAllowed = options.methodNotAllowed === true;
    if (options.trustProxy && (typeof options.trustProxy.trust !== "function" || !Number.isSafeInteger(options.trustProxy.maxHops) || options.trustProxy.maxHops < 1)) {
      throw new RangeError("trustProxy requires a trust predicate and a positive safe integer maxHops");
    }
    this.trustProxy = options.trustProxy && { ...options.trustProxy };

    this.options = {
      basePath: options.basePath || "",
      clientPath: options.clientPath || "./client",
      dirPath: options.dirPath || "./src", // The location where the server is anchored
      logError: Boolean(options.logError),
      Encoding: options.Encoding || "br",
    };

    // Static file server here.

    this.clientRoot = this.getClientRoot;
    this.observabilityRuntime = createObservabilityRuntime(
      options.observability,
    );

    this.fileServer = new StaticFileServer(
      this.clientRoot,
      options.fileExtensions || [],
    );
  }

  protected override getMcpObservabilityRuntime():
    ObservabilityRuntime | undefined {
    return this.observabilityRuntime;
  }

  /** Returns an immutable, redacted snapshot for local operational tooling. */
  getDiagnostics(): DiagnosticsSnapshot {
    return createDiagnosticsSnapshot(
      this.getDiagnosticsRoutes(),
      this.getDiagnosticsGlobalGuards(),
      this.plugins.diagnostics(),
    );
  }

  /** Returns bounded metrics when `observability.metrics` was enabled at construction. */
  getMetrics():
    | Readonly<{
        app: MetricSnapshot;
        wss: ReturnType<typeof WSSMAN.metricsSnapshot>;
      }>
    | undefined {
    const metrics = this.observabilityRuntime?.metrics;
    return metrics
      ? Object.freeze({
          app: metrics.snapshot(),
          wss: WSSMAN.metricsSnapshot(),
        })
      : undefined;
  }

  /** Times one explicitly owned DB operation when metrics are enabled. */
  observeDatabase<T>(
    operation: "read" | "write" | "transaction",
    run: () => T | PromiseLike<T>,
  ): Promise<T> {
    const metrics = this.observabilityRuntime?.metrics;
    return metrics
      ? observeDatabase(metrics, operation, run)
      : Promise.resolve().then(run);
  }

  /**
   * Registers one or more plugin definitions on this app before startup.
   *
   * The whole batch is checked for invalid definitions and duplicate IDs before
   * any entries are added. `start()` then validates dependencies and initializes
   * the plugins. Registration order breaks ties between ready plugins.
   *
   * @param plugins - Definitions created by a factory or supplied as objects.
   * @returns This app for chaining.
   * @throws If registration is closed or the batch contains invalid entries.
   */
  usePlugin(...plugins: RossaPlugin[]): this {
    if (this.pluginStartAttempted || this.lifecycle.state !== "starting") {
      throw new Error("Rossa plugins must be registered before the app starts");
    }
    this.plugins.register(...plugins);
    return this;
  }

  /**
   * Initializes registered plugins in dependency order and binds the Bun server.
   *
   * If initialization or binding fails, completed plugin setups are disposed
   * in reverse order. An app with plugins can only attempt startup once.
   *
   * @param server - HTTP listener options.
   * @param wss - Optional WebSocket settings.
   * @returns The bound Bun server.
   * @throws {PluginStartupError} If plugin initialization or server startup fails.
   */
  async start(
    server: serverOptions["server"] = {},
    wss: serverOptions["wss"] = {},
  ): Promise<Bun.Server<any>> {
    if (this.plugins.size === 0) {
      return this.serve(server, wss);
    }
    if (this.pluginStartAttempted) {
      throw new Error("A plugin-backed Rossa app can only be started once");
    }
    this.pluginStartAttempted = true;
    try {
      // Validate the whole graph before any plugin can perform side effects.
      const ordered = this.plugins.order();
      await this.plugins.initialize(ordered, {
        registerController: (...controllers) => this.register(...controllers),
        useGuard: (...guards) => this.use(...guards),
        registerMCP: (...controllers) => this.registerMCP(...controllers),
      });
      if (this.lifecycle.state !== "starting") {
        throw new Error(
          "Rossa lifecycle was shut down during plugin startup; refusing to bind",
        );
      }
      this.lifecycle.setShutdownCleanup(() => this.plugins.cleanup());
      return this.serveInternal(server, wss);
    } catch (cause) {
      await this.lifecycle.waitForStartupStop();
      const cleanupErrors: unknown[] = [];
      try {
        await this.plugins.cleanup();
      } catch (error) {
        cleanupErrors.push(
          ...(error instanceof Error &&
          error.name === "PluginCleanupError" &&
          "errors" in error
            ? (error as Error & { errors: unknown[] }).errors
            : [error]),
        );
      }
      throw new PluginStartupError(cause, cleanupErrors);
    }
  }

  private get getClientRoot() {
    let resolvedAssetDiskRoot: string;

    if (isAbsolute(this.options.clientPath)) {
      resolvedAssetDiskRoot = this.options.clientPath;
    } else {
      const absoluteDirAnchor = isAbsolute(this.options.dirPath)
        ? this.options.dirPath
        : join(process.cwd(), this.options.dirPath);

      const projectRootDirectory = dirname(absoluteDirAnchor);

      resolvedAssetDiskRoot = join(
        projectRootDirectory,
        this.options.clientPath,
      );
    }

    return resolvedAssetDiskRoot;
  }

  // --- Pipelines ---------------------------------------------------------------

  private async pipeline(
    ctx: ctx,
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
        const result = this.processRouter(ctx, onWssUpgrade);
        const response = result instanceof Response ? result : asResponse(await result);
        return ctx.synthesizedHead ? this.withoutHeadBody(response) : response;
      }

      // If the global chain finishes successfully, hand the request off to
      // the Router. The guard array is read live: registration mutates it in
      // place, so guards added before a request still run in the same order.
      const nextGlobal = createGuardStage(ctx, this.globalGuards, () =>
        this.processRouter(ctx, onWssUpgrade),
      );

      const response = asResponse(await nextGlobal());
      return ctx.synthesizedHead ? this.withoutHeadBody(response) : response;
    } catch (error: any) {
      const signal = ctx.req.request.signal;
      if (signal.aborted && (error === signal.reason || error?.name === "AbortError")) {
        return cancelledResponse();
      }
      const response = this.errorHandler(ctx.res, error);
      return ctx.synthesizedHead ? this.withoutHeadBody(response) : response;
    }
  }

  private withoutHeadBody(response: Response): Response {
    if (response.body) {
      try { void response.body.cancel().catch(() => {}); } catch {}
    }
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }

  private processRouter(
    ctx: ctx,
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

    let handler: ((context: ctx) => Response | Promise<Response>) | undefined =
      selected.handler as ((context: ctx) => Response | Promise<Response>) | undefined;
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
          handler = fallbackEntry.handler as (context: ctx) => Response | Promise<Response>;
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

  private async processWSS(
    ctx: ctx,
    _path: string,
    onUpgrade?: (
      success: boolean | undefined,
      data?: Record<string, unknown>,
    ) => void,
  ) {
    const { instance, guards = [], params = {} } = this.matchWSS(_path) || {};

    //
    if (!instance) return ctx.res.error(404, "WebSocket Route Not Found.");

    ctx.params = params;

    let localIndex = 0;
    const runLocalPipeline = async (): Promise<Response> => {
      if (localIndex >= guards.length) {
        const _CLASS = new instance();
        _CLASS.contextData = ctx.data ?? {};

        // Enforce declared topic capacity before accepting the handshake.
        // Without this, subscribe() throws inside `open` and leaves a
        // connected but unsubscribed socket.
        const declaredTopics = _CLASS.capacityTopics(ctx);
        const fullTopic = WSSMAN.findFullTopic(declaredTopics);
        const topicStateCapacity =
          WSSMAN.findTopicStateCapacity(declaredTopics);
        if (fullTopic) {
          return ctx.res.error(
            503,
            `WebSocket topic capacity reached: ${fullTopic}`,
          );
        }
        if (topicStateCapacity) {
          return ctx.res.error(
            503,
            `WebSocket topic state capacity reached: ${topicStateCapacity}`,
          );
        }

        if (ctx.req.server && !this.lifecycle.acceptsWork()) {
          return ctx.res.error(503, "Service Unavailable");
        }

        const data: Record<string, unknown> = {
          instance: _CLASS,
          contextData: ctx.data,
        };
        onUpgrade?.(undefined, data);
        const upgradeSuccess = ctx.req.server?.upgrade(ctx.req.request, {
          data,
        });
        onUpgrade?.(Boolean(upgradeSuccess), data);

        if (upgradeSuccess) return ctx.res.null(200);

        return ctx.res.error(500, "WebSocket Upgrade Failed");
      }
      const nextLocalWrapper = guards[localIndex++]!;

      return await nextLocalWrapper(ctx, runLocalPipeline);
    };

    // ---  ---------------------------------------------------------------

    return await runLocalPipeline();
  }

  // --- Tester ---------------------------------------------------------------

  private boundFileDetector(
    server: StaticFileServer,
  ): StaticFileServer["isFile"] {
    const method = server.isFile;
    const cached = this.fileDetector;
    if (cached?.server === server && cached.method === method)
      return cached.bound;

    const bound = method.bind(server);
    this.fileDetector = { server, method, bound };
    return bound;
  }

  async test(req: Request, encoding?: ContentEncodingType, testOptions?: RossaTestOptions) {
    // this.compileRoutesList();

    const fileServer = this.fileServer;
    const NC = new ctx(
      new Res(
        { encoding: encoding ?? this.options.Encoding },
        new Req(req, undefined, this.boundFileDetector(fileServer), testOptions?.peerIP ?? null, this.trustProxy),
        fileServer,
      ),
    );

    NC.clientDirectory = this.clientRoot;
    return await this.pipeline(NC);
  }
  // --- Main ---------------------------------------------------------------

  /**
   * Starts a Bun server for the app.
   *
   * Server options are passed directly (`port`, `hostname`, `tls`, ...). The
   * returned `Bun.Server` is already bound. When `fn` is supplied it runs after
   * binding and receives the bound port and server, so `port: 0` resolves to
   * the OS-assigned port. Without `fn`, the startup log prints the bound URL
   * (`server.url`), including `https` when `tls` is configured.
   *
   * @param server - Bun serve options plus the optional `fn` ready callback.
   * @param wss - Optional WebSocket handler options and message rate limit.
   * @returns The bound `Bun.Server` instance.
   */
  serve(server: serverOptions["server"] = {}, wss: serverOptions["wss"] = {}) {
    if (this.plugins.size > 0) {
      throw new Error(
        "This Rossa app has plugins; use await app.start(...) instead of app.serve(...)",
      );
    }
    return this.serveInternal(server, wss);
  }

  private serveInternal(
    server: serverOptions["server"] = {},
    wss: serverOptions["wss"] = {},
  ) {
    if (
      this.lifecycle.state === "ready" ||
      this.lifecycle.state === "draining"
    ) {
      throw new Error("A Rossa managed server is already running");
    }
    const { fn, port, maxConcurrentRequests, ..._server } = server;
    const {
      messageRateLimit,
      maxConnections,
      maxTopics,
      maxPendingHistorySaves,
      sharedState,
      ...websocketOptions
    } = wss;
    if (
      maxConcurrentRequests !== undefined &&
      (!Number.isSafeInteger(maxConcurrentRequests) ||
        maxConcurrentRequests <= 0)
    ) {
      throw new RangeError(
        "maxConcurrentRequests must be a positive safe integer",
      );
    }
    if (
      maxConnections !== undefined &&
      (!Number.isSafeInteger(maxConnections) || maxConnections <= 0)
    ) {
      throw new RangeError("maxConnections must be a positive safe integer");
    }
    const resourceLimits: WssResourceLimits = {
      ...(maxTopics === undefined ? {} : { maxTopics }),
      ...(maxPendingHistorySaves === undefined
        ? {}
        : { maxPendingHistorySaves }),
    };
    for (const [name, limit] of Object.entries(resourceLimits)) {
      if (limit !== undefined && (!Number.isSafeInteger(limit) || limit <= 0)) {
        throw new RangeError(`${name} must be a positive safe integer`);
      }
    }
    const ffn = fn;

    const _port = port ?? 3000;

    let SV: Bun.Server<any> | undefined;
    let activeRequests = 0;
    let activeConnections = 0;
    try {
      WSSMAN.configureSharedState(sharedState);
      const socketHandler = createSocketConfig(messageRateLimit);
      const trackedSockets = new WeakMap<object, () => void>();
      SV = Bun.serve({
        ...(_server as any),
        port: _port,
        // Extract the server instance natively to allow global IP tracking
        fetch: async (request: Request, server: Bun.Server<any>) => {
          const observability = this.observabilityRuntime;
          const started = observability ? performance.now() : 0;
          const correlationId = observability
            ? resolveCorrelationId(request, observability)
            : undefined;
          if (!this.lifecycle.acceptsWork()) {
            return recordHttpResponse(
              observability,
              correlationId,
              started,
              new Response("Service Unavailable", { status: 503 }),
              "<admission>",
              "admission_rejected",
            );
          }

          if (
            maxConcurrentRequests !== undefined &&
            activeRequests >= maxConcurrentRequests
          ) {
            return recordHttpResponse(
              observability,
              correlationId,
              started,
              new Response("Service Unavailable", { status: 503 }),
              "<admission>",
              "admission_rejected",
            );
          }

          const fileServer = this.fileServer;
          const _ctx = new ctx(
            new Res(
              { encoding: this.options.Encoding },
              new Req(request, server, this.boundFileDetector(fileServer), undefined, this.trustProxy),
              fileServer,
              server,
            ),
          );

          _ctx.clientDirectory = this.clientRoot;
          if (observability && correlationId !== undefined) {
            _ctx.correlationId = correlationId;
            _ctx.traceContext = trustedTraceContext(request, observability);
          }

          if (maxConcurrentRequests !== undefined) activeRequests += 1;
          let requestAdmissionReleased = false;
          const releaseRequestAdmission = () => {
            if (requestAdmissionReleased) return;
            requestAdmissionReleased = true;
            if (maxConcurrentRequests !== undefined) activeRequests -= 1;
          };

          const isWebSocketRequest = _ctx.req.isWSS;
          if (
            isWebSocketRequest &&
            maxConnections !== undefined &&
            activeConnections >= maxConnections
          ) {
            releaseRequestAdmission();
            return recordHttpResponse(
              observability,
              correlationId,
              started,
              new Response("Service Unavailable", { status: 503 }),
              "<admission>",
              "admission_rejected",
            );
          }
          let socketLease: ReturnType<typeof this.lifecycle.trackWork> | undefined;
          let connectionPromoted = false;
          let connectionAdmissionReleased = false;
          const releaseConnectionAdmission = () => {
            if (connectionAdmissionReleased) return;
            connectionAdmissionReleased = true;
            if (isWebSocketRequest && maxConnections !== undefined)
              activeConnections -= 1;
          };
          if (isWebSocketRequest && maxConnections !== undefined)
            activeConnections += 1;

          const lease = this.lifecycle.trackWork();
          const releaseRequest = () => {
            lease.release();
            releaseRequestAdmission();
          };
          try {
            const response = await this.pipeline(
              _ctx,
              isWebSocketRequest
                ? (success, data) => {
                    if (success === undefined) {
                      socketLease = this.lifecycle.trackWork();
                      if (data) data.__rossaLifecycleLease = socketLease;
                      if (maxConnections !== undefined && data) {
                        data.__rossaAdmissionRelease =
                          releaseConnectionAdmission;
                      }
                    } else if (success) {
                      connectionPromoted = true;
                    } else {
                      socketLease?.release();
                      releaseConnectionAdmission();
                    }
                  }
                : undefined,
            );
            if (isWebSocketRequest && !connectionPromoted)
              releaseConnectionAdmission();
            if (!response.body || isBufferedResponse(response)) {
              releaseRequest();
              const routeId =
                _ctx.observabilityRouteId ??
                (response.status === 404 ? "<unmatched>" : "<short_circuit>");
              return recordHttpResponse(
                observability,
                correlationId,
                started,
                response,
                routeId,
                response.status >= 500 ? "error" : undefined,
              );
            }

            const reader = response.body.getReader();
            let controller:
              ReadableStreamDefaultController<Uint8Array> | undefined;
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              unregisterForceClose();
              releaseRequest();
            };
            const unregisterForceClose = lease.onForceClose(async () => {
              try {
                await reader.cancel("Service shutdown deadline exceeded");
              } finally {
                try {
                  controller?.error(
                    new Error("Service shutdown deadline exceeded"),
                  );
                } catch {}
                finish();
              }
            });
            const body = new ReadableStream<Uint8Array>({
              start(value) {
                controller = value;
              },
              async pull(value) {
                try {
                  const item = await reader.read();
                  if (item.done) {
                    value.close();
                    finish();
                  } else {
                    value.enqueue(item.value);
                  }
                } catch (error) {
                  value.error(error);
                  finish();
                }
              },
              async cancel(reason) {
                try {
                  await reader.cancel(reason);
                } finally {
                  finish();
                }
              },
            });
            const selected = new Response(body, {
              status: response.status,
              statusText: response.statusText,
              headers: response.headers,
            });
            const routeId =
              _ctx.observabilityRouteId ??
              (response.status === 404 ? "<unmatched>" : "<short_circuit>");
            return recordHttpResponse(
              observability,
              correlationId,
              started,
              selected,
              routeId,
              response.status >= 500 ? "error" : undefined,
            );
          } catch {
            if (isWebSocketRequest && !connectionPromoted) {
              socketLease?.release();
              releaseConnectionAdmission();
            }
            releaseRequest();
            // The pipeline already sent the original failure through
            // errorHandler(). If that hook also throws, keep this final fallback
            // bodyless so the hook's exception message cannot leak to clients.
            return recordHttpResponse(
              observability,
              correlationId,
              started,
              _ctx.res.null(500),
              "<error>",
              "error",
            );
          }
        },
        websocket: {
          ...websocketOptions,
          ...socketHandler,
          open: async (socket: any) => {
            const releaseLifecycle = this.lifecycle.trackSocket(socket, socket.data?.__rossaLifecycleLease);
            const releaseAdmission = socket.data?.__rossaAdmissionRelease as
              (() => void) | undefined;
            const release = () => {
              releaseLifecycle();
              releaseAdmission?.();
            };
            trackedSockets.set(socket, release);
            try {
              await socketHandler.open(socket);
            } catch (error) {
              trackedSockets.delete(socket);
              release();
              throw error;
            }
          },
          close: async (socket: any, code: number, reason: string) => {
            try {
              await socketHandler.close(socket, code, reason);
            } finally {
              trackedSockets.get(socket)?.();
              trackedSockets.delete(socket);
            }
          },
        },
      });
      WSSMAN.configureResourceLimits(resourceLimits);

      this.lifecycle.start(SV);
      const boundPort = SV.port ?? _port;

      if (ffn) {
        // Report the bound endpoint, not the configured one: with `port: 0`
        // Bun assigns the real port only after `Bun.serve` returns.
        ffn(boundPort, SV);
      } else {
        const protocol = _server.tls ? "https" : "http";
        log.i = SV.url?.href ?? `${protocol}://localhost:${boundPort}`;
      }

      return SV;
    } catch (error) {
      this.lifecycle.failStartup(SV);
      throw error;
    }
  }

  // --- Misc ---------------------------------------------------------------

  protected errorHandler(res: Res, error: any) {
    if (this.options.logError) {
      console.error("[rossa] Request failed.");
    }
    return res.null(500);
  }
}
