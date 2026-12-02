import { expect, test } from "bun:test";
import { createGuard, Methods, Rossa, route, use } from "../../src/index";

test("guards enter by scope and unwind around the handler", async () => {
  const trace: string[] = [];
  const traceGuard = (name: string) =>
    createGuard(async (_ctx, next) => {
      trace.push(`${name}:enter`);
      const response = await next();
      trace.push(`${name}:exit`);
      return response;
    })();

  @use(traceGuard("base"))
  class Base extends Methods {}

  @route("/guard-order")
  @use(traceGuard("class-top"))
  @use(traceGuard("class-first"), traceGuard("class-second"))
  class Controller extends Base {
    @use(traceGuard("method-top"))
    @use(traceGuard("method-first"), traceGuard("method-second"))
    get() {
      trace.push("handler");
      return new Response("ok");
    }
  }

  const app = new Rossa();
  app.use(traceGuard("global-first"));
  app.use(traceGuard("global-second"), traceGuard("global-third"));
  app.register(Controller);

  const response = await app.test(new Request("http://localhost/guard-order"));
  const order = [
    "global-third",
    "global-second",
    "global-first",
    "base",
    "class-first",
    "class-second",
    "class-top",
    "method-first",
    "method-second",
    "method-top",
  ];

  expect(response.status).toBe(200);
  expect(trace).toEqual([
    ...order.map((name) => `${name}:enter`),
    "handler",
    ...order.toReversed().map((name) => `${name}:exit`),
  ]);
});
