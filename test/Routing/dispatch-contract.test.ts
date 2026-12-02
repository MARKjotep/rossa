import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route, use, createGuard } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

const markerGuard = createGuard<void>(async (context, next) => {
  context.data.routeGuard = "ran";
  return await next();
})();

@route("/dispatch/items/:id")
@use(markerGuard)
class ParameterItems extends Methods {
  get({ params, data, res }: ctx): Response {
    return res.json({ route: "parameter", id: params.id, guard: data.routeGuard });
  }
}

@route("/dispatch/items/special")
@use(markerGuard)
class StaticItem extends Methods {
  get({ data, res }: ctx): Response {
    return res.json({ route: "static", guard: data.routeGuard });
  }
}

@route("/dispatch/method/:id")
class ParameterRead extends Methods {
  get({ res }: ctx): Response {
    return res.text("parameter-get");
  }
}

@route("/dispatch/method/special")
class StaticWrite extends Methods {
  post({ res }: ctx): Response {
    return res.text("static-post");
  }
}

@route("/dispatch/duplicate")
class DuplicateOne extends Methods {}

@route("/dispatch/duplicate")
class DuplicateTwo extends Methods {}

@route("/dispatch/normalize/:value")
class Normalize extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ value: params.value });
  }
}

@route("/dispatch/wire")
class WireResponse extends Methods {
  get({ res }: ctx): Response {
    return res.text("head-body-is-suppressed");
  }

  head({ res }: ctx): Response {
    return res.header({ "X-Dispatch-Head": "explicit" }).text("suppressed");
  }

  post({ res }: ctx): Response {
    return res.null(204);
  }

  put({ res }: ctx): Response {
    return res.header({ ETag: '"wire-v1"' }).null(304);
  }
}

describe("HTTP dispatch contract", () => {
  it("keeps first-registration precedence for static/parameter overlaps in either direction", async () => {
    for (const [first, second, expected] of [
      [ParameterItems, StaticItem, "parameter"],
      [StaticItem, ParameterItems, "static"],
    ] as const) {
      const app = new Rossa({ Encoding: "none" });
      app.register(first, second);
      const response = await app.test(
        new Request("http://localhost/dispatch/items/special"),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ route: expected, guard: "ran" });
    }
  });

  it("continues past a matching path when that route has no requested method", async () => {
    for (const [first, second] of [
      [ParameterRead, StaticWrite],
      [StaticWrite, ParameterRead],
    ] as const) {
      const app = new Rossa({ Encoding: "none" });
      app.register(first, second);
      const get = await app.test(
        new Request("http://localhost/dispatch/method/special"),
      );
      const post = await app.test(
        new Request("http://localhost/dispatch/method/special", { method: "POST" }),
      );
      expect(await get.text()).toBe("parameter-get");
      expect(await post.text()).toBe("static-post");
    }
  });

  it("rejects duplicate literal registration regardless of registration direction", () => {
    for (const [first, second] of [
      [DuplicateOne, DuplicateTwo],
      [DuplicateTwo, DuplicateOne],
    ] as const) {
      const app = new Rossa();
      expect(() => app.register(first, second)).toThrow("route collision detected");
    }
  });

  it("preserves current trailing-slash and encoded-parameter matching", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(Normalize);
    for (const path of ["/dispatch/normalize/a%2Fb", "/dispatch/normalize/a%2Fb/"]) {
      const response = await app.test(new Request(`http://localhost${path}`));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ value: "a%2Fb" });
    }
    const doubledSlash = await app.test(
      new Request("http://localhost/dispatch//normalize/a"),
    );
    expect(doubledSlash.status).toBe(404);
  });

  it("serves explicit HEAD and bodyless statuses over a real listener", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(WireResponse);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    try {
      const head = await fetch(`http://127.0.0.1:${server.port}/dispatch/wire`, {
        method: "HEAD",
      });
      expect(head.status).toBe(200);
      expect(head.headers.get("x-dispatch-head")).toBe("explicit");
      expect(await head.text()).toBe("");

      const noContent = await fetch(`http://127.0.0.1:${server.port}/dispatch/wire`, {
        method: "POST",
      });
      expect(noContent.status).toBe(204);
      expect(await noContent.text()).toBe("");

      const notModified = await fetch(`http://127.0.0.1:${server.port}/dispatch/wire`, {
        method: "PUT",
      });
      expect(notModified.status).toBe(304);
      expect(notModified.headers.get("etag")).toBe('"wire-v1"');
      expect(await notModified.text()).toBe("");
    } finally {
      await server.stop(true);
    }
  });

  it("keeps inherited OPTIONS and Allow scoped to a matched route", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(WireResponse);
    const allowed = await app.test(
      new Request("http://localhost/dispatch/wire", { method: "OPTIONS" }),
    );
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get("allow")).toBe("GET, POST, PUT, HEAD, OPTIONS");
    const missing = await app.test(
      new Request("http://localhost/no-route", { method: "OPTIONS" }),
    );
    expect(missing.status).toBe(404);
  });
});
