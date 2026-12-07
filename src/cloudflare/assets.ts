import { createGuard } from "../guard/@/portable.guard";
import type { WorkerContext } from "./worker";

/** Minimal Workers Static Assets binding contract. */
export interface WorkerAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerAssetsOptions<Bindings> {
  /** Absolute URL pathname prefix, matched on a segment boundary. */
  prefix: string;
  /** Select the asset binding from this invocation's bindings. */
  binding: (bindings: Bindings) => WorkerAssetsBinding;
  /** A missing asset returns its 404 by default; opt into continuing the guard chain. */
  missing?: "404" | "next";
}

/**
 * Serve a Workers Static Assets binding from a global guard. Register this guard before authentication guards: `app.use()` runs the most
 * recently registered global guard first. It handles GET and HEAD, preserving the binding's
 * response, and takes precedence over routes for matching paths. The original URL
 * is passed through; the prefix is not stripped.
 *
 * Configure `assets.run_worker_first` for every guarded path in Wrangler. Assets
 * served directly by Cloudflare bypass Worker guards; do not upload private content
 * unless its direct access is protected by the deployed routing configuration.
 */
export function workerAssets<Bindings>(options: WorkerAssetsOptions<Bindings>) {
  const { prefix, binding, missing = "404" } = options;
  if (!prefix.startsWith("/") || (prefix.length > 1 && prefix.endsWith("/")) || prefix.includes("?") || prefix.includes("#")) {
    throw new TypeError("Asset prefix must be an absolute pathname without a trailing slash");
  }
  if (missing !== "404" && missing !== "next") throw new TypeError("Invalid missing asset policy");
  return createGuard(async (context, next) => {
    const request = context.req.request;
    const path = new URL(request.url).pathname;
    if ((request.method !== "GET" && request.method !== "HEAD") ||
      !(prefix === "/" || path === prefix || path.startsWith(prefix + "/"))) return next();
    const response = await binding((context as WorkerContext<Bindings>).bindings).fetch(request);
    if (response.status === 404 && missing === "next") {
      if (response.body) await response.body.cancel();
      return next();
    }
    return response;
  })();
}
