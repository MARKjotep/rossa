import { createGuard } from "../../src/guard/@/portable.guard";
import { describe, expect, test } from "bun:test";
import { createWorker, workerAssets } from "../../src/cloudflare";

const execution = {};
describe("worker assets guard", () => {
  test("uses invocation binding after authentication and respects the prefix", async () => {
    let calls = 0;
    const worker = createWorker<{ ASSETS: { fetch(request: Request): Promise<Response> } }>(app => {
        app.use(workerAssets<{ ASSETS: { fetch(request: Request): Promise<Response> } }>({ prefix: "/private", binding: env => env.ASSETS }));
    app.use(createGuard(async (ctx, next) => ctx.req.request.headers.has("authorization") ? next() : new Response("denied", { status: 403 }))());
    });
    const env = { ASSETS: { async fetch(request: Request) { calls++; return new Response(request.method, { headers: { etag: '"a"' } }); } } };
    const get = (path: string, headers = {}) => worker.fetch(new Request(`https://example.com${path}`, { headers }), env, execution);
    expect((await get("/private/a")).status).toBe(403);
    expect(calls).toBe(0);
    const response = await get("/private/a", { authorization: "yes" });
    expect(await response.text()).toBe("GET");
    expect(response.headers.get("etag")).toBe('"a"');
    expect((await get("/private-other", { authorization: "yes" })).status).toBe(404);
    expect(calls).toBe(1);
  });
  test("can continue after an asset 404", async () => {
    const worker = createWorker<{ ASSETS: { fetch(request: Request): Promise<Response> } }>(app => {
      app.use(workerAssets<{ ASSETS: { fetch(request: Request): Promise<Response> } }>({ prefix: "/files", binding: env => env.ASSETS, missing: "next" }));
    });
    const response = await worker.fetch(new Request("https://example.com/files/missing"), { ASSETS: { async fetch() { return new Response("missing", { status: 404 }); } } }, execution);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toBe("missing");
  });
});
