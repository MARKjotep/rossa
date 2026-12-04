import { describe, expect, it, spyOn } from "bun:test";
import type { ctx } from "../../src/http/ctx";
import { createGuard, Methods, operation, Rossa, route, use, z } from "../../src/index";

// Every guard below is registered through the normal guard factory, so the
// request exercises the guarded pipeline rather than the unguarded fast path.

const trace: string[] = [];
let handlerCalls = 0;

function traceGuard(name: string) {
  return createGuard<void>(async (_context, next) => {
    trace.push(`${name}:enter`);
    await Promise.resolve();
    const response = await next();
    await Promise.resolve();
    trace.push(`${name}:exit`);
    return response;
  })();
}

@use(traceGuard("base"))
class TrampolineBase extends Methods {}

@route("/guard-trampoline/order")
@use(traceGuard("class-top"))
@use(traceGuard("class-first"), traceGuard("class-second"))
class TrampolineOrder extends TrampolineBase {
  @use(traceGuard("method-top"))
  @use(traceGuard("method-first"), traceGuard("method-second"))
  get() {
    trace.push("handler");
    return new Response("order-ok");
  }
}

const globalBlock = createGuard<void>(async (context, next) => {
  if (context.req.routePath === "/guard-trampoline/blocked-global") {
    return context.res.status(401).text("global-blocked");
  }
  return await next();
})();

const localDeny = createGuard<void>(async (context) =>
  context.res.status(403).text("local-blocked"),
)();

@route("/guard-trampoline/blocked-global")
class BlockedGlobal extends Methods {
  get() {
    handlerCalls += 1;
    return new Response("global-ran");
  }
}

@route("/guard-trampoline/blocked-local")
@use(localDeny)
class BlockedLocal extends Methods {
  get() {
    handlerCalls += 1;
    return new Response("local-ran");
  }
}

@route("/guard-trampoline/open")
class OpenRoute extends Methods {
  get() {
    handlerCalls += 1;
    return new Response("open");
  }
}

const catchDownstream = createGuard<void>(async (_context, next) => {
  try {
    return await next();
  } catch {
    return new Response("recovered", { status: 503 });
  }
})();

@route("/guard-trampoline/failure-async")
@use(catchDownstream)
class AsyncFailureRoute extends Methods {
  async get(): Promise<Response> {
    await Promise.resolve();
    throw new Error("downstream async boom");
  }
}

@route("/guard-trampoline/failure-sync")
@use(catchDownstream)
class SyncFailureRoute extends Methods {
  get(): Response {
    throw new Error("downstream sync boom");
  }
}

const editOuter = createGuard<void>(async (_context, next) => {
  const response = await next();
  const edited = new Response(`${await response.text()}+outer`, {
    status: 202,
    statusText: "Edited",
  });
  edited.headers.set("x-outer", "yes");
  edited.headers.set("x-inner", response.headers.get("x-inner") ?? "missing");
  return edited;
})();

@route("/guard-trampoline/edit")
class EditRoute extends Methods {
  get(): Response {
    return new Response("inner", {
      status: 201,
      statusText: "Inner",
      headers: { "X-Inner": "yes" },
    });
  }
}

const outcomeGuard = createGuard<void>(async (context, next) => {
  const id =
    context.req.routePath.slice("/guard-trampoline/concurrent/".length);
  context.data.id = id;
  await new Promise((resolve) =>
    setTimeout(resolve, id === "slow" ? 8 : 1),
  );
  if (id === "denied") {
    return context.res.status(403).text(`denied:${context.data.id}`);
  }
  return await next();
})();

@route("/guard-trampoline/concurrent/:id")
@use(outcomeGuard)
class ConcurrentRoute extends Methods {
  async get({ data, params, res }: ctx): Promise<Response> {
    await Promise.resolve();
    return res.json({ id: params.id, data: data.id });
  }
}

const earlyGuard = createGuard<void>(async (_context, next) => {
  trace.push("early");
  return await next();
})();

const lateGuard = createGuard<void>(async (_context, next) => {
  trace.push("late");
  return await next();
})();

@route("/guard-trampoline/late")
class LateRoute extends Methods {
  get() {
    return new Response("late-ok");
  }
}

const repeatOuter = createGuard<void>(async (_context, next) => {
  trace.push("outer:enter");
  const first = await next();
  trace.push("outer:second");
  const second = await next();
  trace.push("outer:exit");
  void first;
  return second;
})();

const repeatInner = createGuard<void>(async (_context, next) => {
  trace.push("inner:enter");
  const response = await next();
  trace.push("inner:exit");
  return response;
})();

let repeatHandlerCalls = 0;

@route("/guard-trampoline/repeat-global")
class RepeatGlobalRoute extends Methods {
  get() {
    repeatHandlerCalls += 1;
    trace.push(`handler:${repeatHandlerCalls}`);
    return new Response(`handler-${repeatHandlerCalls}`);
  }
}

