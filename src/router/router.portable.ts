import { log, Refl } from "@xyrah/u";
import { ROUTE_KEY } from "./@/@.router";
import {
  OPERATION_KEY,
  resolveOperation,
  type HttpOperationDescriptor,
  type OperationBinding,
  type OperationSpec,
} from "@/contracts/operation.contract";
import type { HttpRouteFact, OpenAPIRouterSnapshot } from "@/contracts/openapi";

import {
  Methods,
  METHODS,
  type handlerGuard,
  type methodGuards,
  type methodsKeys,
} from "./methods.router";
import { mergeGuards } from "@/guard/@/merge.guard";
import type { PortableGuard as GuardReturnType } from "@/guard/@/portable.guard";
import { GUARD_KEY } from "@/guard/@/@.guard";
import type { PortableContext as ctx } from "@/http/ctx/portable";
import { safeDiagnosticId, type DiagnosticsRoute } from "@/observability/diagnostics";

//-- Types
type Class = new (...args: any[]) => any;
type RouteHandler = { invoke(ctx: ctx): Promise<Response> | Response }["invoke"];

// --- Controller Interfaces ---
export interface HttpRouteConfig {
  path: string;
  regex: RegExp;
  controller: Class;
  methods: methodGuards;
  methodKeys: string[];
  paramNames: string[];
  headFallback?: boolean;
  operations?: Readonly<Partial<Record<methodsKeys, HttpOperationDescriptor>>>;
}

export interface HttpRouteMatch extends Partial<handlerGuard> {
  controller?: Class;
  methodKeys?: string[];
  params: Record<string, string>;
  operation?: HttpOperationDescriptor;
  headFallback?: boolean;
}

export interface HttpPathPolicy {
  methods: methodsKeys[];
  headFallback: boolean;
}

export interface FallbackRouteConfig {
  controller: Class;
  methods: methodGuards;
  methodKeys: string[];
}

interface HttpRouteIndexEntry {
  route: HttpRouteConfig;
  /** Position in `httpRoutes`; lower wins when eligible candidates overlap. */
  ordinal: number;
}

interface HttpDynamicBucket {
  /** Patterns whose first segment is a literal, keyed by that literal. */
  literalFirstSegment: Map<string, HttpRouteIndexEntry[]>;
  /** Patterns whose first segment is a parameter (or otherwise not a safe literal). */
  parameterFirstSegment: HttpRouteIndexEntry[];
}

interface HttpRouteIndex {
  /** Method -> routePath key (registered path with zero or one trailing slash). */
  staticByMethod: Map<string, Map<string, HttpRouteIndexEntry>>;
  /** Method -> segment count -> dynamic candidates in registration order. */
  dynamicByMethod: Map<string, Map<number, HttpDynamicBucket>>;
}

/** Segment count of a normalized path; `/` has zero segments. Allocation-free. */
function routeSegmentCount(path: string): number {
  const start = path.startsWith("/") ? 1 : 0;
  if (start >= path.length) return 0;
  let count = 1;
  for (let index = start; index < path.length; index += 1) {
    if (path.charCodeAt(index) === 47) count += 1;
  }
  return count;
}

function buildParams(paramNames: string[], match: RegExpMatchArray | undefined): Record<string, string> {
  const params: Record<string, string> = {};
  paramNames.forEach((name, index) => {
    Object.defineProperty(params, name, {
      value: match?.[index + 1] ?? "",
      enumerable: true,
      configurable: true,
      writable: true,
    });
  });
  return params;
}

/**
 * Segment count of a request path as seen by the matcher. The route regex
 * admits at most one optional trailing slash, so trimming exactly one mirrors
 * the optional trailing-slash suffix without widening the alias set.
 */
function requestSegmentCount(path: string): number {
  const trimmed = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  return routeSegmentCount(trimmed);
}

/** First path segment, or `""` when the path is not slash-prefixed or is root. */
function firstRouteSegment(path: string): string {
  if (!path.startsWith("/")) return "";
  const end = path.indexOf("/", 1);
  return end === -1 ? path.slice(1) : path.slice(1, end);
}

//-- Router Manager

export class PortableRouterManager {
  protected globalBasePath: string;
  public httpRoutes: HttpRouteConfig[] = [];
  protected globalGuards: any[] = [];
  protected registeredSignatures = new Set<string>();
  protected programmaticRoutes = new Set<string>();
  private httpOperations: readonly HttpOperationDescriptor[] = Object.freeze([]);
  private operationBindings = new Map<string, OperationBinding>();
  private httpIndex: HttpRouteIndex = {
    staticByMethod: new Map(),
    dynamicByMethod: new Map(),
  };
  private httpIndexDirty = true;
  private httpIndexRouteCount = 0;
  private fallbackRoute?: FallbackRouteConfig;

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

