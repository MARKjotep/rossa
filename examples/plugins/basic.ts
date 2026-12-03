import { createPlugin, createServiceToken, healthPlugin, Methods, requestLoggingPlugin, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/index";

interface Logger { info(message: string): void }
const logger = createServiceToken<Logger>("logger");

@route("/hello")
class HelloController extends Methods {
  get({ res }: ctx): Response { return res.text("hello"); }
}

const loggingService = createPlugin(context => {
  context.provide(logger, { info: (message) => console.info(message) });
  return () => console.info("logging plugin stopped");
}, { id: "logging-service" });

const hello = createPlugin(context => {
  context.require(logger).info("registering hello endpoint");
  context.registerController(HelloController);
}, { id: "hello", dependencies: ["logging-service"] });

const app = new Rossa().usePlugin(
  healthPlugin(),
  requestLoggingPlugin("plugin example"),
  loggingService(),
  hello(),
);

const server = await app.start({ hostname: "127.0.0.1", port: 3000 });
console.info(`Rossa plugin example listening at ${server.url}`);
