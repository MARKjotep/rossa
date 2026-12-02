import { afterEach, describe, expect, it } from "bun:test";
import { Rossa } from "../../src/index";
import {
  createGroupChatController,
  type ChatRecord,
  type ChatUser,
  type GroupChatStore,
} from "../../examples/wss/group-chat";
import { getFreePort } from "../helpers";

class MemoryChatStore implements GroupChatStore {
  users = new Map<string, ChatUser>();
  members = new Map<string, Set<string>>();
  messages: ChatRecord[] = [];

  async userFromSession(sessionId: string | undefined) {
    return sessionId ? (this.users.get(sessionId) ?? null) : null;
  }

  async isConversationMember(userId: string, conversationId: string) {
    return this.members.get(conversationId)?.has(userId) ?? false;
  }

  async createMessage(input: Omit<ChatRecord, "id" | "createdAt">) {
    const record: ChatRecord = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    this.messages.push(record);
    return record;
  }
}

const servers: Array<{ stop: (closeActiveConnections?: boolean) => unknown }> = [];
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close();
    }
  }
  sockets.length = 0;
  for (const server of servers) await server.stop(true);
  servers.length = 0;
});

async function startChatServer(store: GroupChatStore) {
  const app = new Rossa({ Encoding: "none" });
  app.registerWSS(createGroupChatController(store));
  const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
  servers.push(server);
  return server;
}

async function connect(port: number): Promise<WebSocket> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/chat`, {
    headers: { Cookie: "session=alice-session" },
  } as any);
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error("Timed out opening chat socket")), 2_000);
    socket.addEventListener("open", () => {
      clearTimeout(timeoutId);
      resolve();
    }, { once: true });
    socket.addEventListener("error", () => {
      clearTimeout(timeoutId);
      reject(new Error("Chat WebSocket handshake failed"));
    }, { once: true });
  });
  return socket;
}

function nextJson(socket: WebSocket): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error("Timed out waiting for chat event")), 2_000);
    socket.addEventListener("message", (event) => {
      clearTimeout(timeoutId);
      try {
        resolve(JSON.parse(String(event.data)));
      } catch (error) {
        reject(error);
      }
    }, { once: true });
  });
}

async function sendRawAndRead(socket: WebSocket, command: string) {
  const response = nextJson(socket);
  socket.send(command);
  return await response;
}

async function sendAndRead(socket: WebSocket, command: Record<string, unknown>) {
  return await sendRawAndRead(socket, JSON.stringify(command));
}

describe("group chat malformed message handling", () => {
  it("returns bounded errors without persistence and keeps handling valid commands", async () => {
    const store = new MemoryChatStore();
    store.users.set("alice-session", { id: "alice" });
    const conversationId = `group-${crypto.randomUUID()}`;
    store.members.set(conversationId, new Set(["alice"]));
    const server = await startChatServer(store);
    const socket = await connect(server.port!);

    await expect(sendRawAndRead(socket, "{not-json")).resolves.toEqual({
      type: "error",
      code: "invalid_message",
    });
    await expect(sendAndRead(socket, {
      type: "send",
      conversationId: 42,
      body: ["not", "text"],
    })).resolves.toEqual({ type: "error", code: "invalid_message" });
    await expect(sendAndRead(socket, {
      type: "join",
      conversationId: { id: conversationId },
    })).resolves.toEqual({ type: "error", code: "invalid_message" });
    await expect(sendAndRead(socket, { type: "delete" })).resolves.toEqual({
      type: "error",
      code: "unknown_type",
    });

    expect(store.messages).toHaveLength(0);
    expect(socket.readyState).toBe(WebSocket.OPEN);
    await expect(sendAndRead(socket, { type: "join", conversationId })).resolves.toEqual({
      type: "joined",
      conversationId,
    });
    expect(store.messages).toHaveLength(0);
  });
});
