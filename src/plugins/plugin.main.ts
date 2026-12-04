import type { Methods } from "@/router";
import type { GuardReturnType } from "@/guard/@/base.guard";
import type { McpController } from "@/mcp";
import { safeDiagnosticId, type DiagnosticsPlugin, type DiagnosticsPluginState } from "@/observability/diagnostics";

const serviceTokenBrand: unique symbol = Symbol("rossa.service-token");

/** A typed identity used to store and retrieve an app-scoped plugin service. */
export interface RossaServiceToken<T> {
  /** Human-readable label shown in diagnostics. */
  readonly description: string;
  /** Type-only marker; tokens are matched by object identity. */
  readonly __serviceType?: (value: T) => T;
  readonly [serviceTokenBrand]: true;
}

/**
 * Creates a typed key for a service provided by a Rossa plugin.
 *
 * Create the token once and share the same object between the provider and
 * consumers. Rossa matches tokens by identity, so two tokens with the same
 * description are distinct. The token holds no service value. Values are
 * stored per app, and a consuming plugin must declare a dependency on the
 * provider, directly or transitively.
 *
 * @param description - Non-empty label used in diagnostics.
 * @returns A frozen key for use with `context.provide()` and `context.require()`.
 * @throws {TypeError} If the description is empty or is not a string.
 * @example
 * ```ts
 * const clock = createServiceToken<() => Date>("clock");
 * const clockPlugin = createPlugin(context => {
 *   context.provide(clock, () => new Date());
 * }, { id: "clock" });
 *
 * const consumer = createPlugin(context => {
 *   const now = context.require(clock);
 *   console.info(now());
 * }, { id: "consumer", dependencies: ["clock"] });
 * ```
 */
export function createServiceToken<T>(description: string): RossaServiceToken<T> {
  if (typeof description !== "string" || description.trim().length === 0) {
    throw new TypeError("A service token description must be a non-empty string");
  }
  return Object.freeze({ description, [serviceTokenBrand]: true as const }) as RossaServiceToken<T>;
}

/** App-scoped operations available to a plugin during initialization. */
export interface RossaPluginContext {
  /** Registers decorated HTTP controllers on this app. */
  registerController(...controllers: (typeof Methods)[]): void;
  /** Adds guards to this app's global request chain. */
  useGuard(...guards: GuardReturnType[]): void;
  /** Registers decorated MCP controllers on this app. */
  registerMCP(...controllers: (new () => McpController)[]): void;
  /** Publishes a service under a token. Each token can be provided once per app. */
  provide<T>(token: RossaServiceToken<T>, service: T): void;
  /** Gets a service provided by this plugin or a direct or transitive dependency. */
  require<T>(token: RossaServiceToken<T>): T;
}

/** Cleans up one plugin after shutdown drains requests or startup rolls back. */
export type RossaPluginDisposer = () => void | Promise<void>;
/** An explicitly registered plugin that initializes once per app. */
export interface RossaPlugin {
  /** Unique plugin ID within an app. */
  readonly id: string;
  /** IDs of plugins that must initialize before this one. */
  readonly dependencies?: readonly string[];
  /** Sets up app-scoped contributions and optionally returns their cleanup function. */
  initialize(context: RossaPluginContext): void | RossaPluginDisposer | Promise<void | RossaPluginDisposer>;
}

/**
 * Creates a reusable factory for plugins with typed configuration.
 *
 * Calling the factory captures options and returns a plugin definition.
 * Register it with `app.usePlugin()` and start the app with `await app.start()`
 * to run the initializer. Create mutable services inside the initializer so
 * a definition can be reused across apps.
 *
 * @param initialize - Startup function that receives the app-scoped plugin
 * context and the factory options. It may return a synchronous or async
 * disposer.
 * @param config - Plugin ID and optional dependency IDs.
 * @returns A factory that takes the options and produces a plugin definition.
 * @example
 * ```ts
 * const announce = createPlugin<{ name: string }>(
 *   (_context, { name }) => { console.info(`Starting ${name}`); },
 *   { id: "announce" },
 * );
 * const app = new Rossa().usePlugin(announce({ name: "API" }));
 * await app.start();
 * ```
 */
