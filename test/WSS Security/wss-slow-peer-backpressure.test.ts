import { expect, it } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { connect, type Socket } from "node:net";
import { Rossa, Websocket, wss } from "../../src/index";

const TIMEOUT_MS = 3_000;

function deadline<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out: ${label}`)), TIMEOUT_MS);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

function isValidUpgradeResponse(response: string, expectedAccept: string): boolean {
  const headerEnd = response.indexOf("\r\n\r\n");
  if (headerEnd < 0) return false;

  const lines = response.slice(0, headerEnd).split("\r\n");
  if (!/^HTTP\/1\.1 101(?:\s|$)/.test(lines[0] ?? "")) return false;

  const fields = new Map<string, string[]>();
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(":");
    if (colon <= 0) return false;
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    fields.set(name, [...(fields.get(name) ?? []), value]);
  }

  const acceptValues = fields.get("sec-websocket-accept") ?? [];
  const upgradeValues = fields.get("upgrade") ?? [];
  const connectionTokens = (fields.get("connection") ?? [])
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toLowerCase());
  return (
    acceptValues.length === 1 &&
    acceptValues[0] === expectedAccept &&
    upgradeValues.some((value) => value.toLowerCase() === "websocket") &&
    connectionTokens.includes("upgrade")
  );
}

it("observes Bun send backpressure against a non-reading loopback peer", async () => {
  const path = `/slow-peer-${crypto.randomUUID()}`;
  let resolveOpen!: (socket: Websocket) => void;
  const opened = new Promise<Websocket>((resolve) => { resolveOpen = resolve; });
  @wss(path)
  class SlowPeerSocket extends Websocket {
    override open() { resolveOpen(this); }
  }

  const app = new Rossa({ Encoding: "none" });
  app.registerWSS(SlowPeerSocket);
  const server = app.serve(
    { hostname: "127.0.0.1", port: 0 },
    { backpressureLimit: 32 * 1024, closeOnBackpressureLimit: false },
  );
  let peer: Socket | undefined;
  try {
    const key = randomBytes(16).toString("base64");
    const expectedAccept = createHash("sha1")
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest("base64");
    peer = connect(server.port!, "127.0.0.1");
    const socket = peer;
    const handshake = new Promise<void>((resolve, reject) => {
      let headers = "";
      socket.on("error", reject);
      socket.once("connect", () => socket.write(
        `GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:${server.port}\r\n` +
        `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\n` +
        "Sec-WebSocket-Version: 13\r\n\r\n",
      ));
      socket.on("data", (chunk) => {
        headers += chunk.toString("latin1");
        if (headers.length > 8192) return reject(new Error("Oversized handshake"));
        if (!headers.includes("\r\n\r\n")) return;
        socket.pause(); // From here the peer never reads WebSocket frames.
        if (!isValidUpgradeResponse(headers, expectedAccept)) {
          return reject(new Error(`Invalid WebSocket handshake: ${headers}`));
        }
        resolve();
      });
    });
    await deadline(handshake, "WebSocket handshake");
    const controller = await deadline(opened, "server open");
    const payload = new Uint8Array(64 * 1024);
    let status = 0;
    let attempts = 0;
    // At most 16 MiB is offered; stop immediately on Bun's real backpressure signal.
    while (attempts < 256 && status !== -1) {
      status = controller.ws.send(payload);
      attempts++;
    }
    expect(status).toBe(-1);
    expect(controller.ws.getBufferedAmount()).toBeGreaterThan(0);
  } finally {
    peer?.destroy();
    await server.stop(true);
  }
}, 5_000);
