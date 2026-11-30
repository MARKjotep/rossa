import { log, Refl } from "@ohmyqt/u";
import { route, ROUTE_KEY } from "./@";

import {
  Methods,
  METHODS,
  type handlerGuard,
  type methodGuards,
  type methodsKeys,
} from "./methods.router";
import { mergeGuards } from "@/guard/@/merge.guard";
import type { GuardReturnType } from "@/guard/@/base.guard";
import { GUARD_KEY } from "@/guard/@/@.guard";
import { Websocket } from "@/wss/websocket.wss";
import type { ctx } from "@/http/ctx";
import {
  createMcpControllerFactory,
  createMcpRoute,
  getMcpMeta,
  type McpController,
} from "@/mcp";

//-- Types
type Class = new (...args: any[]) => any;
type RouteHandler = (ctx: ctx) => Promise<Response> | Response;

// --- Controller Interfaces ---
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

export interface HttpRouteConfig {
  path: string;
  regex: RegExp;
  controller: Class;
  methods: methodGuards;
  methodKeys: string[];
  paramNames: string[];
}

export interface HttpRouteMatch extends Partial<handlerGuard> {
  controller?: Class;
  methodKeys?: string[];
  params: Record<string, string>;
}

//-- Router Manager

export class RouterManager {
  protected globalBasePath: string;
  public httpRoutes: HttpRouteConfig[] = [];
  public wssRoutes: WssRouteConfig[] = [];
  protected globalGuards: any[] = [];
  private registeredSignatures = new Set<string>();
  private programmaticRoutes = new Set<string>();

  // ---  ---------------------------------------------------------------

  constructor(globalBasePath: string = "") {
    this.globalBasePath = globalBasePath.startsWith("/")
      ? globalBasePath
      : `/${globalBasePath}`;

    if (this.globalBasePath === "/") {
      this.globalBasePath = "";
    }
  }
  // ---  ---------------------------------------------------------------
  // Register global guards
  use(...guards: GuardReturnType[]) {
    for (const midd of guards) {
      this.globalGuards.unshift(midd);
    }
  }

  // ---  ---------------------------------------------------------------

  private fullRoutePath(path: string): string {
    return (
      `${this.globalBasePath}${path}`
        .replace(/\/+/g, "/")
        .replace(/\/$/, "") || "/"
    );
  }

  private compiler(_path: string): { regex: RegExp; paramNames: string[] } {
    const paramNames: string[] = [];
    // Escape literal text and only translate `:name` segments into capture groups.
    const regexString = _path.replace(
      /[.*+?^${}()|[\]\\]|:([a-zA-Z0-9_]+)/g,
      (match, paramName?: string) => {
        if (paramName) {
          paramNames.push(paramName);
          return "([^/]+)";
        }
        return `\\${match}`;
      },
    );
    return { regex: new RegExp(`^${regexString}\\/?$`), paramNames };
  }

  private checkSignature(
    _path: string,
    className: string,
    type: string = "http",
  ) {
    const signature = `${type}:${_path}`;

    if (this.registeredSignatures.has(signature)) {
      throw new Error(
        `[Router Error] Duplicate ${type} route collision detected: ${_path} ` +
          `in controller ${className}`,
      );
    }
    this.registeredSignatures.add(signature);
  }
  registerWSS(...ControllerClass: (typeof Websocket<{}>)[]) {
    for (const _cs of ControllerClass) {
      const classMeta = Refl.get.class(ROUTE_KEY, _cs);
      const classGuards = Refl.get.class(GUARD_KEY, _cs);

      if (!classMeta.length) continue;

      for (const _rmeta of classMeta) {
        const controllerPath = _rmeta.basePath ?? "/";

        const fullBasePath = this.fullRoutePath(controllerPath);

        this.checkSignature(fullBasePath, _cs.name, "wss");

        const { regex, paramNames } = this.compiler(fullBasePath);

        this.wssRoutes.push({
          path: fullBasePath,
          regex,
          paramNames,
          instance: _cs,
          guards: classGuards,
        });
      }
    }
  }

  register(...ControllerClass: (typeof Methods)[]) {
    // ---  ---------------------------------------------------------------
    for (const _cs of ControllerClass) {
      // check if the _cs is type of Websocket handler

      const classMeta = Refl.get.class(ROUTE_KEY, _cs);

      if (!classMeta.length) continue;

      // --- k ---------------------------------------------------------------
      // class level Guards

      const routes: Record<
        string,
        Omit<HttpRouteConfig, "path" | "methods" | "methodKeys">
      > = {};

      for (const _rmeta of classMeta) {
        const controllerPath = _rmeta.basePath ?? "/";

        const fullBasePath = this.fullRoutePath(controllerPath);

        this.checkSignature(fullBasePath, _cs.name);

        const { regex, paramNames } = this.compiler(fullBasePath);

        routes[fullBasePath] = {
          regex,
          paramNames,
          controller: _cs,
        };
      }

      const classInstance = new _cs() as Methods;

      // once cleard and no invalid signature, proceed in merging the guards
      const classGuards = Refl.get.class(GUARD_KEY, _cs);

      const methodKeys: Set<string> = new Set();
      const CMGuards: methodGuards = {};

      for (const methodName of METHODS) {
        const tfn = classInstance[methodName.toLowerCase()];

        if (typeof tfn !== "function") continue;

        CMGuards[methodName] = {
          guards: mergeGuards(classGuards, tfn),
          handler: tfn.bind(classInstance),
        };

        if (methodName !== "EVENT") methodKeys.add(methodName);
      }

      // ---  ---------------------------------------------------------------

      for (const [ky, cnt] of Object.entries(routes)) {
        this.httpRoutes.push({
          path: ky,
          ...cnt,
          methods: CMGuards,
          methodKeys: [...methodKeys],
        });
      }
    }
  }

