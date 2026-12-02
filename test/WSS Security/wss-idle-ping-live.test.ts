import { afterEach, describe, expect, it } from "bun:test";
import { Rossa, Websocket, wss } from "../../src/index";
import { getFreePort } from "../helpers";

const idleTimeoutSeconds = 8;
const servers: Array<{ stop: (closeActiveConnections?: boolean) => unknown }> =
  [];
const sockets: WebSocket[] = [];

@wss("/idle-ping-live")
class IdlePingSocket extends Websocket {}

afterEach(async () => {
  for (const socket of sockets) {
    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      socket.close();
    }
  }
  sockets.length = 0;
  for (const server of servers) await server.stop(true);
  servers.length = 0;
});

async function startServer(sendPings: boolean) {
  const app = new Rossa({ Encoding: "none" });
  app.registerWSS(IdlePingSocket);
  const server = app.serve(
    { hostname: "127.0.0.1", port: await getFreePort() },
    { idleTimeout: idleTimeoutSeconds, sendPings },
  );
  servers.push(server);
  return server;
}

function connect(server: { port?: number | undefined }) {
  const port = server.port;
  if (port === undefined) throw new Error("WebSocket server has no bound port");
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/idle-ping-live`,
  );
  sockets.push(socket);
  return new Promise<WebSocket>((resolve, reject) => {
    const timeoutId = setTimeout(
      () => reject(new Error("Timed out waiting for WebSocket open")),
      5_000,
    );
    socket.addEventListener(
      "open",
      () => {
        clearTimeout(timeoutId);
        resolve(socket);
      },
      { once: true },
    );
    socket.addEventListener(
      "error",
      () => {
        clearTimeout(timeoutId);
        reject(new Error("WebSocket connection failed"));
      },
      { once: true },
    );
  });
}

function waitForClose(socket: WebSocket, timeoutMs: number) {
  return new Promise<boolean>((resolve) => {
    if (socket.readyState === WebSocket.CLOSED) {
      resolve(true);
      return;
    }
    const timeoutId = setTimeout(() => resolve(false), timeoutMs);
    socket.addEventListener(
      "close",
      () => {
        clearTimeout(timeoutId);
        resolve(true);
      },
      { once: true },
    );
  });
}

describe("live Bun WebSocket idle and ping behavior", () => {
  it("closes an idle loopback socket when automatic pings are disabled", async () => {
    const server = await startServer(false);
    const socket = await connect(server);
    const openedAt = Date.now();

    // Bun 1.4.5 rounds idleTimeout values 1 through 7 up to 8 seconds.
    // Allow scheduler and CI variance while still keeping this check bounded.
    expect(await waitForClose(socket, 20_000)).toBe(true);
    const elapsedMs = Date.now() - openedAt;
    expect(elapsedMs).toBeGreaterThanOrEqual(4_000);
    expect(elapsedMs).toBeLessThanOrEqual(20_000);
    expect(socket.readyState).toBe(WebSocket.CLOSED);
  }, 30_000);

  it("keeps an otherwise idle socket open when Bun protocol pings are enabled", async () => {
    const server = await startServer(true);
    const socket = await connect(server);
    const applicationMessages: string[] = [];
    socket.addEventListener("message", (event) => {
      applicationMessages.push(String(event.data));
    });

    // Observe beyond two configured idle windows. Bun's WebSocket client
    // handles protocol ping/pong internally, so control frames are not exposed
    // as message events and pong receipt cannot be asserted directly here.
    await Bun.sleep(18_000);
    expect(socket.readyState).toBe(WebSocket.OPEN);
    expect(applicationMessages).toEqual([]);
  }, 25_000);
});
