import { expect, test } from "bun:test";
import type { ctx } from "../../src/http/ctx";
import { createGuard, Methods, Rossa, route, use } from "../../src/index";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

@route("/guard-failure/:case")
class FailureController extends Methods {
  static calls = 0;

  get({ res }: ctx): Response {
    FailureController.calls += 1;
    return res.text("handler ran");
  }
}

test("a returned short-circuit response skips later guards and the handler", async () => {
  let laterGuardCalls = 0;
  FailureController.calls = 0;
  const app = new Rossa({ Encoding: "none" });
  app.use(
    createGuard<void>(async (_ctx, next) => {
      laterGuardCalls += 1;
      return await next();
    })(),
  );
  app.use(
    createGuard<void>(async (requestContext) =>
      requestContext.res.status(403).text("blocked"),
    )(),
  );
  app.register(FailureController);

  const response = await app.test(
    new Request("http://localhost/guard-failure/short-circuit"),
  );

  expect(response.status).toBe(403);
  expect(await response.text()).toBe("blocked");
  expect(laterGuardCalls).toBe(0);
  expect(FailureController.calls).toBe(0);
});

test("a synchronous guard throw surfaces as 500 and skips downstream work", async () => {
  let laterGuardCalls = 0;
  FailureController.calls = 0;
  const app = new Rossa({ Encoding: "none" });
  app.use(
    createGuard<void>(async (_ctx, next) => {
      laterGuardCalls += 1;
      return await next();
    })(),
  );
  app.use(
    createGuard<void>(() => {
      throw new Error("sync guard failure");
    })(),
  );
  app.register(FailureController);

  const response = await app.test(
    new Request("http://localhost/guard-failure/sync-throw"),
  );

  expect(response.status).toBe(500);
  expect(laterGuardCalls).toBe(0);
  expect(FailureController.calls).toBe(0);
});

test("a rejected guard promise surfaces as 500 and skips downstream work", async () => {
  let laterGuardCalls = 0;
  FailureController.calls = 0;
  const app = new Rossa({ Encoding: "none" });
  app.use(
    createGuard<void>(async (_ctx, next) => {
      laterGuardCalls += 1;
      return await next();
    })(),
  );
  app.use(
    createGuard<void>(async () => {
      await wait(1);
      throw new Error("rejected guard failure");
    })(),
  );
  app.register(FailureController);

  const response = await app.test(
    new Request("http://localhost/guard-failure/rejected-promise"),
  );

  expect(response.status).toBe(500);
  expect(laterGuardCalls).toBe(0);
  expect(FailureController.calls).toBe(0);
});

const requestStateGuard = createGuard<void>(async (requestContext, next) => {
  const id = requestContext.req.routePath.slice("/guard-context/".length);
  requestContext.data.requestId = id;
  await wait(id === "slow" ? 12 : 1);
  return await next();
})();

@route("/guard-context/:id")
@use(requestStateGuard)
class ContextController extends Methods {
  get({ data, params, res }: ctx): Response {
    return res.json({ id: params.id, requestId: data.requestId });
  }
}

test("concurrent socketless requests keep guard context state isolated", async () => {
  const app = new Rossa({ Encoding: "none" });
  app.register(ContextController);

  const ids = ["slow", "one", "two", "three"];
  const responses = await Promise.all(
    ids.map((id) =>
      app.test(new Request(`http://localhost/guard-context/${id}`)),
    ),
  );
  const bodies = await Promise.all(responses.map((response) => response.json()));

  expect(responses.map((response) => response.status)).toEqual(
    ids.map(() => 200),
  );
  expect(bodies).toEqual(ids.map((id) => ({ id, requestId: id })));
});

let repeatedNextCalls = 0;

const repeatedNextGuard = createGuard<void>(async (_ctx, next) => {
  const first = await next();
  const second = await next();
  // Return the last response so the request has one observable terminal result.
  void first;
  return second;
})();

@route("/guard-repeated-next")
@use(repeatedNextGuard)
class RepeatedNextController extends Methods {
  get({ res }: ctx): Response {
    repeatedNextCalls += 1;
    return res.text(`handler ${repeatedNextCalls}`);
  }
}

test("repeated next currently re-enters downstream and runs the handler twice", async () => {
  repeatedNextCalls = 0;
  const app = new Rossa({ Encoding: "none" });
  app.register(RepeatedNextController);

  const response = await app.test(
    new Request("http://localhost/guard-repeated-next"),
  );

  expect(response.status).toBe(200);
  expect(await response.text()).toBe("handler 2");
  expect(repeatedNextCalls).toBe(2);
});