  /**
   * Registers decorated MCP controller classes using their `@mcp` metadata.
   * Each class mounts its own path, Origin policy, and class-level `@use`
   * guards. Pass multiple controllers to register them together.
   *
   * @param ControllerClasses - Decorated controller constructors to register.
   */
  registerMCP(...ControllerClasses: (new () => McpController)[]): void {
    for (const ControllerClass of ControllerClasses) {
      const meta = getMcpMeta(ControllerClass);
      if (!meta) {
        throw new Error(
          `[MCP Error] ${ControllerClass.name || "Controller"} is missing the @mcp decorator. ` +
            `Decorate it with @mcp("/path").`,
        );
      }

      const classGuards = Refl.get.class(
        GUARD_KEY,
        ControllerClass,
      ) as GuardReturnType[];
      const handler = createMcpRoute(
        createMcpControllerFactory(ControllerClass),
        meta.options ?? {},
      );

      this.registerHandlerRoute(
        meta.path,
        {
          POST: handler,
          GET: handler,
          DELETE: handler,
          EVENT: handler,
        },
        { replace: true, guards: classGuards },
      );
    }
  }

  /**
   * Registers a programmatic HTTP route without a decorated controller class.
   * Used by framework features such as MCP endpoints; a matching programmatic
   * route can be replaced, while a decorated HTTP route at the same path is a
   * collision.
   * Guards apply to every supplied handler in registration order.
   */
  protected registerHandlerRoute(
    path: string,
    handlers: Partial<Record<methodsKeys, RouteHandler>>,
    options: { replace?: boolean; guards?: readonly GuardReturnType[] } = {},
  ): void {
    const fullPath = this.fullRoutePath(path);
    const existingIndex = this.httpRoutes.findIndex(
      (route) => route.path === fullPath,
    );

    if (existingIndex !== -1) {
      if (!options.replace || !this.programmaticRoutes.has(fullPath)) {
        throw new Error(
          `[Router Error] Route collision detected: ${fullPath} is already registered as an HTTP route.`,
        );
      }

      this.httpRoutes.splice(existingIndex, 1);
      this.registeredSignatures.delete(`http:${fullPath}`);
      this.programmaticRoutes.delete(fullPath);
    }

    this.checkSignature(fullPath, "programmatic route");

    const { regex, paramNames } = this.compiler(fullPath);
    const methods: methodGuards = {};

    for (const [method, handler] of Object.entries(handlers)) {
      if (!handler) continue;
      methods[method as methodsKeys] = {
        guards: [...(options.guards ?? [])],
        handler,
      };
    }

    this.httpRoutes.push({
      path: fullPath,
      regex,
      paramNames,
      controller: ProgrammaticController,
      methods,
      methodKeys: Object.keys(methods),
    });
    this.programmaticRoutes.add(fullPath);
  }

  protected matchWSS(
    url: string,
  ): Partial<WssRouteConfig & { params: HttpRouteMatch["params"] }> {
    const cleanUrl = url.split("?")[0] ?? url;

    for (const route of this.wssRoutes) {
      const match = cleanUrl.match(route.regex);
      if (!match) continue;

      const params: Record<string, string> = {};
      route.paramNames.forEach((name, index) => {
        params[name] = match[index + 1] ?? "";
      });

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
  protected match(method: methodsKeys, url: string): HttpRouteMatch {
    const cleanUrl = url.split("?")[0] ?? url;

    for (const route of this.httpRoutes) {
      const match = cleanUrl.match(route.regex);

      if (!match) continue;

      const rm = route.methods[method];

      if (!rm) continue;

      const params: Record<string, string> = {};

      route.paramNames.forEach((name, index) => {
        params[name] = match[index + 1] ?? "";
      });

      try {
        return {
          ...rm,
          methodKeys: route.methodKeys,
          controller: route.controller,
          params,
        };
      } catch (error) {
        console.error(
          `Route Execution Error [${route.controller.name}]:`,
          error,
        );
        return { params };
      }
    }

    return {
      params: {},
    };
  }

  // ---  ---------------------------------------------------------------

  public printRoutes(): void {
    console.log("--- Registered HTTP Routes ---");
    console.table(
      this.httpRoutes.map((r) => ({
        Methods: r.methodKeys.join(", "),
        Path: r.path,
        Type: "HTTP",
        // Handler: `${r.controller.name}.${r..name.replace("bound ", "")}()`,
      })),
    );

    console.log("\n--- Registered WSS Routes ---");
    console.table(
      this.wssRoutes.map((r) => ({
        Path: r.path,
        Controller: r.instance.constructor.name,
      })),
    );
  }

  /** Returns registered HTTP paths, including the base path, with parameter colons removed. */
  getPaths(): string[] {
    return this.httpRoutes.map(({ path }) =>
      path.replace(/:([a-zA-Z0-9_]+)/g, "$1"),
    );
  }
}

//-- _uRoute class

class _uRoute {}

const _R: Omit<typeof _uRoute, "prototype"> = _uRoute;

/** Placeholder controller metadata for routes registered by the framework. */
class ProgrammaticController {}
// ---  ---------------------------------------------------------------