  protected fullRoutePath(
    path: unknown,
    routeKind: string,
    controller: string,
    methods: string,
  ): string {
    const displayPath = typeof path === "string" ? JSON.stringify(path) : String(path);
    const fail = (reason: string): never => {
      throw new Error(
        `[Router Error] Invalid ${routeKind} route for controller ${controller} ` +
          `(methods: ${methods}; path: ${displayPath}): ${reason}`,
      );
    };

    if (typeof path !== "string") return fail("path must be a string");
    if (path.length === 0) return fail("path must not be empty");
    if (/[?#\s\\\x00-\x1f\x7f]/.test(path)) {
      return fail("path cannot contain query/fragment delimiters, whitespace, control characters, or backslashes");
    }

    const joinedPath = path.startsWith("/")
      ? `${this.globalBasePath}${path}`
      : `${this.globalBasePath}/${path}`;
    const normalized = joinedPath
      .replace(/\/+/g, "/")
      .replace(/\/$/, "") || "/";
    const names = new Set<string>();
    for (const segment of normalized.split("/")) {
      if (!segment.includes(":")) continue;
      if (!/^:[A-Za-z0-9_]+$/.test(segment)) {
        return fail("parameters must be complete :name path segments using letters, digits, and underscores");
      }
      const name = segment.slice(1);
      if (names.has(name)) return fail(`duplicate parameter name :${name}`);
      names.add(name);
    }
    return normalized;
  }

  protected compiler(_path: string): { regex: RegExp; paramNames: string[] } {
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

  protected assertSignatureAvailable(
    path: string,
    controller: string,
    methods: string,
    type = "http",
    pending?: Set<string>,
    replacing = false,
  ) {
    const signature = `${type}:${path}`;
    if ((!replacing && this.registeredSignatures.has(signature)) || pending?.has(signature)) {
      throw new Error(
        `[Router Error] Duplicate ${type} route collision detected: ${path} ` +
          `in controller ${controller} (methods: ${methods}; path: ${path})`,
      );
    }
    pending?.add(signature);
  }
  register(...ControllerClass: (typeof Methods)[]) {
    const pending = new Set<string>();
    const planned: HttpRouteConfig[] = [];
    const plannedOperations: HttpOperationDescriptor[] = [];
    const plannedBindings: Array<[string, OperationBinding]> = [];
    const operationIds = new Set(this.httpOperations.map(({ operationId }) => operationId));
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

      const classInstance = new _cs() as Methods;
      const methodKeys: Set<string> = new Set();
      const CMGuards: methodGuards = {};
      const classGuards = Refl.get.class(GUARD_KEY, _cs);
      const methodOperations = new Map<string, OperationSpec>();
      for (const methodName of METHODS) {
        const tfn = classInstance[methodName.toLowerCase()];
        if (typeof tfn !== "function") continue;
        const operationMeta = Refl.get.method(OPERATION_KEY, tfn) as OperationSpec[];
        if (operationMeta.length > 1) {
          throw new Error(`[Contract Error] ${_cs.name || "Anonymous"}.${methodName.toLowerCase()} has multiple @operation declarations.`);
        }
        if (operationMeta.length === 1) {
          if (methodName === "EVENT") {
            throw new Error(`[Contract Error] @operation is not supported on EVENT handlers (${_cs.name || "Anonymous"}).`);
          }
          methodOperations.set(methodName, operationMeta[0]!);
        }
        CMGuards[methodName] = {
          guards: mergeGuards(classGuards, tfn),
          handler: tfn.bind(classInstance),
        };
        if (methodName !== "EVENT") methodKeys.add(methodName);
      }
      const methods = [...methodKeys].join(", ") || "none";

      for (const _rmeta of classMeta) {
        const controllerPath = _rmeta.basePath === undefined ? "/" : _rmeta.basePath;

        const fullBasePath = this.fullRoutePath(controllerPath, "HTTP", _cs.name || "Anonymous", methods);
        this.assertSignatureAvailable(fullBasePath, _cs.name || "Anonymous", methods, "http", pending);

        const { regex, paramNames } = this.compiler(fullBasePath);

        const operations: Partial<Record<methodsKeys, HttpOperationDescriptor>> = {};
        for (const [method, spec] of methodOperations) {
          const resolved = resolveOperation(spec, method, fullBasePath, paramNames);
          if (operationIds.has(resolved.descriptor.operationId)) {
            throw new Error(`[Contract Error] duplicate operationId ${resolved.descriptor.operationId} in registration batch.`);
          }
          operationIds.add(resolved.descriptor.operationId);
          operations[method as methodsKeys] = resolved.descriptor;
          plannedOperations.push(resolved.descriptor);
          plannedBindings.push([resolved.descriptor.operationId, resolved.binding]);
        }

        routes[fullBasePath] = {
          regex,
          paramNames,
          controller: _cs,
          operations: Object.freeze(operations),
          headFallback: _rmeta.headFallback !== false,
        };
      }

      for (const [ky, cnt] of Object.entries(routes)) {
        planned.push({
          path: ky,
          ...cnt,
          methods: CMGuards,
          methodKeys: [...methodKeys],
        });
      }
    }
    for (const signature of pending) this.registeredSignatures.add(signature);
    this.httpRoutes.push(...planned);
    this.httpIndexDirty = true;
    this.httpOperations = Object.freeze([...this.httpOperations, ...plannedOperations]);
    for (const [operationId, binding] of plannedBindings) {
      this.operationBindings.set(operationId, binding);
    }
  }

  /** Returns the immutable HTTP operation snapshot registered on this router. */
  getHttpOperations(): readonly HttpOperationDescriptor[] {
    return this.httpOperations;
  }

  /** Returns contract descriptors and dispatch-order facts from one synchronous router read. */
  getOpenAPISnapshot(): OpenAPIRouterSnapshot {
    const routes: readonly HttpRouteFact[] = Object.freeze(this.httpRoutes.map((route) => Object.freeze({
      path: route.path,
      methods: Object.freeze(Object.keys(route.methods)),
    })));
    return Object.freeze({ operations: this.httpOperations, routes });
  }

  /** Returns registered route templates and explicitly named guards for diagnostics. */
  getDiagnosticsRoutes(): readonly DiagnosticsRoute[] {
    const routes: DiagnosticsRoute[] = this.httpRoutes.map((route) => {
      const guards: Record<string, readonly string[]> = {};
      for (const [method, entry] of Object.entries(route.methods)) {
        guards[method] = Object.freeze((entry?.guards ?? [])
          .map((guard) => safeDiagnosticId(guard?._middlewareId ?? guard?.id))
          .filter((id): id is string => id !== undefined));
      }
      return Object.freeze({
        transport: "http" as const,
        path: route.path,
        methods: Object.freeze([...route.methodKeys]),
        guards: Object.freeze(guards),
      });
    });
    return Object.freeze(routes);
  }

  /** Returns the current global guard chain in request execution order. */
  getDiagnosticsGlobalGuards(): readonly string[] {
    return Object.freeze([...this.globalGuards]
      .map((guard) => safeDiagnosticId(guard?._middlewareId ?? guard?.id))
      .filter((id): id is string => id !== undefined));
  }

  /** @internal Resolve the private validator binding for matched dispatch only. */
  protected getOperationBinding(operationId: string): OperationBinding | undefined {
    return this.operationBindings.get(operationId);
  }

  /** Returns effective methods for the first concrete path match, without dispatching it. */
  protected inspectHttpPath(url: string): HttpPathPolicy | undefined {
    const cleanUrl = this.stripQuery(url);
    const matching = this.httpRoutes.filter((candidate) => candidate.regex.test(cleanUrl));
    if (!matching.length) return undefined;
    const methods = new Set<methodsKeys>();
    for (const route of matching) {
      for (const method of route.methodKeys) {
        if (method !== "EVENT") methods.add(method as methodsKeys);
      }
    }
    const getWinner = matching.find((route) => Boolean(route.methods.GET));
    if (getWinner) {
      methods.add("GET");
      if (getWinner.headFallback) methods.add("HEAD");
    }
    return { methods: METHODS.filter((method) => methods.has(method) && method !== "EVENT"), headFallback: Boolean(getWinner?.headFallback) };
  }

  /** Registers the single application-level document fallback controller. */
  registerFallback(ControllerClass: typeof Methods): void {
    if (this.fallbackRoute) throw new Error("[Router Error] A fallback controller is already registered.");
    if (!(ControllerClass.prototype instanceof Methods)) throw new TypeError("[Router Error] Fallback controller must extend Methods.");
    const instance = new ControllerClass() as Methods;
    const getHandler = instance.get;
    const headHandler = instance.head;
    if (typeof getHandler !== "function") throw new Error("[Router Error] Fallback controller must define get().");
    for (const [method, handler] of [["GET", getHandler], ["HEAD", headHandler]] as const) {
      if (typeof handler !== "function") continue;
      if (Refl.get.method(OPERATION_KEY, handler as Function).length) {
        throw new Error(`[Contract Error] @operation is not supported on fallback ${method.toLowerCase()} handlers.`);
      }
    }
    const classGuards = Refl.get.class(GUARD_KEY, ControllerClass);
    const methods: methodGuards = {};
    const methodKeys: string[] = [];
    for (const method of ["GET", "HEAD"] as const) {
      const handler = method === "GET" ? getHandler : headHandler;
      if (typeof handler !== "function") continue;
      methods[method] = { guards: mergeGuards(classGuards, handler), handler: handler.bind(instance) };
      methodKeys.push(method);
    }
    this.fallbackRoute = { controller: ControllerClass, methods, methodKeys };
  }

  /** @internal Returns the registered document fallback if its base path contains this path. */
  protected getFallback(url: string): FallbackRouteConfig | undefined {
    if (!this.fallbackRoute) return undefined;
    const path = this.stripQuery(url);
    const basePath = this.globalBasePath.replace(/\/+$/, "");
    return !basePath || path === basePath || path.startsWith(`${basePath}/`)
      ? this.fallbackRoute
      : undefined;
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
    const methodList = Object.keys(handlers).filter((method) => handlers[method as methodsKeys]).join(", ") || "none";
    const fullPath = this.fullRoutePath(path, "HTTP", "programmatic route", methodList);
    const existingIndex = this.httpRoutes.findIndex(
      (route) => route.path === fullPath,
    );

    if (existingIndex !== -1) {
      if (!options.replace || !this.programmaticRoutes.has(fullPath)) {
        throw new Error(
          `[Router Error] HTTP route collision detected: ${fullPath} is already registered as an HTTP route ` +
            `(controller programmatic route; methods: ${methodList}; path: ${fullPath}).`,
        );
      }
    }

    this.assertSignatureAvailable(fullPath, "programmatic route", methodList, "http", undefined, existingIndex !== -1);

    const { regex, paramNames } = this.compiler(fullPath);
    const methods: methodGuards = {};

    for (const [method, handler] of Object.entries(handlers)) {
      if (!handler) continue;
      methods[method as methodsKeys] = {
        guards: [...(options.guards ?? [])],
        handler,
      };
    }

    const config: HttpRouteConfig = {
      path: fullPath,
      regex,
      paramNames,
      controller: ProgrammaticController,
      methods,
      methodKeys: Object.keys(methods),
    };
    if (existingIndex !== -1) {
      this.httpRoutes.splice(existingIndex, 1);
      this.registeredSignatures.delete(`http:${fullPath}`);
      this.programmaticRoutes.delete(fullPath);
    }
    this.httpRoutes.push(config);
    this.httpIndexDirty = true;
    this.registeredSignatures.add(`http:${fullPath}`);
    this.programmaticRoutes.add(fullPath);
  }

  protected stripQuery(path: string): string {
    const queryIndex = path.indexOf("?");
    return queryIndex === -1 ? path : path.slice(0, queryIndex);
  }

  private ensureHttpIndex(): HttpRouteIndex {
    if (this.httpIndexDirty || this.httpIndexRouteCount !== this.httpRoutes.length) {
      this.httpIndex = this.buildHttpIndex();
      this.httpIndexDirty = false;
      this.httpIndexRouteCount = this.httpRoutes.length;
    }
    return this.httpIndex;
  }

  private buildHttpIndex(): HttpRouteIndex {
    const staticByMethod = new Map<string, Map<string, HttpRouteIndexEntry>>();
    const dynamicByMethod = new Map<string, Map<number, HttpDynamicBucket>>();

    this.httpRoutes.forEach((route, ordinal) => {
      const entry: HttpRouteIndexEntry = { route, ordinal };
      const dynamic = route.paramNames.length > 0;
      const segmentCount = dynamic ? routeSegmentCount(route.path) : 0;
      const firstSegment = dynamic ? firstRouteSegment(route.path) : "";

      for (const method of Object.keys(route.methods)) {
        if (!dynamic) {
          let byPath = staticByMethod.get(method);
          if (!byPath) {
            byPath = new Map();
            staticByMethod.set(method, byPath);
          }
          // The matcher admits exactly the registered path and one extra trailing slash.
          for (const alias of [route.path, `${route.path}/`]) {
            const existing = byPath.get(alias);
            if (!existing || ordinal < existing.ordinal) byPath.set(alias, entry);
          }
          continue;
        }

        // Parameters capture non-empty, slash-free text and literal `*` is
        // escaped, so patterns with different segment counts cannot overlap.
        let bySegmentCount = dynamicByMethod.get(method);
        if (!bySegmentCount) {
          bySegmentCount = new Map();
          dynamicByMethod.set(method, bySegmentCount);
        }
        let bucket = bySegmentCount.get(segmentCount);
        if (!bucket) {
          bucket = { literalFirstSegment: new Map(), parameterFirstSegment: [] };
          bySegmentCount.set(segmentCount, bucket);
        }
        if (firstSegment.startsWith(":")) {
          bucket.parameterFirstSegment.push(entry);
        } else {
          let candidates = bucket.literalFirstSegment.get(firstSegment);
          if (!candidates) {
            candidates = [];
            bucket.literalFirstSegment.set(firstSegment, candidates);
          }
          candidates.push(entry);
        }
      }
    });

    return { staticByMethod, dynamicByMethod };
  }

  private findDynamicMatch(
    bucket: HttpDynamicBucket,
    cleanUrl: string,
    ordinalLimit: number,
  ): { entry: HttpRouteIndexEntry; match: RegExpMatchArray } | undefined {
    const literal = bucket.literalFirstSegment.get(firstRouteSegment(cleanUrl));
    const parameter = bucket.parameterFirstSegment;
    let literalIndex = 0;
    let parameterIndex = 0;

    // Both lists are in registration order; walk them together to keep the earliest match.
    while (
      (literal !== undefined && literalIndex < literal.length) ||
      parameterIndex < parameter.length
    ) {
      const takeLiteral =
        literal !== undefined &&
        literalIndex < literal.length &&
        (parameterIndex >= parameter.length ||
          literal[literalIndex]!.ordinal < parameter[parameterIndex]!.ordinal);
      const entry = takeLiteral
        ? literal![literalIndex++]!
        : parameter[parameterIndex++]!;
      // The merged walk yields ascending ordinals: nothing later can beat the caller's cutoff.
      if (entry.ordinal >= ordinalLimit) break;
      const match = cleanUrl.match(entry.route.regex);
      if (match) return { entry, match };
    }

    return undefined;
  }

  private buildRouteMatch(
    route: HttpRouteConfig,
    method: methodsKeys,
    match: RegExpMatchArray | undefined,
  ): HttpRouteMatch {
    const rm = route.methods[method];
    if (!rm) return { params: {} };

    const params = buildParams(route.paramNames, match);

    try {
      const effectiveMethods = new Set(route.methodKeys as methodsKeys[]);
      if (route.methods.GET && route.headFallback) effectiveMethods.add("HEAD");
      return {
        ...rm,
        ...(route.operations?.[method] ? { operation: route.operations[method] } : {}),
        methodKeys: METHODS.filter((candidate) => effectiveMethods.has(candidate)),
        controller: route.controller,
        params,
        ...(route.headFallback === undefined ? {} : { headFallback: route.headFallback }),
      };
    } catch (error) {
      console.error(
        `Route Execution Error [${route.controller.name}]:`,
        error,
      );
      return { params };
    }
  }

  protected match(method: methodsKeys, url: string): HttpRouteMatch {
    const cleanUrl = this.stripQuery(url);
    const index = this.ensureHttpIndex();
    const staticEntry = index.staticByMethod.get(method)?.get(cleanUrl);

    let dynamicMatch:
      | { entry: HttpRouteIndexEntry; match: RegExpMatchArray }
      | undefined;
    const dynamicForMethod = index.dynamicByMethod.get(method);
    if (dynamicForMethod) {
      const bucket = dynamicForMethod.get(requestSegmentCount(cleanUrl));
      if (bucket) {
        // A dynamic route can only win if it was registered before the static hit.
        const ordinalLimit = staticEntry
          ? staticEntry.ordinal
          : Number.POSITIVE_INFINITY;
        dynamicMatch = this.findDynamicMatch(bucket, cleanUrl, ordinalLimit);
      }
    }

    // Equal priority: whichever eligible route was registered first wins.
    if (dynamicMatch) {
      return this.buildRouteMatch(dynamicMatch.entry.route, method, dynamicMatch.match);
    }
    if (staticEntry) {
      return this.buildRouteMatch(staticEntry.route, method, undefined);
    }

    return { params: {} };
  }

  /** Linear registration-order scan retained as the differential oracle. */
  protected matchLinear(method: methodsKeys, url: string): HttpRouteMatch {
    const cleanUrl = this.stripQuery(url);

    for (const route of this.httpRoutes) {
      const match = cleanUrl.match(route.regex);
      if (!match) continue;

      const rm = route.methods[method];
      if (!rm) continue;

      return this.buildRouteMatch(route, method, match);
    }

    return { params: {} };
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
