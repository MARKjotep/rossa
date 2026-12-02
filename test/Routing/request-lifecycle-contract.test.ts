import { expect, test } from "bun:test";
import type { ctx } from "../../src/http/ctx";
import { createGuard, Methods, Rossa, route, use } from "../../src/index";

const trace: string[] = [];

const outerGuard = createGuard<void>(async (_context, next) => {
  trace.push("global:enter");
  const response = await next();
  trace.push("global:exit");
  return response;
})();

const localGuard = createGuard<void>(async (_context, next) => {
  trace.push("route-guard");
  return await next();
})();

const rejectGuard = createGuard<void>(async ({ res }) => {
  trace.push("route-guard:reject");
  return res.status(403).text("blocked");
})();

const failGuard = createGuard<void>(async () => {
  trace.push("route-guard:throw");
  throw new Error("guard failed");
})();

@route("/request-lifecycle/success")
@use(localGuard)
class SuccessController extends Methods {
  get({ res }: ctx): Response {
    trace.push("handler");
    return res.text("ok");
  }
}

@route("/request-lifecycle/reject")
@use(rejectGuard)
class RejectController extends Methods {
  get({ res }: ctx): Response {
    trace.push("handler");
    return res.text("unexpected");
  }
}

@route("/request-lifecycle/fail")
@use(failGuard)
class FailureController extends Methods {
  get({ res }: ctx): Response {
    trace.push("handler");
    return res.text("unexpected");
  }
}

@route("/request-lifecycle/stream")
class StreamController extends Methods {
  get(): Response {
    trace.push("handler");
    return new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("chunk"));
      },
      cancel() {
        trace.push("stream:cancel");
      },
    }));
  }
}

let handlerStarted: (() => void) | undefined;
let finishHandler: (() => void) | undefined;

@route("/request-lifecycle/held")
class HeldController extends Methods {
  async get({ req, res }: ctx): Promise<Response> {
    trace.push("handler:waiting");
    handlerStarted?.();
    await new Promise<void>((resolve) => {
      finishHandler = resolve;
    });
    trace.push(`handler:signal-aborted:${req.request.signal.aborted}`);
    return res.text("finished");
  }
}

function makeApp(): Rossa {
  const app = new Rossa({ Encoding: "none" });
  app.use(outerGuard);
  app.register(
    SuccessController,
    RejectController,
    FailureController,
    StreamController,
    HeldController,
  );
  return app;
}

test("socketless success trace reaches handler, then returns through the global guard", async () => {
  trace.length = 0;
  const response = await makeApp().test(
    new Request("http://localhost/request-lifecycle/success"),
  );
  trace.push(`response:${response.status}`);

  expect(response.status).toBe(200);
  expect(await response.text()).toBe("ok");
  expect(trace).toEqual([
    "global:enter",
    "route-guard",
    "handler",
    "global:exit",
    "response:200",
  ]);
});

test("socketless guard rejection returns its response without running later work", async () => {
  trace.length = 0;
  const response = await makeApp().test(
    new Request("http://localhost/request-lifecycle/reject"),
  );
  trace.push(`response:${response.status}`);

  expect(response.status).toBe(403);
  expect(await response.text()).toBe("blocked");
  expect(trace).toEqual([
    "global:enter",
    "route-guard:reject",
    "global:exit",
    "response:403",
  ]);
});

test("socketless guard failure maps to 500 and skips guard unwind and handler", async () => {
  trace.length = 0;
  const response = await makeApp().test(
    new Request("http://localhost/request-lifecycle/fail"),
  );
  trace.push(`response:${response.status}`);

  expect(response.status).toBe(500);
  expect(await response.text()).toBe("");
  expect(trace).toEqual([
    "global:enter",
    "route-guard:throw",
    "response:500",
  ]);
});

test("socketless response body cancellation reaches the stream cancel callback", async () => {
  trace.length = 0;
  const response = await makeApp().test(
    new Request("http://localhost/request-lifecycle/stream"),
  );
  trace.push(`response:${response.status}`);

  const reader = response.body!.getReader();
  expect(await reader.read()).toEqual({
    done: false,
    value: new TextEncoder().encode("chunk"),
  });
  trace.push("consumer:cancel");
  await reader.cancel("consumer stopped");

  expect(trace).toEqual([
    "global:enter",
    "handler",
    "global:exit",
    "response:200",
    "consumer:cancel",
    "stream:cancel",
  ]);
});

test("aborting the request signal does not cancel a pending handler promise", async () => {
  trace.length = 0;
  const app = makeApp();
  const abort = new AbortController();
  const started = new Promise<void>((resolve) => {
    handlerStarted = resolve;
  });
  finishHandler = undefined;

  const responsePromise = app.test(
    new Request("http://localhost/request-lifecycle/held", {
      signal: abort.signal,
    }),
  );
  await started;
  trace.push("request:abort");
  abort.abort();
  expect(finishHandler).toBeDefined();
  finishHandler!();

  const response = await responsePromise;
  trace.push(`response:${response.status}`);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("finished");
  expect(trace).toEqual([
    "global:enter",
    "handler:waiting",
    "request:abort",
    "handler:signal-aborted:true",
    "global:exit",
    "response:200",
  ]);
});
