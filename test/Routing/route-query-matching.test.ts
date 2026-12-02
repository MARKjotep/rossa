import { describe, expect, it } from "bun:test";
import { RouterManager } from "../../src/router/router.main";
import { Methods } from "../../src/router/methods.router";
import { route, wss } from "../../src/router/@";
import { Websocket } from "../../src/wss/websocket.wss";

class QueryRouter extends RouterManager {
  matchHttp(url: string) { return this.match("GET", url); }
  matchSocket(url: string) { return this.matchWSS(url); }
}

@route("/items/:id")
class ItemRoute extends Methods {
  get() { return new Response("ok"); }
}

@wss("/socket/:id")
class SocketRoute extends Websocket {
  override message() {}
}

describe("route matching with query strings", () => {
  it("strips query text before HTTP matching and keeps captured params", () => {
    const router = new QueryRouter();
    router.register(ItemRoute);

    const result = router.matchHttp("/items/42?view=full?ignored");
    expect(result.controller).toBe(ItemRoute);
    expect(result.params).toEqual({ id: "42" });
  });

  it("strips query text before WSS matching and keeps captured params", () => {
    const router = new QueryRouter();
    router.registerWSS(SocketRoute);

    const result = router.matchSocket("/socket/room-1?token=secret");
    expect(result.instance).toBe(SocketRoute);
    expect(result.params).toEqual({ id: "room-1" });
  });

  it("preserves paths unchanged when no query delimiter exists", () => {
    const router = new QueryRouter();
    router.register(ItemRoute);
    expect(router.matchHttp("/items/42").params).toEqual({ id: "42" });
  });
});
