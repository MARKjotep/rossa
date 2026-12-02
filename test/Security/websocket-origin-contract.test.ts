import { afterEach, describe, expect, it } from "bun:test";
import { createConnection } from "node:net";
import { createGuard } from "../../src/guard/@/base.guard";
import { Rossa, Websocket, WSSMAN, wss } from "../../src/index";
import { getFreePort } from "../helpers";

const trustedOrigin = "https://app.example.test";
const topic = `test:wss-origin:${crypto.randomUUID()}`;
let opened = 0;

const requireTrustedOrigin = createGuard<void>(async (request, next) => {
  if (request.req.headers.get("origin") !== trustedOrigin) {
    return request.res.error(403, "WebSocket Origin Not Allowed");
  }
  return next();
})();

@wss("/origin-protected")
class OriginProtectedSocket extends Websocket {
  override open() {
    opened += 1;
    this.manager.subscribe(topic);
    this.send = "ready";
  }
}

const servers: Bun.Server<any>[] = [];
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const socket of sockets.splice(0)) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close();
    }
  }
  for (const server of servers.splice(0)) await server.stop(true);
  opened = 0;
});

/** Sends an HTTP upgrade request without relying on a browser's Origin policy. */
function rawUpgradeStatus(port: number, origin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port }, () => {
      const headers = [
        "GET /origin-protected HTTP/1.1",
        `Host: 127.0.0.1:${port}`,
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Key: ${Buffer.from(crypto.randomUUID()).toString("base64")}`,
        "Sec-WebSocket-Version: 13",
      ];
      if (origin !== undefined) headers.push(`Origin: ${origin}`);
      socket.write([...headers, "", ""].join("\r\n"));
    });

    let response = "";
    const timeoutId = setTimeout(() => {
      socket.destroy();
      reject(new Error("Timed out waiting for guarded WebSocket response"));
    }, 2_000);

    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (!response.includes("\r\n\r\n")) return;
      clearTimeout(timeoutId);
      socket.destroy();
      resolve(response.split("\r\n")[0] ?? "");
    });
    socket.on("error", (error) => {
      clearTimeout(timeoutId);
      reject(error);
    });
  });
}

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error("Timed out opening trusted WebSocket")), 2_000);
    socket.addEventListener("open", () => {
      clearTimeout(timeoutId);
      resolve();
    }, { once: true });
    socket.addEventListener("error", () => {
      clearTimeout(timeoutId);
      reject(new Error("Trusted WebSocket handshake failed"));
    }, { once: true });
  });
}

describe("application-mounted WebSocket Origin policy", () => {
  it("rejects hostile and missing Origin before open or topic membership", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.use(requireTrustedOrigin);
    app.registerWSS(OriginProtectedSocket);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    servers.push(server);

    await expect(rawUpgradeStatus(server.port!, "https://attacker.example"))
      .resolves.toContain("403");
    expect(opened).toBe(0);
    expect(WSSMAN.get(topic)).toHaveLength(0);

    await expect(rawUpgradeStatus(server.port!)).resolves.toContain("403");
    expect(opened).toBe(0);
    expect(WSSMAN.get(topic)).toHaveLength(0);

    const trusted = new WebSocket(`ws://127.0.0.1:${server.port}/origin-protected`, {
      headers: { Origin: trustedOrigin },
    } as any);
    sockets.push(trusted);
    await waitForOpen(trusted);
    expect(opened).toBe(1);
    expect(WSSMAN.get(topic)).toHaveLength(1);
  });
});
