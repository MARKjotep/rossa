import type { McpController } from "@/mcp";
import { PluginManager as PortablePluginManager, createPlugin as createPortablePlugin } from "./portable";
import type { RossaPluginContext as PortableContext, RossaPlugin as PortablePlugin, PluginContributions as PortableContributions } from "./portable";
export { createServiceToken, PluginStartupError, PluginCleanupError } from "./portable";
export type { RossaServiceToken, RossaPluginDisposer } from "./portable";
export interface RossaPluginContext extends PortableContext {
  registerMCP(...controllers: (new () => McpController)[]): void;
}
export type RossaPlugin = PortablePlugin<RossaPluginContext>;
export type PluginContributions = PortableContributions & Pick<RossaPluginContext, "registerMCP">;
export class PluginManager extends PortablePluginManager<RossaPluginContext> {}
export function createPlugin<TOptions = void>(
  initialize: (context: RossaPluginContext, options: TOptions) => ReturnType<RossaPlugin["initialize"]>,
  config: Pick<RossaPlugin, "id" | "dependencies">,
): (...args: undefined extends TOptions ? [options?: TOptions] : [options: TOptions]) => RossaPlugin {
  return createPortablePlugin<TOptions, RossaPluginContext>(initialize, config);
}
