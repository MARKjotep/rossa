import { ctx } from "@/http/ctx";
import { Req } from "@/http/req";
import { Res } from "@/http/res";
import type { ContentEncodingType } from "@/http/res/res.compressor";
import { Methods, route, RouterManager } from "@/router";
import type { methodsKeys } from "@/router/methods.router";
import { log } from "@xyrah/u";
import type { WebSocketHandler } from "bun";
import { StaticFileServer } from "./static-server";
import { dirname, isAbsolute, join } from "path";
import { logger, loggerFN } from "@/guard/logger.guard";
import { isBufferedResponse, ManagedLifecycle } from "./lifecycle";
import { prepareOperationInput, withOperationInput } from "@/contracts/operation.contract";
import {
  createSocketConfig,
  WSSMAN,
  type WssMessageRateLimit,
  type WssResourceLimits,
  type wssMessage,
} from "@/wss/config.wss";
import { createObservabilityRuntime, type ObservabilityOptions, type ObservabilityRuntime } from "@/observability";
import { PluginManager, PluginStartupError, type RossaPlugin } from "@/plugins/plugin.main";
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

export interface RossaOptions {
  basePath?: string;
  clientPath?: string;
  dirPath?: string;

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

export class Rossa extends RouterManager {
  /** Explicit readiness and bounded shutdown controls for the current server. */
  readonly lifecycle = new ManagedLifecycle();
  protected options: Omit<Required<RossaOptions>, "fileExtensions" | "observability">;
  declare fileServer: StaticFileServer;
  private clientRoot: string;
  private readonly observabilityRuntime: ObservabilityRuntime | undefined;
  private readonly plugins = new PluginManager();
  private pluginStartAttempted = false;
  constructor(options: RossaOptions = {}) {
    super(options.basePath || "");

    this.options = {
      basePath: options.basePath || "",
      clientPath: options.clientPath || "./public",
      dirPath: options.dirPath || "./src", // The location where the server is anchored
      logError: Boolean(options.logError),
      Encoding: options.Encoding || "br",
    };

    // Static file server here.

    this.clientRoot = this.getClientRoot;
    this.observabilityRuntime = createObservabilityRuntime(options.observability);

    this.fileServer = new StaticFileServer(
      this.clientRoot,
      options.fileExtensions || [],
    );
  }

  protected override getMcpObservabilityRuntime(): ObservabilityRuntime | undefined {
    return this.observabilityRuntime;
  }

  /** Register an app-scoped plugin before serving or starting the app. */
  registerPlugin(plugin: RossaPlugin): this {
    if (this.pluginStartAttempted || this.lifecycle.state !== "starting") {
      throw new Error("Rossa plugins must be registered before the app starts");
    }
    this.plugins.register(plugin);
    return this;
  }

