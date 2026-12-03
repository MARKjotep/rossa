import { describe, expect, it, spyOn } from "bun:test";
import { createGuard, Methods, Rossa, route, use, Websocket, wss } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

@route("/sync-dispatch/exact")
class ExactResponse extends Methods {
  get({ res }: ctx): Response {
    return res
      .status(201)
      .header({ "X-Sync-Dispatch": "exact" })
      .json({ value: 42 });
  }
}

@route("/sync-dispatch/async")
class AsyncResponse extends Methods {
  async get({ res }: ctx): Promise<Response> {
    await Promise.resolve();
    return res.text("async-ok");
  }
}

@route("/sync-dispatch/throws")
class ThrowsSynchronously extends Methods {
  get(): Response {
    throw new Error("synchronous handler failure");
  }
}

@route("/sync-dispatch/rejects")
class RejectsAsynchronously extends Methods {
  async get(): Promise<Response> {
    throw new Error("asynchronous handler failure");
  }
}

@route("/sync-dispatch/invalid")
class InvalidResult extends Methods {
  get(): Response {
    return { not: "a response" } as unknown as Response;
  }
}

@route("/sync-dispatch/params/:id")
class ParamsEcho extends Methods {
  get({ params, method, methods, res }: ctx): Response {
    return res.json({ id: params.id, method, methods });
  }
}

@route("/sync-dispatch/global-guard")
class GlobalGuardEcho extends Methods {
  get({ data, res }: ctx): Response {
    return res.json({ guard: data.globalGuardRan ?? null });
  }
}

const localGuard = createGuard<void>(async (context, next) => {
  context.data.localGuardRan = true;
  return await next();
})();

@route("/sync-dispatch/local-guard")
@use(localGuard)
class LocalGuardEcho extends Methods {
  get({ data, res }: ctx): Response {
    return res.json({ guard: data.localGuardRan ?? null });
  }
}

@wss("/sync-dispatch/socket")
class SyncDispatchSocket extends Websocket {
  override open(): void {}
}

describe("synchronous dispatch terminal", () => {
  it("returns a synchronous handler's Response unchanged", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ExactResponse);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/exact"),
    );

    expect(response.status).toBe(201);
    expect(response.headers.get("x-sync-dispatch")).toBe("exact");
    expect(await response.json()).toEqual({ value: 42 });
  });

  it("assimilates a Promise returned by an async handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(AsyncResponse);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/async"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("async-ok");
  });

  it("routes a synchronous throw through the bodyless 500 error handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ThrowsSynchronously);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/throws"),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
  });

  it("routes an async rejection through the bodyless 500 error handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(RejectsAsynchronously);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/rejects"),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
  });

  it("keeps the asResponse 500 path for a non-Response handler result", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(InvalidResult);
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await app.test(
        new Request("http://localhost/sync-dispatch/invalid"),
      );

      expect(response.status).toBe(500);
      expect(await response.text()).toBe(
        "Internal Server Error: guard factory not invoked",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("populates ctx.params, ctx.method and ctx.methods before the handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ParamsEcho);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/params/abc"),
    );

    const body = (await response.json()) as {
      id: string;
      method: string;
      methods: string[];
    };
    expect(body.id).toBe("abc");
    expect(body.method).toBe("GET");
    expect(body.methods).toContain("GET");
  });

  it("keeps app.test() Promise-based", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ExactResponse);

    const pending = app.test(
      new Request("http://localhost/sync-dispatch/exact"),
    );

    expect(pending).toBeInstanceOf(Promise);
    const response = await pending;
    expect(response.status).toBe(201);
  });

  it("still runs the global guard chain when a global guard is registered", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(
      createGuard<void>(async (context, next) => {
        context.data.globalGuardRan = true;
        return await next();
      })(),
    );
    app.register(GlobalGuardEcho);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/global-guard"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ guard: true });
  });

  it("still runs a route-local guard chain when no global guard is registered", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(LocalGuardEcho);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/local-guard"),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ guard: true });
  });

  it("keeps the WebSocket upgrade path ahead of dispatch", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(SyncDispatchSocket);

    const response = await app.test(
      new Request("http://localhost/sync-dispatch/socket", {
        headers: { Upgrade: "websocket" },
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("WebSocket Upgrade Failed");
  });
});
