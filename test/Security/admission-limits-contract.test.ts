import { afterEach, describe, expect, it } from "bun:test";
import { createConnection } from "node:net";
import { createGuard } from "../../src/guard/@/base.guard";
import { use } from "../../src/guard/@/@.guard";
import { Methods, Rossa, Websocket, route, wss } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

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

async function start(app: Rossa, serverOptions: Record<string, unknown> = {}, wssOptions: Record<string, unknown> = {}) {
  const server = app.serve(
    { hostname: "127.0.0.1", port: await getFreePort(), ...serverOptions } as any,
    wssOptions as any,
  );
  servers.push(server);
  return server;
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

@route("/held")
class HeldController extends Methods {
  static entered = 0;
  static release = deferred();
  async get(): Promise<Response> {
    HeldController.entered += 1;
    await HeldController.release.promise;
    return new Response("done");
  }
}

@route("/stream")
class StreamController extends Methods {
  static cancelled = false;
  get(): Response {
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode("started")); },
      cancel() { StreamController.cancelled = true; },
    }));
  }
}

let socketOpened = 0;
let handshake = deferred();
let handshakeEntered = deferred();
let failHandshake = false;
let handshakeGuardCalls = 0;
const holdHandshake = createGuard<void>(async (_request: ctx, next) => {
  handshakeGuardCalls += 1;
  handshakeEntered.resolve();
  if (failHandshake) {
    failHandshake = false;
    throw new Error("deliberate handshake guard failure");
  }
  await handshake.promise;
  return next();
})();

@wss("/admission-socket")
@use(holdHandshake)
class AdmissionSocket extends Websocket {
  override open() { socketOpened += 1; }
}

class ThrowingErrorHandlerApp extends Rossa {
  protected override errorHandler(): Response {
    throw new Error("deliberate error handler failure");
  }
}

