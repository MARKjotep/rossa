import type { Methods } from "@/router";
import type { GuardReturnType } from "@/guard/@/base.guard";
import type { McpController } from "@/mcp";

const serviceTokenBrand: unique symbol = Symbol("rossa.service-token");

/** A typed identity used to store and retrieve an app-scoped plugin service. */
export interface RossaServiceToken<T> {
  readonly description: string;
  /** Type-only marker; tokens are matched by object identity. */
  readonly __serviceType?: (value: T) => T;
  readonly [serviceTokenBrand]: true;
}

export function createServiceToken<T>(description: string): RossaServiceToken<T> {
  if (typeof description !== "string" || description.trim().length === 0) {
    throw new TypeError("A service token description must be a non-empty string");
  }
  return Object.freeze({ description, [serviceTokenBrand]: true as const }) as RossaServiceToken<T>;
}

export interface RossaPluginContext {
  registerController(...controllers: (typeof Methods)[]): void;
  useGuard(...guards: GuardReturnType[]): void;
  registerMCP(...controllers: (new () => McpController)[]): void;
  provide<T>(token: RossaServiceToken<T>, service: T): void;
  require<T>(token: RossaServiceToken<T>): T;
}

export type RossaPluginDisposer = () => void | Promise<void>;
export interface RossaPlugin {
  readonly id: string;
  readonly dependencies?: readonly string[];
  initialize(context: RossaPluginContext): void | RossaPluginDisposer | Promise<void | RossaPluginDisposer>;
}

export class PluginStartupError extends Error {
  readonly cleanupErrors: readonly unknown[];
  constructor(readonly cause: unknown, cleanupErrors: readonly unknown[] = []) {
    super("Rossa plugin startup failed", { cause });
    this.name = "PluginStartupError";
    this.cleanupErrors = Object.freeze([...cleanupErrors]);
  }
}

export class PluginCleanupError extends Error {
  readonly errors: readonly unknown[];
  constructor(errors: readonly unknown[]) {
    super(`${errors.length} Rossa plugin disposer${errors.length === 1 ? "" : "s"} failed`);
    this.name = "PluginCleanupError";
    this.errors = Object.freeze([...errors]);
  }
}

export type PluginContributions = Pick<RossaPluginContext, "registerController" | "useGuard" | "registerMCP">;

/** Per-Rossa registration, ordering, context and cleanup state. */
export class PluginManager {
  private plugins: RossaPlugin[] = [];
  private services = new Map<RossaServiceToken<unknown>, unknown>();
  private serviceOwners = new Map<RossaServiceToken<unknown>, string>();
  private disposers: RossaPluginDisposer[] = [];
  private cleanupPromise: Promise<void> | undefined;

  get size(): number { return this.plugins.length; }

  register(plugin: RossaPlugin): void {
    if (!plugin || typeof plugin !== "object" || typeof plugin.initialize !== "function") {
      throw new TypeError("A plugin must provide an initialize function");
    }
    if (typeof plugin.id !== "string" || plugin.id.length === 0) {
      throw new TypeError("A plugin id must be a non-empty string");
    }
    if (this.plugins.some((item) => item.id === plugin.id)) {
      throw new Error(`Duplicate Rossa plugin id: ${plugin.id}`);
    }
    this.plugins.push(plugin);
  }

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

  async initialize(ordered: readonly RossaPlugin[], contributions: PluginContributions): Promise<void> {
    const byId = new Map(ordered.map((plugin) => [plugin.id, plugin]));
    for (const plugin of ordered) {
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
      const disposer = await plugin.initialize(context);
      if (disposer !== undefined && typeof disposer !== "function") {
        throw new TypeError(`Plugin ${plugin.id} initializer must return a disposer function or void`);
      }
      if (disposer) this.disposers.push(disposer);
    }
  }

  cleanup(): Promise<void> {
    if (this.cleanupPromise) return this.cleanupPromise;
    const disposers = this.disposers.splice(0).reverse();
    this.cleanupPromise = (async () => {
      const errors: unknown[] = [];
      for (const dispose of disposers) {
        try { await dispose(); } catch (error) { errors.push(error); }
      }
      this.services.clear();
      this.serviceOwners.clear();
      if (errors.length) throw new PluginCleanupError(errors);
    })();
    return this.cleanupPromise;
  }
}