  /** Initialize registered plugins, then bind and return the Bun server. */
  async start(server: serverOptions["server"] = {}, wss: serverOptions["wss"] = {}): Promise<Bun.Server<any>> {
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
        throw new Error("Rossa lifecycle was shut down during plugin startup; refusing to bind");
      }
      this.lifecycle.setShutdownCleanup(() => this.plugins.cleanup());
      return this.serveInternal(server, wss);
    } catch (cause) {
      await this.lifecycle.waitForStartupStop();
      const cleanupErrors: unknown[] = [];
      try {
        await this.plugins.cleanup();
      } catch (error) {
        cleanupErrors.push(...(error instanceof Error && error.name === "PluginCleanupError" && "errors" in error
          ? (error as Error & { errors: unknown[] }).errors
          : [error]));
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
    onWssUpgrade?: (success: boolean | undefined, data?: Record<string, unknown>) => void,
  ) {
    let globalIndex = 0;
    const runGlobalPipeline = async (): Promise<Response> => {
      // If the global chain finishes successfully, hand the request off to the Router!
      if (globalIndex >= this.globalGuards.length) {
        return await this.processRouter(ctx, onWssUpgrade);
      }
      const nextMiddleware = this.globalGuards[globalIndex++]!;
      return await nextMiddleware(ctx, runGlobalPipeline);
    };

    try {
      return asResponse(await runGlobalPipeline());
    } catch (error: any) {
      return this.errorHandler(ctx.res, error);
    }
  }

  private async processRouter(
    ctx: ctx,
    onWssUpgrade?: (success: boolean | undefined, data?: Record<string, unknown>) => void,
  ) {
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

    const {
      guards = [],
      handler,
      params,
      methodKeys = [],
      controller,
      operation,
    } = this.match(_method, currentPathname);

    if (!handler) return ctx.res.null(404);

    const capturedParams = Object.freeze({ ...params });
    ctx.params = params;
    ctx.method = _method;
    ctx.methods = methodKeys;

    let localIndex = 0;
    const operationBinding = operation ? this.getOperationBinding(operation.operationId) : undefined;
    let preparation: ReturnType<typeof prepareOperationInput> | undefined;

    const runLocalPipeline = async (): Promise<Response> => {
      if (localIndex >= guards.length) {
        if (!operationBinding) return await handler(ctx);
        preparation ??= prepareOperationInput(ctx, operationBinding.runtime, capturedParams, operationBinding.paramNames);
        const input = await preparation;
        if (input instanceof Response) return input;
        return await withOperationInput(ctx, operationBinding.spec, input, () => handler(ctx));
      }
      const nextLocalWrapper = guards[localIndex++]!;

      return await nextLocalWrapper(ctx, runLocalPipeline);
    };

    // ---  ---------------------------------------------------------------

    return await runLocalPipeline();
  }

  private async processWSS(
    ctx: ctx,
    _path: string,
    onUpgrade?: (success: boolean | undefined, data?: Record<string, unknown>) => void,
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
        const topicStateCapacity = WSSMAN.findTopicStateCapacity(declaredTopics);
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

        const data: Record<string, unknown> = {
          instance: _CLASS,
          contextData: ctx.data,
        };
        onUpgrade?.(undefined, data);
        const upgradeSuccess = ctx.req.server?.upgrade(ctx.req.request, { data });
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

  async test(req: Request, encoding?: ContentEncodingType) {
    // this.compileRoutesList();

    const NC = new ctx(
      new Res(
        { encoding: encoding ?? this.options.Encoding },
        new Req(req, undefined, this.fileServer.isFile.bind(this.fileServer)),
        this.fileServer,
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
      throw new Error("This Rossa app has plugins; use await app.start(...) instead of app.serve(...)");
    }
    return this.serveInternal(server, wss);
  }

  private serveInternal(server: serverOptions["server"] = {}, wss: serverOptions["wss"] = {}) {
    if (this.lifecycle.state === "ready" || this.lifecycle.state === "draining") {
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
      (!Number.isSafeInteger(maxConcurrentRequests) || maxConcurrentRequests <= 0)
    ) {
      throw new RangeError("maxConcurrentRequests must be a positive safe integer");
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
        const _ctx = new ctx(
          new Res(
            { encoding: this.options.Encoding },
            new Req(
              request,
              server,
              this.fileServer.isFile.bind(this.fileServer),
            ),
            this.fileServer,
            server,
          ),
        );

        _ctx.clientDirectory = this.clientRoot;

        if (!this.lifecycle.acceptsWork()) {
          return new Response("Service Unavailable", { status: 503 });
        }

        if (
          maxConcurrentRequests !== undefined &&
          activeRequests >= maxConcurrentRequests
        ) {
          return new Response("Service Unavailable", { status: 503 });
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
          return new Response("Service Unavailable", { status: 503 });
        }
        let connectionPromoted = false;
        let connectionAdmissionReleased = false;
        const releaseConnectionAdmission = () => {
          if (connectionAdmissionReleased) return;
          connectionAdmissionReleased = true;
          if (isWebSocketRequest && maxConnections !== undefined) activeConnections -= 1;
        };
        if (isWebSocketRequest && maxConnections !== undefined) activeConnections += 1;

        const lease = this.lifecycle.trackWork();
        const releaseRequest = () => {
          lease.release();
          releaseRequestAdmission();
        };
        try {
          const response = await this.pipeline(_ctx, isWebSocketRequest
            ? (success, data) => {
                if (success === undefined) {
                  if (maxConnections !== undefined && data) {
                    data.__rossaAdmissionRelease = releaseConnectionAdmission;
                  }
                } else if (success) {
                  connectionPromoted = true;
                } else {
                  releaseConnectionAdmission();
                }
              }
            : undefined);
          if (isWebSocketRequest && !connectionPromoted) releaseConnectionAdmission();
          if (!response.body || isBufferedResponse(response)) {
            releaseRequest();
            return response;
          }

          const reader = response.body.getReader();
          let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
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
                controller?.error(new Error("Service shutdown deadline exceeded"));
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
          return new Response(body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          });
        } catch {
          if (isWebSocketRequest && !connectionPromoted) {
            releaseConnectionAdmission();
          }
          releaseRequest();
          // The pipeline already sent the original failure through
          // errorHandler(). If that hook also throws, keep this final fallback
          // bodyless so the hook's exception message cannot leak to clients.
          return _ctx.res.null(500);
        }
      },
      websocket: {
        ...websocketOptions,
        ...socketHandler,
        open: async (socket: any) => {
          const releaseLifecycle = this.lifecycle.trackSocket(socket);
          const releaseAdmission = socket.data?.__rossaAdmissionRelease as
            | (() => void)
            | undefined;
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