function rawUpgradeResponse(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port }, () => {
      socket.write([
        "GET /admission-socket HTTP/1.1",
        `Host: 127.0.0.1:${port}`,
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Key: ${Buffer.from(crypto.randomUUID()).toString("base64")}`,
        "Sec-WebSocket-Version: 13",
        "", "",
      ].join("\r\n"));
    });
    let data = "";
    const timeout = setTimeout(() => { socket.destroy(); reject(new Error("upgrade response timeout")); }, 2_000);
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      socket.destroy();
      if (error) reject(error);
      else resolve(data);
    };
    socket.on("data", (chunk) => {
      data += chunk.toString();
      if (!data.includes("\r\n\r\n")) return;
      const [headers = "", body = ""] = data.split("\r\n\r\n", 2);
      const contentLength = Number(headers.match(/\r\ncontent-length:\s*(\d+)/i)?.[1] ?? 0);
      if (body.length >= contentLength) finish();
    });
    socket.on("end", () => finish());
    socket.on("error", (error) => finish(error));
  });
}

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("socket open timeout")), 2_000);
    socket.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
    socket.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("socket open failed")); }, { once: true });
  });
}

function waitForClose(socket: WebSocket): Promise<void> {
  if (socket.readyState === WebSocket.CLOSED) return Promise.resolve();
  return new Promise((resolve) => socket.addEventListener("close", () => resolve(), { once: true }));
}

describe("opt-in server admission limits", () => {
  it("validates configured limits and leaves omitted limits unrestricted", async () => {
    const app = new Rossa({ Encoding: "none" });
    for (const invalid of [0, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => app.serve({ maxConcurrentRequests: invalid } as any)).toThrow(RangeError);
      expect(() => app.serve({}, { maxConnections: invalid } as any)).toThrow(RangeError);
    }

    const plain = new Rossa({ Encoding: "none" });
    plain.register(HeldController);
    HeldController.entered = 0;
    HeldController.release = deferred();
    const server = await start(plain);
    const first = fetch(`http://127.0.0.1:${server.port}/held`);
    while (HeldController.entered === 0) await Bun.sleep(5);
    const second = fetch(`http://127.0.0.1:${server.port}/held`);
    await Bun.sleep(20);
    expect(HeldController.entered).toBe(2);
    HeldController.release.resolve();
    await Promise.all([first, second]);
  });

  it("caps HTTP work before guards and releases slots after responses and stream cancellation", async () => {
    const app = new Rossa({ Encoding: "none" });
    const fileServer = app.fileServer;
    const isFile = fileServer.isFile;
    let detectorReads = 0;
    Object.defineProperty(fileServer, "isFile", {
      get() {
        detectorReads += 1;
        return isFile;
      },
    });
    let guardCalls = 0;
    app.use(createGuard<void>(async (_request, next) => {
      guardCalls += 1;
      return next();
    })());
    app.register(HeldController, StreamController);
    HeldController.entered = 0;
    HeldController.release = deferred();
    StreamController.cancelled = false;
    const server = await start(app, { maxConcurrentRequests: 1 });

    const held = fetch(`http://127.0.0.1:${server.port}/held`);
    while (HeldController.entered === 0) await Bun.sleep(5);
    const rejected = await fetch(`http://127.0.0.1:${server.port}/held`);
    expect(rejected.status).toBe(503);
    expect(HeldController.entered).toBe(1);
    expect(guardCalls).toBe(1);
    expect(detectorReads).toBe(1);
    HeldController.release.resolve();
    expect((await held).status).toBe(200);

    const abort = new AbortController();
    const streaming = await fetch(`http://127.0.0.1:${server.port}/stream`, { signal: abort.signal });
    expect(streaming.status).toBe(200);
    await streaming.body!.getReader().read();
    const full = await fetch(`http://127.0.0.1:${server.port}/held`);
    expect(full.status).toBe(503);
    abort.abort();
    const cancelDeadline = Date.now() + 1_000;
    while (!StreamController.cancelled && Date.now() < cancelDeadline) await Bun.sleep(5);
    expect(StreamController.cancelled).toBe(true);
    const recovered = await fetch(`http://127.0.0.1:${server.port}/held`);
    expect(recovered.status).toBe(200);
  });

  it("counts pending WebSocket handshakes and frees capacity on close", async () => {
    socketOpened = 0;
    handshakeGuardCalls = 0;
    handshake = deferred();
    handshakeEntered = deferred();
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(AdmissionSocket);
    const server = await start(app, {}, { maxConnections: 1 });

    const first = new WebSocket(`ws://127.0.0.1:${server.port}/admission-socket`);
    sockets.push(first);
    await handshakeEntered.promise;
    expect(await rawUpgradeResponse(server.port!)).toContain("503");
    expect(handshakeGuardCalls).toBe(1);
    expect(socketOpened).toBe(0);

    handshake.resolve();
    await waitForOpen(first);
    expect(socketOpened).toBe(1);
    const closed = waitForClose(first);
    first.close();
    await closed;

    failHandshake = true;
    expect(await rawUpgradeResponse(server.port!)).toContain("500");
    const replacement = new WebSocket(`ws://127.0.0.1:${server.port}/admission-socket`);
    sockets.push(replacement);
    await waitForOpen(replacement);
    expect(socketOpened).toBe(2);
  });

  it("releases a pending slot when the overridden error handler also throws", async () => {
    socketOpened = 0;
    handshake = deferred();
    handshake.resolve();
    handshakeEntered = deferred();
    const app = new ThrowingErrorHandlerApp({ Encoding: "none" });
    app.registerWSS(AdmissionSocket);
    const server = await start(app, {}, { maxConnections: 1 });

    failHandshake = true;
    const failedResponse = await rawUpgradeResponse(server.port!);
    expect(failedResponse.split("\r\n", 1)[0]).toContain("500");
    expect(failedResponse).not.toContain("deliberate error handler failure");
    expect(failedResponse.split("\r\n\r\n", 2)[1] ?? "").toBe("");

    failHandshake = false;
    const replacement = new WebSocket(
      `ws://127.0.0.1:${server.port}/admission-socket`,
    );
    sockets.push(replacement);
    await waitForOpen(replacement);
    expect(socketOpened).toBe(1);
  });
});