const repeatLocal = createGuard<void>(async (_context, next) => {
  trace.push("local:enter");
  const first = await next();
  trace.push("local:second");
  const second = await next();
  trace.push("local:exit");
  void first;
  return second;
})();

@route("/guard-trampoline/repeat-local")
@use(repeatLocal)
class RepeatLocalRoute extends Methods {
  get() {
    repeatHandlerCalls += 1;
    trace.push(`local-handler:${repeatHandlerCalls}`);
    return new Response(`local-handler-${repeatHandlerCalls}`);
  }
}

const repeatShortOuter = createGuard<void>(async (_context, next) => {
  trace.push("short-outer:enter");
  const first = await next();
  trace.push("short-outer:second");
  const second = await next();
  trace.push("short-outer:exit");
  void first;
  return second;
})();

const repeatShortInner = createGuard<void>(async (_context) => {
  trace.push("short-inner:return");
  return new Response("short-inner");
})();

@route("/guard-trampoline/repeat-short")
class RepeatShortRoute extends Methods {
  get() {
    repeatHandlerCalls += 1;
    trace.push(`short-handler:${repeatHandlerCalls}`);
    return new Response(`short-handler-${repeatHandlerCalls}`);
  }
}

let operationGuardParams: Record<string, string> | undefined;

function capturedOperationGuardParams(): Record<string, string> | undefined {
  return operationGuardParams;
}

const operationTamperGuard = createGuard<void>(async (context, next) => {
  operationGuardParams = { ...context.params };
  context.params.id = "tampered-value-long";
  return await next();
})();

@route("/guard-trampoline/operation/:id")
@use(operationTamperGuard)
class TrampolineOperationRoute extends Methods {
  @operation({
    operationId: "guardTrampolineOperation",
    params: { schema: z.object({ id: z.string().max(10) }) },
    responses: { "200": { description: "ok" } },
    security: [],
  })
  get({ params }: ctx): Response {
    return new Response(params.id);
  }
}

const asyncLocalGuard = traceGuard("async-local");

@route("/guard-trampoline/async")
@use(asyncLocalGuard)
class AsyncRoute extends Methods {
  async get({ res }: ctx): Promise<Response> {
    await Promise.resolve();
    await Promise.resolve();
    return res.json({ async: true });
  }
}

@route("/guard-trampoline/invalid")
@use(traceGuard("invalid-local"))
class InvalidResultRoute extends Methods {
  get(): Response {
    return { not: "a response" } as unknown as Response;
  }
}

@route("/guard-trampoline/uncaught")
@use(traceGuard("uncaught-local"))
class UncaughtRoute extends Methods {
  async get(): Promise<Response> {
    await Promise.resolve();
    throw new Error("uncaught downstream failure");
  }
}

