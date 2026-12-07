import { describe, expect, test } from "bun:test";
import { Methods, route, PortableRouterManager } from "../../src/router/portable";
import { RouterManager } from "../../src/router/router.main";
import { Methods as NativeMethods } from "../../src/router";
import { createPlugin, PluginManager } from "../../src/plugins/portable";

class TestRouter extends PortableRouterManager {
  find(method: "GET" | "HEAD", path: string) { return this.match(method, path); }
  policy(path: string) { return this.inspectHttpPath(path); }
}

@route("/items/:id")
class Item extends Methods { get() { return new Response("ok"); } }

@route("/items/fixed")
class Fixed extends Methods { get() { return new Response("fixed"); } }

describe("portable routing", () => {
  test("shares controller identity and preserves matching order and raw parameters", () => {
    expect(NativeMethods).toBe(Methods);
    const portable = new TestRouter();
    portable.register(Item, Fixed);
    const native = new RouterManager();
    native.register(Item);
    expect(portable.find("GET", "/items/fixed").controller).toBe(Item);
    expect(portable.find("GET", "/items/a%2Fb").params.id).toBe("a%2Fb");
    expect(portable.policy("/items/a")?.methods).toContain("HEAD");
    expect(() => portable.register(Item)).toThrow();
    expect(native.httpRoutes[0]?.controller).toBe(Item);
  });
  test("orders plugins and cleans up after partial initialization", async () => {
    const events: string[] = [];
    const manager = new PluginManager();
    manager.register(createPlugin(() => { events.push("dependent"); throw Error("fail"); }, { id: "dependent", dependencies: ["first"] })(), createPlugin(() => { events.push("first"); return () => { events.push("cleanup"); }; }, { id: "first" })());
    await expect(manager.initialize(manager.order(), { registerController() {}, useGuard() {} })).rejects.toThrow("fail");
    await manager.cleanup();
    expect(events).toEqual(["first", "dependent", "cleanup"]);
  });
});
