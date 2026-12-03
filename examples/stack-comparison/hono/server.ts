import { Database } from "bun:sqlite";
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";

const database = new Database(process.env.DB_FILE ?? ":memory:");
database.exec("CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL)");
const insertNote = database.query<{ id: number; title: string }, [string]>(
  "INSERT INTO notes (title) VALUES (?) RETURNING id, title",
);
const listNotes = database.query<{ id: number; title: string }, []>(
  "SELECT id, title FROM notes ORDER BY id",
);

const app = new Hono();
const noteInput = z.object({ title: z.string().trim().min(1).max(200) });
app.get("/notes", context => context.json({ notes: listNotes.all() }));
app.post("/notes", zValidator("json", noteInput), context => {
  const { title } = context.req.valid("json");
  return context.json({ note: insertNote.get(title) }, 201);
});
app.onError((_error, context) => context.json({ error: "Internal Server Error" }, 500));

const server = Bun.serve({
  fetch: app.fetch,
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? "3102"),
});
console.info(`Hono notes listening at ${server.url}`);

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  server.stop(true);
  database.close();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
