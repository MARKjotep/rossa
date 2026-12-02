import { afterEach, describe, expect, it } from "bun:test";
import { Methods, Rossa, Websocket, route, wss } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";
import { ManagedLifecycle } from "../../src/core/lifecycle";
import { createConnection } from "node:net";

const servers: Bun.Server<any>[] = [];
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const socket of sockets.splice(0)) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close();
    }
  }
  for (const server of servers.splice(0)) await server.stop(true);
});

@route("/managed")
class ManagedController extends Methods {
  async get({ res }: ctx): Promise<Response> {
    return res.text("ok");
  }
}

@route("/hold")
class HeldController extends Methods {
  static entered: (() => void) | undefined;
  static finish: () => void = () => {};

  async get({ res }: ctx): Promise<Response> {
    HeldController.entered?.();
    await new Promise<void>((resolve) => (HeldController.finish = resolve));
    return res.text("finished");
  }
}

@route("/events")
class EventController extends Methods {
  event({ res }: ctx): Response {
    return res.event.readableStream(
      (controller) => controller.enqueue("data: tick\n\n"),
      () => { EventController.cancelled = true; },
    );
  }
  static cancelled = false;
}

@route("/custom-stream")
class CustomStreamController extends Methods {
  static cancelled = false;
  static declaredLength: string | null = null;
  get(): Response {
    const response = new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode("x")); },
      cancel() { CustomStreamController.cancelled = true; },
    }), { headers: { "Content-Length": "100", "Content-Type": "text/plain" } });
    CustomStreamController.declaredLength = response.headers.get("content-length");
    return response;
  }
}

const bufferedPayload = "z".repeat(16 * 1024 * 1024);
@route("/large-buffer")
class LargeBufferedController extends Methods {
  get({ res }: ctx): Response { return res.text(bufferedPayload); }
}

@wss("/managed-ws")
class ManagedSocket extends Websocket {}

async function start(app: Rossa) {
  const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
  servers.push(server);
  return server;
}

