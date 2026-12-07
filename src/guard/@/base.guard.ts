import type { ErrorConfig } from "@/http/res";
import { ctx } from "@/http/ctx";

//-- Types

export type GuardFactoryHandler<
  TOptions = void,
  ExtraCfg = Record<string, any>,
> = (
  ctx: ctx,
  next: () => Promise<Response> | Response,
  options: TOptions,
  Config: ErrorConfig & ExtraCfg,
) => Promise<Response>;

export type GuardConfig = ErrorConfig & {
  id?: string | undefined;
};
/**
 * Per-call guard error configuration. Any field that is provided overrides the
 * factory default; omitted fields keep the default (or `400` for `code`).
 */
export type BaseConfig = ErrorConfig;

export type GuardReturnType = {
  (ctx: ctx, next: () => Promise<Response> | Response): Promise<Response>;
  _middlewareId: string;
  id: string;
};
import { createGuard as portableCreateGuard } from "./portable.guard";
export const createGuard = portableCreateGuard as unknown as <
  TOptions = void,
  ExtraCfg = Record<string, unknown>,
>(handler: GuardFactoryHandler<TOptions, ExtraCfg>, defaultConfig?: GuardConfig) =>
  (options?: TOptions, overrideConfig?: BaseConfig) => GuardReturnType;
