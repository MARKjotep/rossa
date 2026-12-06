import { describe, expect, it } from "bun:test";
import { createGuard, Rossa, use, Websocket, wss } from "../../src/index";
import { createConnection } from "node:net";
import { ManagedLifecycle } from "../../src/core/lifecycle";

let finishCleanup: (() => void) | undefined;
let cleanupEntered: (() => void) | undefined;
@wss("/drain")
class DrainSocket extends Websocket {
  override async onClose() {
    cleanupEntered?.();
    if (finishCleanup) await new Promise<void>((resolve) => { finishCleanup = resolve; });
  }
}

let guardEntered: (() => void) | undefined;
let resumeGuard: (() => void) | undefined;
const delayedGuard = createGuard<void>(async (_ctx, next) => {
  guardEntered?.();
  await new Promise<void>((resolve) => { resumeGuard = resolve; });
  return next();
})();

@wss("/delayed-drain")
@use(delayedGuard)
class DelayedSocket extends Websocket {}

describe("managed WebSocket drain", () => {
  it("sends 1001 and waits for close cleanup", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(DrainSocket);
    const server = app.serve({ hostname: "127.0.0.1", port: 0 });
    try {
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}/drain`);
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener("open", () => resolve(), { once: true });
        socket.addEventListener("error", () => reject(new Error("open failed")), { once: true });
      });
      const closed = new Promise<CloseEvent>((resolve) => socket.addEventListener("close", resolve, { once: true }));
      const entered = new Promise<void>((resolve) => { cleanupEntered = resolve; });
      finishCleanup = () => {};
      const shutdown = app.lifecycle.shutdown({ timeoutMs: 1000, reason: "maintenance" });
      const event = await closed;
      expect(event.code).toBe(1001);
      expect(event.reason).toBe("maintenance");
      await entered;
      expect(app.lifecycle.state).toBe("draining");
      finishCleanup!();
      await shutdown;
      expect(app.lifecycle.state).toBe("stopped");
    } finally {
      finishCleanup = undefined;
      cleanupEntered = undefined;
      await server.stop(true);
    }
  });

  it("rejects an upgrade delayed until draining has begun", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(DelayedSocket);
    const server = app.serve({ hostname: "127.0.0.1", port: 0 });
    const entered = new Promise<void>((resolve) => { guardEntered = resolve; });
    const client = createConnection({ host: "127.0.0.1", port: server.port! });
    try {
      const response = new Promise<string>((resolve, reject) => {
        let data = "";
        client.on("error", reject);
        client.on("data", (chunk) => {
          data += chunk.toString();
          if (data.includes("\r\n\r\n")) resolve(data);
        });
      });
      await new Promise<void>((resolve, reject) => {
        client.once("error", reject);
        client.once("connect", () => resolve());
      });
      client.write("GET /delayed-drain HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n");
      await entered;
      const shutdown = app.lifecycle.shutdown({ timeoutMs: 1000 });
      expect(app.lifecycle.state).toBe("draining");
      resumeGuard!();
      expect(await response).toMatch(/^HTTP\/1\.1 503 /);
      client.destroy();
      await shutdown;
    } finally {
      resumeGuard?.();
      resumeGuard = undefined;
      guardEntered = undefined;
      client.destroy();
      await server.stop(true);
    }
  });

  it("force-closes an open peer immediately when timeoutMs is zero", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(DrainSocket);
    const server = app.serve({ hostname: "127.0.0.1", port: 0 });
    try {
      const socket = new WebSocket(`ws://127.0.0.1:${server.port}/drain`);
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener("open", () => resolve(), { once: true });
        socket.addEventListener("error", () => reject(new Error("open failed")), { once: true });
      });
      const closed = new Promise<CloseEvent>((resolve) => socket.addEventListener("close", resolve, { once: true }));
      const shutdown = app.lifecycle.shutdown({ timeoutMs: 0 });
      await shutdown;
      expect((await closed).code).toBe(1006);
      expect(app.lifecycle.state).toBe("stopped");
    } finally {
      await server.stop(true);
    }
  });

  it("forces a stuck socket and closes sockets registered during drain", async () => {
    const lifecycle = new ManagedLifecycle();
    let forceStops = 0;
    lifecycle.start({ stop: (force?: boolean) => { if (force) forceStops++; } } as unknown as Bun.Server<any>);
    const pending = lifecycle.trackWork();
    const shutdown = lifecycle.shutdown({ timeoutMs: 30 });
    let code = 0;
    let terminated = false;
    lifecycle.trackSocket({ close: (value) => { code = value!; }, terminate: () => { terminated = true; } }, pending);
    expect(code).toBe(1001);
    await shutdown;
    expect(terminated).toBe(true);
    expect(forceStops).toBe(1);
  });

  it("rejects oversized reasons before draining", async () => {
    const lifecycle = new ManagedLifecycle();
    lifecycle.start({ stop() {} } as unknown as Bun.Server<any>);
    await expect(lifecycle.shutdown({ reason: "é".repeat(62) })).rejects.toThrow(RangeError);
    expect(lifecycle.state).toBe("ready");
    await lifecycle.shutdown({ timeoutMs: 0 });
  });
});
