import { Refl } from "@xyrah/u";
import type { Methods } from "../methods.router";

export const ROUTE_KEY = "rossa:route";

// --- Strict Metadata Interfaces ---
export interface ClassRouteMeta {
  basePath?: string;
  wss?: boolean;
  headFallback?: boolean;
}

/**
 * Router entry
 * @param basePath - /url/:hello
 * @returns
 */
export function route(
  basePath: string = "/",
  options: { headFallback?: boolean } = {},
) {
  return Refl.decorateClass<Methods, ClassRouteMeta>(ROUTE_KEY, () => ({
    basePath,
    ...(options.headFallback === undefined
      ? {}
      : { headFallback: options.headFallback }),
  }));
}