function waitForClose(socket: WebSocket): Promise<void> {
  if (socket.readyState === WebSocket.CLOSED) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WebSocket close timeout")), 500);
    socket.addEventListener("close", () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

describe("managed service lifecycle", () => {
  it("reports readiness only after serving and applies explicit checks", async () => {
    const app = new Rossa({ Encoding: "none" });
    let dependencyReady = false;
    app.lifecycle.registerReadinessCheck(() => dependencyReady);
    expect(app.lifecycle.state).toBe("starting");
    expect(app.lifecycle.isReady()).toBe(false);
    await start(app);
    expect(app.lifecycle.state).toBe("ready");
    expect(app.lifecycle.isReady()).toBe(false);
    dependencyReady = true;
    expect(app.lifecycle.isReady()).toBe(true);
    await app.lifecycle.shutdown({ timeoutMs: 100 });
    expect(app.lifecycle.isReady()).toBe(false);
    expect(app.lifecycle.state).toBe("stopped");
  });

  it("cleans up a bound listener when the ready callback fails", async () => {
    const app = new Rossa({ Encoding: "none" });
    let port = 0;
    expect(() => app.serve({
      hostname: "127.0.0.1",
      port: 0,
      fn: (boundPort) => {
        port = boundPort;
        throw new Error("setup failed");
      },
    })).toThrow("setup failed");
    expect(port).toBeGreaterThan(0);
    expect(app.lifecycle.state).toBe("stopped");
    await Bun.sleep(10);
    await expect(fetch(`http://127.0.0.1:${port}`)).rejects.toThrow();
  });

  it("drains accepted HTTP work and shares one concurrent shutdown", async () => {
    HeldController.entered = undefined;
    HeldController.finish = () => {};
    const app = new Rossa({ Encoding: "none" });
    app.register(HeldController);
    const server = await start(app);
    let entered!: () => void;
    const requestEntered = new Promise<void>((resolve) => (entered = resolve));
    HeldController.entered = entered;
    const responsePromise = fetch(`http://127.0.0.1:${server.port}/hold`);
    await requestEntered;

    const first = app.lifecycle.shutdown({ timeoutMs: 500 });
    const second = app.lifecycle.shutdown({ timeoutMs: 1 });
    expect(second).toBe(first);
    expect(app.lifecycle.state).toBe("draining");
    HeldController.finish();
    const response = await responsePromise;
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("content-length")).toBe("8");
    expect(await response.text()).toBe("finished");
    await first;
    expect(app.lifecycle.state).toBe("stopped");
  });

  it("waits for the graceful server stop after work is released", async () => {
    const lifecycle = new ManagedLifecycle();
    let finishStop!: () => void;
    const stop = new Promise<void>((resolve) => { finishStop = resolve; });
    lifecycle.start({ stop: () => stop } as unknown as Bun.Server<any>);
    const lease = lifecycle.trackWork();
    const shutdown = lifecycle.shutdown({ timeoutMs: 500 });
    lease.release();
    await Bun.sleep(10);
    expect(lifecycle.state).toBe("draining");
    finishStop();
    await shutdown;
    expect(lifecycle.state).toBe("stopped");
  });

  it("waits for a paused client to receive a buffered response", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(LargeBufferedController);
    const server = await start(app);
    const socket = createConnection({ host: "127.0.0.1", port: server.port! });
    const chunks: Buffer[] = [];
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once("error", reject);
        socket.once("connect", () => {
          socket.write("GET /large-buffer HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n");
        });
        socket.once("data", (chunk: Buffer) => {
          chunks.push(chunk);
          socket.pause();
          resolve();
        });
      });

      const shutdown = app.lifecycle.shutdown({ timeoutMs: 5_000 });
      await Bun.sleep(30);
      expect(app.lifecycle.state).toBe("draining");
      const ended = new Promise<void>((resolve, reject) => {
        socket.on("data", (chunk: Buffer) => chunks.push(chunk));
        socket.once("end", resolve);
        socket.once("error", reject);
      });
      socket.resume();
      await ended;
      await shutdown;
      const received = Buffer.concat(chunks);
      const headerEnd = received.indexOf("\r\n\r\n");
      expect(headerEnd).toBeGreaterThan(0);
      const headers = received.subarray(0, headerEnd).toString();
      expect(headers).toContain("200 OK");
      expect(headers.toLowerCase()).toContain(`content-length: ${bufferedPayload.length}`);
      const body = received.subarray(headerEnd + 4);
      expect(body.length).toBe(bufferedPayload.length);
      expect(body.equals(Buffer.from(bufferedPayload))).toBe(true);
      expect(app.lifecycle.state).toBe("stopped");
    } finally {
      socket.destroy();
    }
  }, 10_000);

  it("cancels a custom stream even when it declares a content length", async () => {
    CustomStreamController.cancelled = false;
    const app = new Rossa({ Encoding: "none" });
    app.register(CustomStreamController);
    const server = await start(app);
    const response = await fetch(`http://127.0.0.1:${server.port}/custom-stream`);
    expect(CustomStreamController.declaredLength).toBe("100");
    expect((await response.body!.getReader().read()).done).toBe(false);
    await app.lifecycle.shutdown({ timeoutMs: 30 });
    expect(CustomStreamController.cancelled).toBe(true);
  });

  it("cancels held SSE at the shutdown deadline", async () => {
    EventController.cancelled = false;
    const app = new Rossa({ Encoding: "none" });
    app.register(EventController);
    const server = await start(app);
    const response = await fetch(`http://127.0.0.1:${server.port}/events`, {
      headers: { accept: "text/event-stream" },
    });
    const reader = response.body!.getReader();
    expect((await reader.read()).done).toBe(false);
    const started = Date.now();
    await app.lifecycle.shutdown({ timeoutMs: 30 });
    expect(Date.now() - started).toBeLessThan(500);
    expect(EventController.cancelled).toBe(true);
    expect(app.lifecycle.state).toBe("stopped");
  });

  it("forces held WebSockets closed at the deadline and can restart cleanly", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(ManagedSocket);
    for (let iteration = 0; iteration < 2; iteration += 1) {
      const server = await start(app);
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}/managed-ws`);
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("WebSocket open timeout")), 1_000);
        socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
        socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("WebSocket open failed")); }, { once: true });
      });
      const started = Date.now();
      await app.lifecycle.shutdown({ timeoutMs: 30 });
      expect(Date.now() - started).toBeLessThan(500);
      await waitForClose(socket);
      expect(socket.readyState).toBe(WebSocket.CLOSED);
      expect(app.lifecycle.state).toBe("stopped");
    }
  });
});