describe("guarded pipeline trampoline", () => {
  it("keeps global, class and method guard order across async yields", async () => {
    trace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(traceGuard("global-first"));
    app.use(traceGuard("global-second"), traceGuard("global-third"));
    app.register(TrampolineOrder);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/order"),
    );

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
    expect(await response.text()).toBe("order-ok");
    expect(trace).toEqual([
      ...order.map((name) => `${name}:enter`),
      "handler",
      ...order.toReversed().map((name) => `${name}:exit`),
    ]);
  });

  it("short-circuits globally and locally, and still dispatches unguarded routes", async () => {
    handlerCalls = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(globalBlock);
    app.register(BlockedGlobal, BlockedLocal, OpenRoute);

    const blockedGlobal = await app.test(
      new Request("http://localhost/guard-trampoline/blocked-global"),
    );
    expect(blockedGlobal.status).toBe(401);
    expect(await blockedGlobal.text()).toBe("global-blocked");

    const blockedLocal = await app.test(
      new Request("http://localhost/guard-trampoline/blocked-local"),
    );
    expect(blockedLocal.status).toBe(403);
    expect(await blockedLocal.text()).toBe("local-blocked");

    const open = await app.test(
      new Request("http://localhost/guard-trampoline/open"),
    );
    expect(open.status).toBe(200);
    expect(await open.text()).toBe("open");
    expect(handlerCalls).toBe(1);
  });

  it("lets a guard catch and replace a failing downstream handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(AsyncFailureRoute, SyncFailureRoute);

    const asyncFailure = await app.test(
      new Request("http://localhost/guard-trampoline/failure-async"),
    );
    expect(asyncFailure.status).toBe(503);
    expect(await asyncFailure.text()).toBe("recovered");

    const syncFailure = await app.test(
      new Request("http://localhost/guard-trampoline/failure-sync"),
    );
    expect(syncFailure.status).toBe(503);
    expect(await syncFailure.text()).toBe("recovered");
  });

  it("lets an outer guard edit the downstream response", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(editOuter);
    app.register(EditRoute);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/edit"),
    );

    expect(response.status).toBe(202);
    expect(response.statusText).toBe("Edited");
    expect(response.headers.get("x-outer")).toBe("yes");
    expect(response.headers.get("x-inner")).toBe("yes");
    expect(await response.text()).toBe("inner+outer");
  });

  it("isolates concurrent guarded requests with different outcomes", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ConcurrentRoute);

    const ids = ["slow", "denied", "allowed", "two"];
    const responses = await Promise.all(
      ids.map((id) =>
        app.test(new Request(`http://localhost/guard-trampoline/concurrent/${id}`)),
      ),
    );
    const bodies = await Promise.all(
      responses.map(async (response) =>
        response.status === 403 ? await response.text() : await response.json(),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual([
      200, 403, 200, 200,
    ]);
    expect(bodies).toEqual([
      { id: "slow", data: "slow" },
      "denied:denied",
      { id: "allowed", data: "allowed" },
      { id: "two", data: "two" },
    ]);
  });

  it("reads late global guard registration on the next request", async () => {
    trace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(earlyGuard);
    app.register(LateRoute);

    const first = await app.test(
      new Request("http://localhost/guard-trampoline/late"),
    );
    expect(first.status).toBe(200);
    expect(trace).toEqual(["early"]);

    trace.length = 0;
    app.use(lateGuard);

    const second = await app.test(
      new Request("http://localhost/guard-trampoline/late"),
    );
    expect(second.status).toBe(200);
    expect(trace).toEqual(["late", "early"]);
  });

  it("pins repeated next() re-running the remaining global chain", async () => {
    trace.length = 0;
    repeatHandlerCalls = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(repeatInner);
    app.use(repeatOuter);
    app.register(RepeatGlobalRoute);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/repeat-global"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("handler-2");
    expect(repeatHandlerCalls).toBe(2);
    expect(trace).toEqual([
      "outer:enter",
      "inner:enter",
      "handler:1",
      "inner:exit",
      "outer:second",
      "handler:2",
      "outer:exit",
    ]);
  });

  it("pins repeated next() re-running the remaining local chain", async () => {
    trace.length = 0;
    repeatHandlerCalls = 0;
    const app = new Rossa({ Encoding: "none" });
    app.register(RepeatLocalRoute);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/repeat-local"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("local-handler-2");
    expect(repeatHandlerCalls).toBe(2);
    expect(trace).toEqual([
      "local:enter",
      "local-handler:1",
      "local:second",
      "local-handler:2",
      "local:exit",
    ]);
  });

  it("pins repeated next() skipping an already-consumed short-circuit guard", async () => {
    trace.length = 0;
    repeatHandlerCalls = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(repeatShortInner);
    app.use(repeatShortOuter);
    app.register(RepeatShortRoute);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/repeat-short"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("short-handler-1");
    expect(repeatHandlerCalls).toBe(1);
    expect(trace).toEqual([
      "short-outer:enter",
      "short-inner:return",
      "short-outer:second",
      "short-handler:1",
      "short-outer:exit",
    ]);
  });

  it("keeps the captured operation params snapshot independent of guard edits", async () => {
    operationGuardParams = undefined;
    const app = new Rossa({ Encoding: "none" });
    app.register(TrampolineOperationRoute);
    const operations = app.getHttpOperations();

    expect(operations).toMatchObject([
      {
        operationId: "guardTrampolineOperation",
        method: "GET",
        path: "/guard-trampoline/operation/:id",
      },
    ]);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/operation/original"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("tampered-value-long");
    expect(capturedOperationGuardParams()).toEqual({ id: "original" });
    expect(app.getHttpOperations()).toBe(operations);
    expect(Object.isFrozen(app.getHttpOperations())).toBe(true);
  });

  it("runs a genuinely async handler through global and local guards", async () => {
    trace.length = 0;
    const app = new Rossa({ Encoding: "none" });
    app.use(traceGuard("async-global"));
    app.register(AsyncRoute);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/async"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ async: true });
    expect(trace).toEqual([
      "async-global:enter",
      "async-local:enter",
      "async-local:exit",
      "async-global:exit",
    ]);
  });

  it("keeps the asResponse 500 path for a non-Response guarded result", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(InvalidResultRoute);
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await app.test(
        new Request("http://localhost/guard-trampoline/invalid"),
      );

      expect(response.status).toBe(500);
      expect(await response.text()).toBe(
        "Internal Server Error: guard factory not invoked",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("routes uncaught guarded handler failures through the bodyless 500 handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(UncaughtRoute);

    const response = await app.test(
      new Request("http://localhost/guard-trampoline/uncaught"),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
  });
});
