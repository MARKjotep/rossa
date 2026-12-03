import { Database } from "bun:sqlite";
import { createGuard, createPlugin, createServiceToken, createSqliteDatabase, json, Methods, Rossa, route, use, z } from "rossa";
import type { ctx, SqliteConnection } from "rossa";
// @ts-ignore -- these pinned peer packages are installed in the T474 example, not root node_modules.
import { Hono } from "hono";
// @ts-ignore -- these pinned peer packages are installed in the T474 example, not root node_modules.
import { zValidator } from "@hono/zod-validator";
// @ts-ignore -- these pinned peer packages are installed in the T474 example, not root node_modules.
import { z as honoZ } from "zod";

const port = Number(process.env.PORT);
const implementation = process.env.IMPLEMENTATION;
const databaseFile = process.env.DB_FILE!;
const seedRows = Array.from({ length: Number(process.env.SEED_ROWS ?? 16) }, (_, index) => ({
  title: `seed-${String(index + 1).padStart(3, "0")}`,
}));
const input = z.object({ value: z.number().int().min(0).max(1000) });
const noteInput = z.object({ title: z.string().trim().min(1).max(200) });
const honoInput = honoZ.object({ value: honoZ.number().int().min(0).max(1000) });
const honoNoteInput = honoZ.object({ title: honoZ.string().trim().min(1).max(200) });
let close: () => Promise<void>;
let url: string;

if (implementation === "rossa") {
  const token = createServiceToken<SqliteConnection>("practical SQLite database");
  let appDb: SqliteConnection["db"];
  const dbPlugin = createSqlitePlugin(token, databaseFile, seedRows, connection => { appDb = connection.db; });
  const app = new Rossa({ Encoding: "none" });
  app.use(createGuard<void>(async (context, next) => {
    const response = await next();
    const headers = new Headers(response.headers);
    headers.set("x-practical-connection", JSON.stringify(context.req.ip));
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  })());
  app.usePlugin(dbPlugin());
  @route("/guarded")
  class Guarded extends Methods {
    @use(json(input, { maxSize: 4096 }))
    post({ body, res }: ctx): Response {
      const { value } = body as z.infer<typeof input>;
      return res.json({ ok: true, value });
    }
  }
  @route("/notes")
  class Notes extends Methods {
    async get({ res }: ctx): Promise<Response> {
      const rows = await appDb`SELECT id, title FROM notes ORDER BY id`;
      return res.json({ notes: rows });
    }
    @use(json(noteInput, { maxSize: 4096 }))
    async post({ body, res }: ctx): Promise<Response> {
      const { title } = body as z.infer<typeof noteInput>;
      const [note] = await appDb`INSERT INTO notes (title) VALUES (${title}) RETURNING id, title`;
      return res.status(201).json({ note });
    }
  }
  @route("/__metrics")
  class Metrics extends Methods {
    get({ res }: ctx): Response { return res.json(metrics()); }
  }
  app.register(Guarded, Notes, Metrics);
  const server = await app.start({ hostname: "127.0.0.1", port });
  url = String(server.url);
  close = async () => { await app.lifecycle.shutdown(); };
} else if (implementation === "hono") {
  const database = new Database(databaseFile);
  database.exec("PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL);");
  const count = database.query<{ count: number }, []>("SELECT COUNT(*) AS count FROM notes").get()!.count;
  if (count === 0) {
    const insert = database.query("INSERT INTO notes (title) VALUES (?)");
    const transaction = database.transaction(() => { for (const row of seedRows) insert.run(row.title); });
    transaction();
  }
  const app = new Hono();
  let honoServer: ReturnType<typeof Bun.serve> | undefined;
  app.use("*", async (context: any, next: () => Promise<void>) => {
    await next();
    if (context.req.path !== "/__metrics") {
      context.header("x-practical-connection", JSON.stringify(honoServer?.requestIP(context.req.raw) ?? null));
    }
  });
  app.post("/guarded", zValidator("json", honoInput, (result: any, context: any) => {
    if (!result.success) return context.json({ error: "Invalid request" }, 400);
  }), (context: any) => context.json({ ok: true, value: context.req.valid("json").value }));
  const list = database.query<{ id: number; title: string }, []>("SELECT id, title FROM notes ORDER BY id");
  app.get("/notes", (context: any) => context.json({ notes: list.all() }));
  const insert = database.query<{ id: number; title: string }, [string]>("INSERT INTO notes (title) VALUES (?) RETURNING id, title");
  app.post("/notes", zValidator("json", honoNoteInput), (context: any) => context.json({ note: insert.get(context.req.valid("json").title) }, 201));
  app.get("/__metrics", (context: any) => context.json(metrics()));
  app.onError((error: unknown, context: any) => { console.error(error); return context.json({ error: "Internal Server Error" }, 500); });
  honoServer = Bun.serve({ fetch: app.fetch, hostname: "127.0.0.1", port });
  url = String(honoServer.url);
  close = async () => { honoServer!.stop(true); database.close(); };
} else {
  throw new Error(`Unsupported IMPLEMENTATION: ${implementation}`);
}

console.info(`PRACTICAL_READY ${JSON.stringify({ url, implementation })}`);
process.once("SIGTERM", () => void close().then(() => process.exit(0), error => { console.error(error); process.exit(1); }));

function createSqlitePlugin(token: ReturnType<typeof createServiceToken<SqliteConnection>>, filename: string, rows: { title: string }[], ready: (connection: SqliteConnection) => void) {
  return createPlugin(async context => {
    const connection = await createSqliteDatabase(filename, { journalMode: "DELETE", synchronous: "FULL", foreignKeys: true });
    context.provide(token, connection);
    ready(connection);
    await connection.db`CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL)`;
    const existing = await connection.db<{ count: number }[]>`SELECT COUNT(*) AS count FROM notes`;
    if (Number(existing[0]?.count ?? 0) === 0) {
      for (const row of rows) await connection.db`INSERT INTO notes (title) VALUES (${row.title})`;
    }
    return () => connection.close();
  }, { id: "practical-db" });
}

function metrics() {
  const usage = process.cpuUsage();
  return { cpuUserMicros: usage.user, cpuSystemMicros: usage.system, rssBytes: process.memoryUsage().rss };
}
