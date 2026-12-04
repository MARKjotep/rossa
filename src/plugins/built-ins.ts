import { logger } from "@/guard/logger.guard";
import type { ctx } from "@/http/ctx";
import { Methods, route } from "@/router";
import { createPlugin } from "./plugin.main";

/**
 * Creates an opt-in plugin that serves `200 ok` as plain text.
 *
 * The endpoint reports liveness only. It uses normal routing and app guards.
 *
 * @param options - Optional route path. Defaults to `/health`.
 * @returns A plugin to register through `app.usePlugin()`.
 */
export const healthPlugin = createPlugin<{ path?: string } | undefined>(
  (context, { path = "/health" } = {}) => {
    @route(path)
    class HealthController extends Methods {
      get({ res }: ctx): Response {
        return res.text("ok");
      }
    }

    context.registerController(HealthController);
  },
  { id: "rossa:health" },
);

/**
 * Creates an opt-in plugin that adds Rossa's request logger as a global guard.
 *
 * @param label - Optional text included in each log entry.
 * @returns A plugin to register through `app.usePlugin()`.
 */
export const requestLoggingPlugin = createPlugin<string | undefined>(
  (context, label) => context.useGuard(logger(label)),
  { id: "rossa:request-logging" },
);