export function createPlugin<TOptions = void>(
  initialize: (
    context: RossaPluginContext,
    options: TOptions,
  ) => ReturnType<RossaPlugin["initialize"]>,
  config: Pick<RossaPlugin, "id" | "dependencies">,
): (...args: undefined extends TOptions ? [options?: TOptions] : [options: TOptions]) => RossaPlugin {
  if (typeof initialize !== "function") {
    throw new TypeError("A plugin must provide an initialize function");
  }
  const { id, dependencies } = config;
  const metadata = dependencies === undefined
    ? { id }
    : { id, dependencies: Object.freeze([...dependencies]) };
  return (...[options]) => Object.freeze({
    ...metadata,
    initialize: (context: RossaPluginContext) => initialize(context, options as TOptions),
  });
}

/** Raised when plugin initialization or server startup prevents the app from binding. */
export class PluginStartupError extends Error {
  /** Errors thrown while rolling back plugins that were already initialized. */
  readonly cleanupErrors: readonly unknown[];
  constructor(readonly cause: unknown, cleanupErrors: readonly unknown[] = []) {
    super("Rossa plugin startup failed", { cause });
    this.name = "PluginStartupError";
    this.cleanupErrors = Object.freeze([...cleanupErrors]);
  }
}

/** Raised after shutdown attempts all plugin disposers and at least one fails. */
export class PluginCleanupError extends Error {
  /** Disposal errors in the order they were encountered. */
  readonly errors: readonly unknown[];
  constructor(errors: readonly unknown[]) {
    super(`${errors.length} Rossa plugin disposer${errors.length === 1 ? "" : "s"} failed`);
    this.name = "PluginCleanupError";
    this.errors = Object.freeze([...errors]);
  }
}

export type PluginContributions = Pick<RossaPluginContext, "registerController" | "useGuard" | "registerMCP">;

/** @internal Owns per-app plugin registration, ordering, services and cleanup. */
export class PluginManager {
  private plugins: RossaPlugin[] = [];
  private states = new Map<RossaPlugin, DiagnosticsPluginState>();
  private services = new Map<RossaServiceToken<unknown>, unknown>();
  private serviceOwners = new Map<RossaServiceToken<unknown>, string>();
  private disposers: Array<{ plugin: RossaPlugin; dispose: RossaPluginDisposer }> = [];
  private cleanupPromise: Promise<void> | undefined;

  /** Number of plugins registered on this app. */
  get size(): number { return this.plugins.length; }

  /** Checks an entire registration batch before adding any plugin to the app. */
  register(...plugins: RossaPlugin[]): void {
    const ids = new Set(this.plugins.map(plugin => plugin.id));
    for (const plugin of plugins) {
      if (!plugin || typeof plugin !== "object" || typeof plugin.initialize !== "function") {
        throw new TypeError("A plugin must provide an initialize function");
      }
      if (typeof plugin.id !== "string" || plugin.id.length === 0) {
        throw new TypeError("A plugin id must be a non-empty string");
      }
      if (ids.has(plugin.id)) {
        throw new Error(`Duplicate Rossa plugin id: ${plugin.id}`);
      }
      ids.add(plugin.id);
    }
    this.plugins.push(...plugins);
    for (const plugin of plugins) this.states.set(plugin, "registered");
  }

  /** Returns frozen structural metadata without plugin options or service values. */
  diagnostics(): readonly DiagnosticsPlugin[] {
    return Object.freeze(this.plugins.map((plugin) => Object.freeze({
      id: safeDiagnosticId(plugin.id) ?? "<redacted>",
      dependencies: Object.freeze((plugin.dependencies ?? [])
        .map((id) => safeDiagnosticId(id))
        .filter((id): id is string => id !== undefined)),
      state: this.states.get(plugin) ?? "registered",
    })));
  }

