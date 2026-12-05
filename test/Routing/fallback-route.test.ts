import { describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createGuard, Methods, operation, Rossa, route, staticFiles, use } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const order: string[] = [];
const trace = (name: string) => createGuard(async (_context, next) => {
  order.push(name);
  return await next();
})();

@use(trace("class"))
class DocumentFallback extends Methods {
  @use(trace("get"))
  get({ req }: ctx): Response {
    return new Response(`<main>Not found: ${req.url.pathname}</main>`, {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8", "X-Fallback": "yes" },
    });
  }

}

@route("/existing")
class ExistingPage extends Methods {
  get({ res }: ctx): Response { return res.text("concrete"); }
}

class MissingGetFallback extends Methods {}

class OperationFallback extends Methods {
  @operation({ operationId: "invalidFallbackOperation", responses: { "200": { description: "ok" } }, security: [] })
  get(): Response { return new Response("invalid"); }
}

describe("document fallback routes", () => {
  it("handles deep GET paths inside the base path after concrete routes", async () => {
    const app = new Rossa({ basePath: "/docs", Encoding: "none" });
    app.register(ExistingPage);
    app.registerFallback(DocumentFallback);
    expect(app.getPaths()).toEqual(["/docs/existing"]);
    const deep = await app.test(new Request("http://localhost/docs/a/b/c/d/e"));
    expect(deep.status).toBe(404);
    expect(await deep.text()).toBe("<main>Not found: /docs/a/b/c/d/e</main>");
    expect(deep.headers.get("x-fallback")).toBe("yes");
    expect(order).toEqual(["class", "get"]);
    order.length = 0;

    const concrete = await app.test(new Request("http://localhost/docs/existing"));
    expect(await concrete.text()).toBe("concrete");
    const outside = await app.test(new Request("http://localhost/docs-other/missing"));
    expect(outside.status).toBe(404);
  });

  it("keeps fallback out of path matching, synthesizes bodyless HEAD and rejects invalid registration", async () => {
    const app = new Rossa({ basePath: "/docs", Encoding: "none" });
    app.registerFallback(DocumentFallback);
    const head = await app.test(new Request("http://localhost/docs/a/b/c/d/e", { method: "HEAD" }));
    expect(head.status).toBe(404);
    expect(head.headers.get("x-fallback")).toBe("yes");
    expect(await head.text()).toBe("");
    expect(() => app.registerFallback(DocumentFallback)).toThrow("already registered");
    expect(() => new Rossa().registerFallback(MissingGetFallback)).toThrow("must define get");
    expect(() => new Rossa().registerFallback(OperationFallback)).toThrow("not supported on fallback");
  });

  it("lets a matching static file take precedence over the document fallback", async () => {
    const root = await mkdtemp(join(tmpdir(), "rossa-fallback-static-"));
    try {
      await writeFile(join(root, "page.html"), "static document");
      const app = new Rossa({ basePath: "/docs", Encoding: "none" });
      app.use(staticFiles({ prefix: "/docs/assets", root }));
      app.registerFallback(DocumentFallback);
      const response = await app.test(new Request("http://localhost/docs/assets/page.html"));
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("static document");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
