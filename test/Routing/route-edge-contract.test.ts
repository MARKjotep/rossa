import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

@route("/edge/nested/:first/:second")
class NestedRoute extends Methods {
  get({ params, res }: ctx): Response {
    return res.json(params);
  }
}

@route("/edge/value/:value")
class ValueRoute extends Methods {
  get({ params, res }: ctx): Response {
    return res.json(params);
  }
}

@route("/edge/search/:value")
class QueryRoute extends Methods {
  get({ params, req, res }: ctx): Response {
    return res.json({ value: params.value, query: req.query });
  }
}

describe("HTTP route path edge contract", () => {
  it("matches nested paths, preserves raw encoded values, and allows a trailing slash", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(NestedRoute);

    const cases = [
      { path: "/edge/nested/one/two", status: 200, params: { first: "one", second: "two" } },
      { path: "/edge/nested/one/two/", status: 200, params: { first: "one", second: "two" } },
      { path: "/edge/nested/%E2%9C%93/%E4%BE%8B", status: 200, params: { first: "%E2%9C%93", second: "%E4%BE%8B" } },
    ] as const;

    for (const { path, status, params } of cases) {
      const response = await app.test(new Request(`http://localhost${path}`));
      expect(response.status, path).toBe(status);
      expect(await response.json(), path).toEqual(params);
    }
  });

  it("captures encoded separators and malformed percent sequences without decoding", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ValueRoute);

    const cases = [
      { path: "/edge/value/a%2Fb", status: 200, value: "a%2Fb" },
      { path: "/edge/value/a%5Cb", status: 200, value: "a%5Cb" },
      { path: "/edge/value/bad%", status: 200, value: "bad%" },
      { path: "/edge/value/bad%ZZ", status: 200, value: "bad%ZZ" },
    ] as const;

    for (const { path, status, value } of cases) {
      const response = await app.test(new Request(`http://localhost${path}`));
      expect(response.status, path).toBe(status);
      expect(await response.json(), path).toEqual({ value });
    }
  });

  it("does not match empty path parameters or empty nested segments", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ValueRoute, NestedRoute);

    for (const path of ["/edge/value/", "/edge/nested/one//two", "/edge/nested//two"]) {
      const response = await app.test(new Request(`http://localhost${path}`));
      expect(response.status, path).toBe(404);
    }
  });

  it("keeps query strings out of path matching and available through req.query", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(QueryRoute);

    const response = await app.test(
      new Request("http://localhost/edge/search/item-7?term=red+fox&tag=one&tag=two"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      value: "item-7",
      // req.query is the existing last-value-wins object view of URLSearchParams.
      query: { term: "red fox", tag: "two" },
    });
  });
});
