import { afterEach, describe, expect, it } from "bun:test";
import { Rossa, Websocket, wss } from "../../src/index";
import type { wssMessage } from "../../src/wss/config.wss";
import { getFreePort } from "../helpers";

const servers: Array<{ stop(closeActiveConnections?: boolean): unknown }> = [];
const sockets: WebSocket[] = [];
const delivered: string[] = [];
const path = `/payload-contract-${crypto.randomUUID()}`;
const topic = `payload-contract-${crypto.randomUUID()}`;

@wss(path)
class PayloadSocket extends Websocket {
  override open() {
    this.manager.setTopicConfig(topic, { maxPayloadSize: 1 });
  }
  override message({ text }: wssMessage) {
    delivered.push(text);
    if (text === "pub") {
      this.send = this.manager.broadcast([topic], "too large")[0]?.status ?? "missing";
    } else {
      this.send = "received";
    }
  }
}

afterEach(async () => {
  for (const socket of sockets) if (socket.readyState < WebSocket.CLOSING) socket.close();
  sockets.length = 0;
  for (const server of servers) await server.stop(true);
  servers.length = 0;
  delivered.length = 0;
});

async function connect(limit?: number) {
  const app = new Rossa({ Encoding: "none" });
  app.registerWSS(PayloadSocket);
  const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() },
    limit === undefined ? {} : { maxPayloadLength: limit });
  servers.push(server);
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}${path}`);
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener("error", () => reject(new Error("WebSocket open failed")), { once: true });
  });
  return socket;
}

function nextMessage(socket: WebSocket): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for message")), 2000);
    socket.addEventListener("message", (event) => { clearTimeout(timer); resolve(String(event.data)); }, { once: true });
  });
}
function nextClose(socket: WebSocket): Promise<number> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for close")), 2000);
    socket.addEventListener("close", (event) => { clearTimeout(timer); resolve(event.code); }, { once: true });
  });
}

describe("inbound payload limit", () => {
  for (const [name, atLimit, aboveLimit] of [
    ["UTF-8 text", "éé", "ééa"],
    ["binary", new Uint8Array([97, 98, 99, 100]), new Uint8Array([97, 98, 99, 100, 101])],
  ] as const) {
    it(`counts bytes for ${name} and closes without delivering an oversized message`, async () => {
      const socket = await connect(4);
      const reply = nextMessage(socket);
      socket.send(atLimit);
      expect(await reply).toBe("received");
      expect(delivered).toHaveLength(1);
      const close = nextClose(socket);
      socket.send(aboveLimit);
      expect(await close).toBe(1009);
      expect(delivered).toHaveLength(1);
    });
  }

  it("keeps the connection open after topic publish oversize", async () => {
    const socket = await connect(4);
    let reply = nextMessage(socket);
    socket.send("pub");
    expect(await reply).toBe("oversize");
    expect(socket.readyState).toBe(WebSocket.OPEN);
    reply = nextMessage(socket);
    socket.send("ok");
    expect(await reply).toBe("received");
  });

  it("keeps the listener default when omitted", async () => {
    const socket = await connect();
    const reply = nextMessage(socket);
    socket.send("x".repeat(65537));
    expect(await reply).toBe("received");
    expect(delivered[0]?.length).toBe(65537);
  });
});
