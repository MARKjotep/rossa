import { describe, expect, it } from "bun:test";
import { Rossa, WSSMAN, Websocket, wss } from "../../src/index";
import { getFreePort } from "../helpers";

const disconnectTopic = `test:wss-disconnect-storm:${crypto.randomUUID()}`;
const openedConnectionIds: string[] = [];

@wss("/disconnect-storm")
class DisconnectStormSocket extends Websocket {
  override open() {
    openedConnectionIds.push(this.manager.id);
    this.manager.subscribe(disconnectTopic);
  }
}

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (socket.readyState === WebSocket.OPEN) return resolve();
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener(
      "error",
      () => reject(new Error("WebSocket connection failed")),
      { once: true },
    );
  });
}

function waitForClose(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (socket.readyState === WebSocket.CLOSED) return resolve();
    const timeout = setTimeout(
      () => reject(new Error("Timed out waiting for WebSocket close")),
      3_000,
    );
    socket.addEventListener(
      "close",
      () => {
        clearTimeout(timeout);
        resolve();
      },
      { once: true },
    );
  });
}

async function waitFor(check: () => boolean): Promise<void> {
  const deadline = Date.now() + 3_000;
  while (!check()) {
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for WSS disconnect cleanup");
    }
    await Bun.sleep(5);
  }
}

describe("WSS disconnect storm", () => {
  it("cleans all topic membership and connections after a concurrent close burst", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(DisconnectStormSocket);
    let server: ReturnType<typeof app.serve> | undefined;
    const sockets: WebSocket[] = [];
    openedConnectionIds.length = 0;

    try {
      server = app.serve({
        hostname: "127.0.0.1",
        port: await getFreePort(),
      });
      const socketCount = 24;
      for (let i = 0; i < socketCount; i++) {
        const socket = new WebSocket(
          `ws://127.0.0.1:${server.port}/disconnect-storm`,
        );
        sockets.push(socket);
      }

      await Promise.all(sockets.map(waitForOpen));
      await waitFor(() => WSSMAN.members(disconnectTopic).length === socketCount);
      expect(openedConnectionIds).toHaveLength(socketCount);

      const allClosed = Promise.all(sockets.map(waitForClose));
      for (const socket of sockets) socket.close();
      await allClosed;
      await waitFor(
        () =>
          WSSMAN.members(disconnectTopic).length === 0 &&
          openedConnectionIds.every(
            (id) => !(WSSMAN as any).connections.has(id),
          ),
      );

      expect(WSSMAN.members(disconnectTopic)).toEqual([]);
      for (const id of openedConnectionIds) {
        expect((WSSMAN as any).connections.has(id)).toBe(false);
      }
    } finally {
      for (const socket of sockets) {
        if (
          socket.readyState === WebSocket.CONNECTING ||
          socket.readyState === WebSocket.OPEN
        ) {
          try {
            socket.close();
          } catch {
            // Server shutdown below is the final cleanup path for a socket
            // whose handshake is still in progress.
          }
        }
      }
      if (server) await server.stop(true);
      await Promise.allSettled(sockets.map(waitForClose));
      openedConnectionIds.length = 0;
    }
  });
});
