import { createGuard, createPlugin, Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/index";

const requestMetricsPlugin = createPlugin(context => {
  // Each app gets its own counters when the plugin initializes.
  const byStatus: Record<number, number> = {};
  let responses = 0;
  let totalMs = 0;

  context.useGuard(createGuard(async (request, next) => {
    if (request.req.routePath === "/metrics") return next();

    const startedAt = performance.now();
    const response = await next();
    responses += 1;
    byStatus[response.status] = (byStatus[response.status] ?? 0) + 1;
    totalMs += performance.now() - startedAt;
    return response;
  })());

  @route("/metrics")
  class MetricsController extends Methods {
    get({ res }: ctx): Response {
      return res.json({
        responses,
        byStatus,
        averageMs: responses > 0 ? totalMs / responses : 0,
      });
    }
  }

  context.registerController(MetricsController);
}, { id: "request-metrics" });

@route("/hello")
class HelloController extends Methods {
  get({ res }: ctx): Response {
    return res.text("hello");
  }
}

const app = new Rossa().usePlugin(requestMetricsPlugin());
app.register(HelloController);
await app.start({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? "3002"),
  fn(_port, server) {
    console.info(`Metrics example listening at ${server.url}`);
  },
});
