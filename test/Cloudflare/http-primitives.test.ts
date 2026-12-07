import { describe, expect, test } from "bun:test";
import { PortableReq } from "../../src/http/req/portable";
import { PortableRes } from "../../src/http/res/portable";
import { PortableContext } from "../../src/http/ctx/portable";

describe("portable Fetch HTTP primitives", () => {
  test("request parsing and context", async () => {
    const req = new PortableReq(new Request("https://example.test/a/?x=1&x=2&bad=%ZZ", { method: "POST", headers: { "content-type": "application/json", cookie: "a=1; b=two=2" }, body: "{bad" }));
    expect(req.ip).toBeNull();
    expect(req.routePath).toBe("/a");
    expect(req.query).toEqual({ x: "2", bad: "%ZZ" });
    expect(req.cookies.get("b")).toBe("two=2");
    expect(await req.autoBody()).toEqual({ body: "{bad", parsedWith: "text" });
    const res = new PortableRes({}, req);
    expect(new PortableContext(res).req).toBe(req);
    expect(await res.json({ ok: true }).json()).toEqual({ ok: true });
  });
  test("body limits count UTF-8 bytes", async () => {
    const req = new PortableReq(new Request("https://example.test/", { method: "POST", body: "éé" }));
    await expect(req.text({ maxSize: 3 })).rejects.toThrow();
  });
  test("cookies, redirect checks, bytes and streams remain identity", async () => {
    const req = new PortableReq(new Request("https://example.test/", { headers: { "accept-encoding": "gzip" } }));
    const res = new PortableRes({ encoding: "gzip" }, req);
    const out = res.setCookie("a", "1").setCookie("b", "2").text("hello");
    expect(out.headers.getSetCookie()).toHaveLength(2);
    expect(out.headers.get("content-encoding")).toBeNull();
    expect(await out.text()).toBe("hello");
    expect(new PortableRes({}, req).redirect("/%252f%252fevil.test").status).toBe(400);
    const bytes = new Uint8Array([1, 2, 3]);
    expect([...new Uint8Array(await (await new PortableRes({}, req).file(bytes)).arrayBuffer())]).toEqual([1, 2, 3]);
    const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([4])); c.close(); } });
    const response = new PortableRes({}, req).stream(stream);
    expect(response.body).toBe(stream);
  });
});
