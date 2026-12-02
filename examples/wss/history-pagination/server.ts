import { resolve } from "node:path";
import {
  createHistoryPageHandler,
  seedDemoHistoryIfEmpty,
  SqliteHistoryPages,
  type HistoryAccess,
} from "./history-pages";

const secret = process.env.HISTORY_CURSOR_SECRET;
if (!secret || secret.length < 32) throw new Error("Set HISTORY_CURSOR_SECRET to at least 32 characters.");
const pages = new SqliteHistoryPages(resolve(process.env.HISTORY_DB ?? "history-pages.sqlite"));

/**
 * Demo-only identity and membership. Replace this entire access adapter with
 * real session/token authentication and persistent membership lookups.
 * The URL's conversation id is only a lookup key; tenant/topic come from here.
 */
const access: HistoryAccess = {
  async authenticate(request) {
    const userId = request.headers.get("x-demo-user");
    return userId ? { userId } : null;
  },
  async authorizeConversation(userId, conversationId) {
    if (userId !== "demo-user" || conversationId !== "demo-conversation") return null;
    return { tenantId: "demo-tenant", topic: "chat:conversation:demo-conversation" };
  },
};

const demoScope = { tenantId: "demo-tenant", topic: "chat:conversation:demo-conversation" };
seedDemoHistoryIfEmpty(pages, demoScope);

const handleHistory = createHistoryPageHandler(access, pages, { secret });
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 3002),
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/history" || request.method !== "GET") return new Response("Not found", { status: 404 });
    return handleHistory(request);
  },
});
console.log(`History pagination demo listening on http://127.0.0.1:${server.port}`);
