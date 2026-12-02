import { createServiceToken, Methods, Rossa, createGuard, route } from "../../src/index";
import type { ctx } from "../../src/index";

interface Logger { info(message: string): void }
const logger = createServiceToken<Logger>("logger");

@route("/health")
class HealthController extends Methods {
  get({ res }: ctx): Response { return res.text("ok"); }
}

const audit = createGuard(async (_ctx, next) => next())();
const app = new Rossa()
  .registerPlugin({
    id: "logging",
    initialize(context) {
      context.provide(logger, { info: (message) => console.info(message) });
      return () => console.info("logging plugin stopped");
    },
  })
  .registerPlugin({
    id: "health",
    dependencies: ["logging"],
    initialize(context) {
      context.require(logger).info("registering health endpoint");
      context.useGuard(audit);
      context.registerController(HealthController);
    },
  });

const server = await app.start({ hostname: "127.0.0.1", port: 3000 });
console.info(`Rossa plugin example listening at ${server.url}`);
