import { describe, expect, it } from "bun:test";
import { createGuard, Methods, operation, operationInput, Rossa, route, use, z } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const headOperation = {
  operationId: "methodDispatchHeadInput",
  query: { schema: z.object({ q: z.string() }), fields: { q: "scalar" as const } },
  responses: { "202": { description: "accepted" } },
  security: [],
} as const;
let synthesizedGetCalls = 0;
let synthesizedGuardMethod = "";
let synthesizedCanceled = false;
let synthesizedInput = "";
const methodAwareGuard = createGuard<void>(async (context, next) => {
  synthesizedGuardMethod = context.req.method;
  return await next();
})();

@route("/method-contract/synthesized")
@use(methodAwareGuard)
class SynthesizedGet extends Methods {
  @operation(headOperation)
  get(context: ctx): Response {
    synthesizedGetCalls += 1;
    synthesizedInput = operationInput(context, headOperation).query?.q as string;
    const body = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode("discard")); },
      cancel() { synthesizedCanceled = true; },
    });
    return new Response(body, {
      status: 202,
      headers: [
        ["X-Selected-Method", "GET"],
        ["Set-Cookie", "first=1"],
        ["Set-Cookie", "second=2"],
      ],
    });
  }
}

const rejectHead = createGuard<void>(async (context, next) => {
  if (context.req.method === "HEAD") return new Response("denied", { status: 403 });
  return await next();
})();

@route("/method-contract/rejected-head")
@use(rejectHead)
class RejectedHead extends Methods {
  get({ res }: ctx): Response { return res.text("GET"); }
}

@route("/method-contract/all")
class AllMethods extends Methods {
  get({ res }: ctx): Response {
    return res.header({ "X-Selected-Method": "GET" }).text("GET");
  }

  post({ res }: ctx): Response {
    return res.header({ "X-Selected-Method": "POST" }).text("POST");
  }

  put({ res }: ctx): Response {
    return res.header({ "X-Selected-Method": "PUT" }).text("PUT");
  }

  patch({ res }: ctx): Response {
    return res.header({ "X-Selected-Method": "PATCH" }).text("PATCH");
  }

  delete({ res }: ctx): Response {
    return res.header({ "X-Selected-Method": "DELETE" }).text("DELETE");
  }

  head({ res }: ctx): Response {
    return res.header({ "X-Selected-Method": "HEAD" }).text("HEAD");
  }
}

@route("/method-contract/no-head")
class GetWithoutHead extends Methods {
  get({ res }: ctx): Response {
    return res.text("GET");
  }
}

@route("/method-contract/head-opt-out", { headFallback: false })
class HeadOptOut extends Methods {
  get({ res }: ctx): Response { return res.text("GET"); }
}

@route("/method-contract/event-context")
class EventContext extends Methods {
  event({ method, res }: ctx): Response {
    return res.text(method);
  }
}

@route("/method-contract/lookup/:id")
class ParameterGet extends Methods {
  get({ res }: ctx): Response {
    return res.text("parameter-get");
  }
}

@route("/method-contract/lookup/special")
class StaticPost extends Methods {
  post({ res }: ctx): Response {
    return res.text("static-post");
  }
}

