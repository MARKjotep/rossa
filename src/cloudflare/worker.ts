import type { HttpDispatch } from "../core/http-dispatch";

export interface WorkerInvocation<Bindings, ExecutionContext> {
  readonly bindings: Bindings;
  readonly executionContext: ExecutionContext;
}

/** Connect an HTTP dispatcher to the module Worker's native Fetch entry point. */
export function createWorkerHandler<Bindings, ExecutionContext>(
  dispatch: HttpDispatch<WorkerInvocation<Bindings, ExecutionContext>>,
) {
  return {
    fetch(request: Request, bindings: Bindings, executionContext: ExecutionContext) {
      return dispatch(request, { bindings, executionContext });
    },
  };
}

import { PortableRouterManager } from "../router/router.portable";
import { PortableReq } from "../http/req/portable";
import { PortableRes } from "../http/res/portable";
import { PortableContext } from "../http/ctx/portable";
import { PluginManager, type RossaPlugin } from "../plugins/portable";
import { pipeline, createGuardStage } from "../core/http-coordinator";
import { roomKey, type RoomIdentity, type RoomNamespace } from "./rooms";
import type { PortableGuard } from "../guard/@/portable.guard";

/** Per-request Worker context, including the invocation's native capabilities. */
export class WorkerContext<Bindings = unknown, ExecutionContext = unknown> extends PortableContext {
  constructor(res: PortableRes, readonly bindings: Bindings, readonly executionContext: ExecutionContext) {
    super(res);
  }
}

export interface WorkerOptions { basePath?: string; methodNotAllowed?: boolean; logError?: boolean; }

export interface WorkerSocketRoute {
  path: string;
  guards?: readonly PortableGuard[];
  authorize(context: WorkerContext): RoomIdentity | Response | Promise<RoomIdentity | Response>;
  binding(bindings: any): RoomNamespace;
}

/** An application instance owned by a single Worker module handler. */
export class WorkerApplication extends PortableRouterManager {
  private readonly plugins = new PluginManager();
  private readonly socketRoutes = new Map<string, WorkerSocketRoute>();
  private readonly pending = new WeakMap<PortableContext, { token: string; route: WorkerSocketRoute; identity: RoomIdentity }>();
  private started = false;
  readonly methodNotAllowed: boolean;
  readonly observabilityRuntime = undefined;
  constructor(private readonly options: WorkerOptions = {}) {
    super(options.basePath ?? "");
    this.methodNotAllowed = options.methodNotAllowed === true;
  }
  usePlugin(...plugins: RossaPlugin[]): this {
    if (this.started) throw new Error("Plugins must be registered before startup");
    this.plugins.register(...plugins);
    return this;
  }
  async initialize(): Promise<void> {
    this.started = true;
    try {
      await this.plugins.initialize(this.plugins.order(), {
        registerController: (...controllers) => { this.register(...controllers); },
        useGuard: (...guards) => { this.use(...guards); },
      });
    } catch (error) {
      try { await this.plugins.cleanup(); } catch { /* startup failure remains authoritative */ }
      throw error;
    }
  }
  registerWebSocket(route: WorkerSocketRoute): this {
    if (this.started) throw new Error("WebSocket routes must be registered before startup");
    if (this.socketRoutes.has(route.path)) throw new Error("Duplicate WebSocket route");
    this.socketRoutes.set(route.path, route);
    return this;
  }
  protected processWSS(context: PortableContext, path: string): Response | Promise<Response> {
    if (context.req.request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    const route = this.socketRoutes.get(path);
    if (!route) return new Response(null, { status: 404 });
    return createGuardStage(context, route.guards ?? [], async () => {
      const identity = await route.authorize(context as WorkerContext);
      if (identity instanceof Response) return identity;
      if (!identity || ![identity.tenant, identity.room, identity.principal, identity.route].every(value => typeof value === "string" && value.length > 0 && value.length <= 512)) return new Response(null, { status: 403 });
      const token = crypto.randomUUID();
      this.pending.set(context, { token, route, identity: { tenant: identity.tenant, room: identity.room, principal: identity.principal, route: identity.route } });
      return new Response(null, { status: 204, headers: { "x-rossa-pending-upgrade": token } });
    })();
  }
  protected errorHandler(res: PortableRes): Response {
    if (this.options.logError) console.error("[rossa] Request failed.");
    return res.null(500);
  }
  async dispatch<Bindings, ExecutionContext>(request: Request, invocation: WorkerInvocation<Bindings, ExecutionContext>): Promise<Response> {
    const context = new WorkerContext(new PortableRes({}, new PortableReq(request)), invocation.bindings, invocation.executionContext);
    try {
      const response = await pipeline.call(this as unknown as import("../core/http-coordinator").HttpCoordinatorHost, context);
      const pending = this.pending.get(context);
      const headers = new Headers(response.headers);
      const token = headers.get("x-rossa-pending-upgrade");
      headers.delete("x-rossa-pending-upgrade");
      if (!pending || response.status !== 204 || token !== pending.token || response.body !== null) {
        if (token !== null) return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
        return response;
      }
      let result: Response;
      try {
        const namespace = pending.route.binding(invocation.bindings);
        const stub = namespace.get(namespace.idFromName(roomKey(pending.identity.tenant, pending.identity.room)));
        result = await stub.fetch(new Request("https://rossa.internal/", { headers: { upgrade: "websocket", "x-rossa-room": encodeURIComponent(JSON.stringify(pending.identity)) } }));
      } catch {
        return new Response(null, { status: 500, headers });
      }
      if (result.status !== 101) {
        const merged = new Headers(result.headers);
        headers.forEach((value, name) => { if (name !== "set-cookie") merged.set(name, value); });
        for (const cookie of headers.getSetCookie()) merged.append("set-cookie", cookie);
        return new Response(result.body, { status: result.status, statusText: result.statusText, headers: merged });
      }
      const socket = (result as Response & { webSocket?: WebSocket }).webSocket;
      if (!socket) return new Response(null, { status: 502, headers });
      result.headers.forEach((value, name) => { if (!headers.has(name)) headers.append(name, value); });
      return new Response(null, { status: 101, headers, webSocket: socket } as ResponseInit);
    }
    catch { return new Response(null, { status: 500 }); }
  }
}

/** Initialize once per handler instance, including on concurrent first requests. */
export function createWorker<Bindings = unknown, ExecutionContext = unknown>(
  configure: (app: WorkerApplication) => void | Promise<void>, options: WorkerOptions = {},
) {
  const app = new WorkerApplication(options);
  let initialization: Promise<void> | undefined;
  return createWorkerHandler<Bindings, ExecutionContext>(async (request, invocation) => {
    initialization ??= Promise.resolve().then(() => configure(app)).then(() => app.initialize());
    try { await initialization; } catch { return new Response("Service Unavailable", { status: 503 }); }
    return app.dispatch(request, invocation);
  });
}
