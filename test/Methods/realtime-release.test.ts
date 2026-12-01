import { afterEach, describe, expect, it } from "bun:test";
import { createGuard } from "../../src/guard/@/base.guard";
import { use } from "../../src/guard/@/@.guard";
import { Methods, Rossa, Websocket, route, wss } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import type { wssMessage } from "../../src/wss/config.wss";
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

type SocketUser = { id: string; rooms: string[] };

const authorizeUser = createGuard<void>(async (request: ctx, next) => {
  const id = request.req.headers.get("x-user-id");
  if (!id) return request.res.error(401, "Unauthorized");
  request.data.user = {
    id,
    rooms: id === "allowed-user" ? ["release-room"] : [],
  } satisfies SocketUser;
  return next();
})();

const releaseRoom = `test:realtime-release:${crypto.randomUUID()}`;

@wss("/release-room")
@use(authorizeUser)
class ReleaseRoomSocket extends Websocket<{}, SocketUser> {
  override message({ json }: wssMessage) {
    if (json.action !== "subscribe") return;
    if (!this.user.rooms.includes("release-room")) {
      this.send = JSON.stringify({ type: "denied" });
      return;
    }
    this.manager.subscribe(releaseRoom);
    this.send = JSON.stringify({ type: "subscribed" });
  }
}

@route("/release-events")
class ReleaseEventsController extends Methods {
  static cancelled = false;
  static pushes = 0;

  event({ res }: ctx): Response {
    return res.event.eStream(
      () => {
        ReleaseEventsController.pushes += 1;
        return { event: "tick", data: { count: ReleaseEventsController.pushes } };
      },
      {
        interval: 1_000,
        onCancel: () => {
          ReleaseEventsController.cancelled = true;
        },
      },
    );
  }
}

async function start(app: Rossa) {
  const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
  servers.push(server);
  return server;
}

function openSocket(port: number, userId: string): WebSocket {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/release-room`, {
    headers: { "x-user-id": userId },
  } as any);
  sockets.push(socket);
  return socket;
}

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WebSocket open timeout")), 2_000);
    socket.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("WebSocket handshake failed"));
    }, { once: true });
  });
}

function nextJson(socket: WebSocket): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WebSocket frame timeout")), 2_000);
    socket.addEventListener("message", (event) => {
      clearTimeout(timer);
      resolve(JSON.parse(String(event.data)));
    }, { once: true });
  });
}

describe("realtime release qualification", () => {
  it("rejects application-level room subscriptions for unauthorized identities", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(ReleaseRoomSocket);
    const server = await start(app);

    const denied = openSocket(server.port!, "other-user");
    await waitForOpen(denied);
    const deniedFrame = nextJson(denied);
    denied.send(JSON.stringify({ action: "subscribe" }));
    await expect(deniedFrame).resolves.toEqual({ type: "denied" });

    const allowed = openSocket(server.port!, "allowed-user");
    await waitForOpen(allowed);
    const allowedFrame = nextJson(allowed);
    allowed.send(JSON.stringify({ action: "subscribe" }));
    await expect(allowedFrame).resolves.toEqual({ type: "subscribed" });
  });

  it("cancels the SSE producer and runs its cleanup when the reader disconnects", async () => {
    ReleaseEventsController.cancelled = false;
    ReleaseEventsController.pushes = 0;
    const app = new Rossa({ Encoding: "none" });
    app.register(ReleaseEventsController);
    const server = await start(app);

    const abortController = new AbortController();
    const response = await fetch(`http://127.0.0.1:${server.port}/release-events`, {
      headers: { accept: "text/event-stream" },
      signal: abortController.signal,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('event: tick\ndata: {"count":1}');

    abortController.abort();
    const cancelDeadline = Date.now() + 1_000;
    while (!ReleaseEventsController.cancelled && Date.now() < cancelDeadline) {
      await Bun.sleep(10);
    }
    expect(ReleaseEventsController.cancelled).toBe(true);
    await Bun.sleep(1_100);
    expect(ReleaseEventsController.pushes).toBe(1);
  });
});
