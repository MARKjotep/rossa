import { expect, test } from "bun:test";
import { Methods, Rossa, route, Websocket, wss } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

@route("/object/:__proto__/:id")
class ProtoParameterController extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({
      entries: Object.entries(params),
      hasOwnCapture: Object.hasOwn(params, "__proto__"),
      ordinaryPrototype: Object.getPrototypeOf(params) === Object.prototype,
    });
  }
}

@wss("/object/:__proto__/:id")
class ProtoParameterSocket extends Websocket {
  override capacityTopics(context: ctx) {
    this.contextData.capture = {
      entries: Object.entries(context.params),
      hasOwnCapture: Object.hasOwn(context.params, "__proto__"),
      ordinaryPrototype: Object.getPrototypeOf(context.params) === Object.prototype,
    };
    return super.capacityTopics(context);
  }

  override open() {
    this.send = JSON.stringify(this.contextData.capture);
  }
}

test("HTTP route captures __proto__ as an enumerable own parameter", async () => {
  const app = new Rossa({ Encoding: "none" });
  app.register(ProtoParameterController);

  const response = await app.test(
    new Request("http://localhost/object/A%2fb/control"),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    entries: [["__proto__", "A%2fb"], ["id", "control"]],
    hasOwnCapture: true,
    ordinaryPrototype: true,
  });
});

test("WebSocket route exposes __proto__ in pre-upgrade parameters", async () => {
  const app = new Rossa({ Encoding: "none" });
  app.registerWSS(ProtoParameterSocket);
  const server = app.serve({ hostname: "127.0.0.1", port: 0, fn() {} });
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/object/A%2fb/control`);

  try {
    const received = await new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WebSocket capture timed out")), 2_000);
      socket.addEventListener("message", event => {
        clearTimeout(timer);
        resolve(JSON.parse(String(event.data)));
      }, { once: true });
      socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("WebSocket capture upgrade failed"));
      }, { once: true });
    });

    expect(received).toEqual({
      entries: [["__proto__", "A%2fb"], ["id", "control"]],
      hasOwnCapture: true,
      ordinaryPrototype: true,
    });
  } finally {
    socket.close();
    await server.stop(true);
  }
});
