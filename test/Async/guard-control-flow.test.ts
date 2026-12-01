import { describe, expect, it } from "bun:test";
import { createGuard, Methods, Rossa, route, use } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const overrideTrace: string[] = [];
const classSingleton = createGuard<void>(async (_ctx, next) => {
  overrideTrace.push("class");
  return await next();
}, { id: "routing-singleton" })();
const methodSingleton = createGuard<void>(async (_ctx, next) => {
  overrideTrace.push("method");
  return await next();
}, { id: "routing-singleton" })();

@route("/guard-control/singleton")
@use(classSingleton)
class SingletonController extends Methods {
  @use(methodSingleton)
  get({ res }: ctx): Response {
    overrideTrace.push("handler");
    return res.text("ok");
  }
}

const shortCircuitTrace: string[] = [];
const shortCircuit = createGuard<void>(async (context) => {
  shortCircuitTrace.push("guard");
  return context.res.status(403).text("blocked");
})();

@route("/guard-control/short")
@use(shortCircuit)
class ShortController extends Methods {
  get({ res }: ctx): Response {
    shortCircuitTrace.push("handler");
    return res.text("unexpected");
  }
}

const errorTrace: string[] = [];
const wrapperThenError = createGuard<void>(async (_context, next) => {
  errorTrace.push("outer:enter");
  const response = await next();
  errorTrace.push("outer:exit");
  return response;
})();
const rejectingGuard = createGuard<void>(async () => {
  errorTrace.push("reject");
  throw new Error("guard dispatch failure");
})();

@route("/guard-control/error")
@use(wrapperThenError, rejectingGuard)
class ErrorController extends Methods {
  get({ res }: ctx): Response {
    errorTrace.push("handler");
    return res.text("unexpected");
  }
}

const repeatedNext = createGuard<void>(async (_context, next) => {
  const first = await next();
  const second = await next();
  return new Response(`${await first.text()}|${await second.text()}`);
})();

@route("/guard-control/repeated")
@use(repeatedNext)
class RepeatedNextController extends Methods {
  private calls = 0;

  get(): Response {
    this.calls += 1;
    return new Response(String(this.calls));
  }
}

describe("guard control flow during HTTP dispatch", () => {
  it("replaces a class singleton guard with the matching method guard", async () => {
    overrideTrace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.register(SingletonController);
    const response = await app.test(
      new Request("http://localhost/guard-control/singleton"),
    );
    expect(response.status).toBe(200);
    expect(overrideTrace).toEqual(["method", "handler"]);
  });

  it("returns a guard short circuit without dispatching the handler", async () => {
    shortCircuitTrace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.register(ShortController);
    const response = await app.test(
      new Request("http://localhost/guard-control/short"),
    );
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("blocked");
    expect(shortCircuitTrace).toEqual(["guard"]);
  });

  it("catches a rejected local guard as a 500 and does not unwind a failed next", async () => {
    errorTrace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.register(ErrorController);
    const response = await app.test(
      new Request("http://localhost/guard-control/error"),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
    expect(errorTrace).toEqual(["outer:enter", "reject"]);
  });

  it("currently invokes downstream again when next is called more than once", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(RepeatedNextController);
    const response = await app.test(
      new Request("http://localhost/guard-control/repeated"),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("1|2");
  });
});