describe("HTTP method dispatch contract", () => {
  it("dispatches each declared HTTP method to its matching handler", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(AllMethods);

    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) {
      const response = await app.test(
        new Request("http://localhost/method-contract/all", { method }),
      );
      expect(response.status, method).toBe(200);
      expect(response.headers.get("x-selected-method"), method).toBe(method);
      expect(await response.text(), method).toBe(method);
    }
  });

  it("preserves EVENT in the routed request context", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(EventContext);
    const response = await app.test(
      new Request("http://localhost/method-contract/event-context", {
        headers: { Accept: "text/event-stream" },
      }),
    );
    expect(await response.text()).toBe("EVENT");
  });

  it("uses explicit HEAD first and synthesizes a bodyless GET fallback", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(AllMethods, GetWithoutHead);

    const explicit = await app.test(
      new Request("http://localhost/method-contract/all", { method: "HEAD" }),
    );
    expect(explicit.status).toBe(200);
    expect(explicit.headers.get("x-selected-method")).toBe("HEAD");
    // Rossa.test returns the handler Response before a real HTTP listener
    // suppresses a HEAD response body.
    expect(await explicit.text()).toBe("HEAD");

    const synthesized = await app.test(
      new Request("http://localhost/method-contract/no-head", { method: "HEAD" }),
    );
    expect(synthesized.status).toBe(200);
    expect(await synthesized.text()).toBe("");
    const optOutApp = new Rossa({ Encoding: "none" });
    optOutApp.register(HeadOptOut);
    const absent = await optOutApp.test(new Request("http://localhost/method-contract/head-opt-out", { method: "HEAD" }));
    expect(absent.status).toBe(404);
  });

  it("keeps GET operation input and runs its guard and handler once before stripping the stream", async () => {
    synthesizedGetCalls = 0;
    synthesizedGuardMethod = "";
    synthesizedCanceled = false;
    synthesizedInput = "";
    const app = new Rossa({ Encoding: "none" });
    app.register(SynthesizedGet);
    const response = await app.test(new Request("http://localhost/method-contract/synthesized?q=from-head", { method: "HEAD" }));
    expect(response.status).toBe(202);
    expect(response.headers.get("x-selected-method")).toBe("GET");
    expect(response.headers.getSetCookie()).toEqual(["first=1", "second=2"]);
    expect(await response.text()).toBe("");
    expect(synthesizedInput).toBe("from-head");
    expect(synthesizedGetCalls).toBe(1);
    expect(synthesizedGuardMethod).toBe("HEAD");
    expect(synthesizedCanceled).toBe(true);
  });

  it("strips a synthesized HEAD response after a method-aware guard rejects it", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(RejectedHead);
    const response = await app.test(new Request("http://localhost/method-contract/rejected-head", { method: "HEAD" }));
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
  });

  it("inherits OPTIONS and advertises the exact methods registered for the path", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(AllMethods);

    const response = await app.test(
      new Request("http://localhost/method-contract/all", { method: "OPTIONS" }),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("allow")).toBe(
      "GET, POST, PUT, HEAD, DELETE, PATCH, OPTIONS",
    );
    expect(await response.text()).toBe("");
  });

  it("returns 404 for both an unknown path and an unsupported method on a known path", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(GetWithoutHead);

    const unknownPath = await app.test(
      new Request("http://localhost/method-contract/missing"),
    );
    const unsupportedMethod = await app.test(
      new Request("http://localhost/method-contract/no-head", { method: "POST" }),
    );
    expect(unknownPath.status).toBe(404);
    expect(await unknownPath.text()).toBe("");
    expect(unsupportedMethod.status).toBe(404);
    expect(await unsupportedMethod.text()).toBe("");
  });

  it("returns a deterministic opt-in 405 Allow for all overlapping concrete matches", async () => {
    const app = new Rossa({ Encoding: "none", methodNotAllowed: true });
    app.register(ParameterGet, StaticPost);
    const response = await app.test(new Request("http://localhost/method-contract/lookup/special", { method: "PUT" }));
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, POST, HEAD, OPTIONS");
    expect(await response.text()).toBe("");
  });

  it("continues method lookup across overlapping route declarations", async () => {
    for (const [first, second] of [
      [ParameterGet, StaticPost],
      [StaticPost, ParameterGet],
    ] as const) {
      const app = new Rossa({ Encoding: "none" });
      app.register(first, second);

      const get = await app.test(
        new Request("http://localhost/method-contract/lookup/special"),
      );
      const post = await app.test(
        new Request("http://localhost/method-contract/lookup/special", {
          method: "POST",
        }),
      );
      expect(await get.text()).toBe("parameter-get");
      expect(await post.text()).toBe("static-post");
    }
  });
});