  /** Checks the dependency graph and returns a stable initialization order. */
  order(): RossaPlugin[] {
    const ids = new Set(this.plugins.map(({ id }) => id));
    const dependencies = new Map<RossaPlugin, string[]>();
    for (const plugin of this.plugins) {
      const deps = [...(plugin.dependencies ?? [])];
      if (new Set(deps).size !== deps.length) throw new Error(`Plugin ${plugin.id} has duplicate dependencies`);
      for (const dep of deps) {
        if (dep === plugin.id) throw new Error(`Plugin ${plugin.id} cannot depend on itself`);
        if (!ids.has(dep)) throw new Error(`Plugin ${plugin.id} depends on missing plugin ${dep}`);
      }
      dependencies.set(plugin, deps);
    }
    const pending = [...this.plugins];
    const ordered: RossaPlugin[] = [];
    const complete = new Set<string>();
    while (pending.length) {
      const index = pending.findIndex((plugin) => dependencies.get(plugin)!.every((id) => complete.has(id)));
      if (index < 0) throw new Error("Rossa plugin dependency cycle detected");
      const [plugin] = pending.splice(index, 1);
      ordered.push(plugin!);
      complete.add(plugin!.id);
    }
    return ordered;
  }

  /** Initializes plugins in the resolved order with app-scoped contribution access. */
  async initialize(ordered: readonly RossaPlugin[], contributions: PluginContributions): Promise<void> {
    const byId = new Map(ordered.map((plugin) => [plugin.id, plugin]));
    for (const plugin of ordered) {
      this.states.set(plugin, "starting");
      const visibleProviders = new Set<string>([plugin.id]);
      const includeDependencies = (id: string) => {
        const dependency = byId.get(id);
        if (!dependency) return;
        for (const dependencyId of dependency.dependencies ?? []) {
          if (visibleProviders.has(dependencyId)) continue;
          visibleProviders.add(dependencyId);
          includeDependencies(dependencyId);
        }
      };
      includeDependencies(plugin.id);
      const context: RossaPluginContext = Object.freeze({
        ...contributions,
        provide: <T>(token: RossaServiceToken<T>, service: T) => {
          if (this.services.has(token as RossaServiceToken<unknown>)) {
            throw new Error(`Service already provided: ${token.description}`);
          }
          this.services.set(token as RossaServiceToken<unknown>, service);
          this.serviceOwners.set(token as RossaServiceToken<unknown>, plugin.id);
        },
        require: <T>(token: RossaServiceToken<T>): T => {
          if (!this.services.has(token as RossaServiceToken<unknown>)) {
            throw new Error(`Required service is not available: ${token.description}`);
          }
          const owner = this.serviceOwners.get(token as RossaServiceToken<unknown>);
          if (owner && !visibleProviders.has(owner)) {
            throw new Error(`Service ${token.description} is provided by ${owner}, which is not a declared dependency of ${plugin.id}`);
          }
          return this.services.get(token as RossaServiceToken<unknown>) as T;
        },
      });
      try {
        const disposer = await plugin.initialize(context);
        if (disposer !== undefined && typeof disposer !== "function") {
          throw new TypeError(`Plugin ${plugin.id} initializer must return a disposer function or void`);
        }
        if (disposer) this.disposers.push({ plugin, dispose: disposer });
        this.states.set(plugin, "ready");
      } catch (error) {
        this.states.set(plugin, "failed");
        throw error;
      }
    }
  }

  /** Runs each recorded disposer once, in reverse initialization order. */
  cleanup(): Promise<void> {
    if (this.cleanupPromise) return this.cleanupPromise;
    const disposers = this.disposers.splice(0).reverse();
    this.cleanupPromise = (async () => {
      const errors: unknown[] = [];
      for (const entry of disposers) {
        try {
          await entry.dispose();
          this.states.set(entry.plugin, "disposed");
        } catch (error) {
          this.states.set(entry.plugin, "failed");
          errors.push(error);
        }
      }
      for (const plugin of this.plugins) {
        if (this.states.get(plugin) === "ready") this.states.set(plugin, "disposed");
      }
      this.services.clear();
      this.serviceOwners.clear();
      if (errors.length) throw new PluginCleanupError(errors);
    })();
    return this.cleanupPromise;
  }
}
