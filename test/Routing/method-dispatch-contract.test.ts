import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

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

  it("uses an explicit HEAD handler and has no implicit GET fallback", async () => {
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

    const absent = await app.test(
      new Request("http://localhost/method-contract/no-head", { method: "HEAD" }),
    );
    expect(absent.status).toBe(404);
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
