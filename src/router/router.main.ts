import { safeDiagnosticId, type DiagnosticsRoute } from "@/observability/diagnostics";
import { Refl } from "@xyrah/u";
import { ROUTE_KEY } from "./@";
import { GUARD_KEY } from "@/guard/@/@.guard";
import type { GuardReturnType } from "@/guard/@/base.guard";
import type { ctx } from "@/http/ctx";
import { Websocket } from "@/wss/websocket.wss";
import type { ObservabilityRuntime } from "@/observability";
import { createMcpControllerFactory, createMcpRoute, getMcpMeta, type McpController } from "@/mcp";
import { PortableRouterManager, type HttpRouteMatch } from "./router.portable";
export * from "./router.portable";
type RouteHandler = (ctx: ctx) => Promise<Response> | Response;
export interface WssBaseController {
  open?(ws: any): void;
  message(ws: any, message: string | Uint8Array): void;
  close?(ws: any, code: number, reason: string): void;
}
export interface WssRouteConfig {
  path: string;
  regex: RegExp;
  paramNames: string[];
  instance: typeof Websocket<{}>;
  guards: GuardReturnType[];
}

function buildParams(names: string[], match: RegExpMatchArray): Record<string, string> {
  const params: Record<string, string> = {};
  names.forEach((name, index) => Object.defineProperty(params, name, { value: match[index + 1] ?? "", enumerable: true, configurable: true, writable: true }));
  return params;
}
export class RouterManager extends PortableRouterManager {
  public wssRoutes: WssRouteConfig[] = [];
  protected getMcpObservabilityRuntime(): ObservabilityRuntime | undefined { return undefined; }
  registerWSS(...ControllerClass: (typeof Websocket<{}>)[]) {
    const pending = new Set<string>();
    const planned: WssRouteConfig[] = [];
    for (const _cs of ControllerClass) {
      const classMeta = Refl.get.class(ROUTE_KEY, _cs);
      const classGuards = Refl.get.class(GUARD_KEY, _cs);

      if (!classMeta.length) continue;

      for (const _rmeta of classMeta) {
        const methods = ["open", "message", "close"].filter((method) =>
          typeof (_cs.prototype as any)[method] === "function",
        ).join(", ") || "none";
        const controllerPath = _rmeta.basePath === undefined ? "/" : _rmeta.basePath;
        const fullBasePath = this.fullRoutePath(controllerPath, "WSS", _cs.name || "Anonymous", methods);
        this.assertSignatureAvailable(fullBasePath, _cs.name || "Anonymous", methods, "wss", pending);

        const { regex, paramNames } = this.compiler(fullBasePath);

        planned.push({
          path: fullBasePath,
          regex,
          paramNames,
          instance: _cs,
          guards: classGuards,
        });
      }
    }
    for (const signature of pending) this.registeredSignatures.add(signature);
    this.wssRoutes.push(...planned);
  }

  /**
   * Registers decorated MCP controller classes using their `@mcp` metadata.
   * Each class mounts its own path, Origin policy, and class-level `@use`
   * guards. Pass multiple controllers to register them together.
   *
   * @param ControllerClasses - Decorated controller constructors to register.
   */
  registerMCP(...ControllerClasses: (new () => McpController)[]): void {
    const mcpPlans: Array<{
      path: string;
      handler: RouteHandler;
      guards: GuardReturnType[];
    }> = [];
    const virtualProgrammatic = new Set(this.programmaticRoutes);
    const virtualHttpPaths = new Set(this.httpRoutes.map((route) => route.path));
    for (const ControllerClass of ControllerClasses) {
      const meta = getMcpMeta(ControllerClass);
      if (!meta) {
        throw new Error(
          `[MCP Error] ${ControllerClass.name || "Controller"} is missing the @mcp decorator. ` +
            `Decorate it with @mcp("/path").`,
        );
      }

      const methods = "POST, GET, DELETE, EVENT";
      const fullPath = this.fullRoutePath(meta.path, "MCP", ControllerClass.name || "Anonymous", methods);
      if (virtualHttpPaths.has(fullPath) && !virtualProgrammatic.has(fullPath)) {
        throw new Error(
          `[Router Error] MCP route collision detected: ${fullPath} is already registered as an HTTP route ` +
            `(controller ${ControllerClass.name || "Anonymous"}; methods: ${methods}; path: ${fullPath}).`,
        );
      }
      virtualHttpPaths.add(fullPath);
      virtualProgrammatic.add(fullPath);
      const classGuards = Refl.get.class(
        GUARD_KEY,
        ControllerClass,
      ) as GuardReturnType[];
      const handler = createMcpRoute(
        createMcpControllerFactory(ControllerClass),
        meta.options ?? {},
        fullPath,
        this.getMcpObservabilityRuntime(),
      );
      mcpPlans.push({ path: meta.path, handler, guards: classGuards });
    }

    for (const { path, handler, guards } of mcpPlans) {
      this.registerHandlerRoute(
        path,
        {
          POST: handler,
          GET: handler,
          DELETE: handler,
          EVENT: handler,
        },
        { replace: true, guards },
      );
    }
  }

  protected matchWSS(
    url: string,
  ): Partial<WssRouteConfig & { params: HttpRouteMatch["params"] }> {
    const cleanUrl = this.stripQuery(url);

    for (const route of this.wssRoutes) {
      const match = cleanUrl.match(route.regex);
      if (!match) continue;

      const params = buildParams(route.paramNames, match);

      try {
        return {
          ...route,
          params,
        };
      } catch (error) {
        console.error(
          `WSS Route Execution Error [${route.instance.name}]:`,
          error,
        );
        return { params };
      }
    }

    return { params: {} };
  }
  public override getDiagnosticsRoutes(): readonly DiagnosticsRoute[] {
    const routes: DiagnosticsRoute[] = [...super.getDiagnosticsRoutes()];
    for (const route of this.wssRoutes) {
      routes.push(Object.freeze({
        transport: "websocket" as const,
        path: route.path,
        methods: Object.freeze(["open", "message", "close"].filter((method) =>
          typeof (route.instance.prototype as unknown as Record<string, unknown>)[method] === "function",
        )),
        guards: Object.freeze({ websocket: Object.freeze(route.guards
          .map((guard) => safeDiagnosticId(guard?._middlewareId ?? guard?.id))
          .filter((id): id is string => id !== undefined)) }),
      }));
    }
    return Object.freeze(routes);
  }
  public override printRoutes(): void {
    super.printRoutes();
    console.log("\n--- Registered WSS Routes ---");
    console.table(this.wssRoutes.map((r) => ({ Path: r.path, Controller: r.instance.constructor.name })));
  }
}
