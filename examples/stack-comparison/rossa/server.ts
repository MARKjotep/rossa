import {
  createPlugin,
  createServiceToken,
  createSqliteDatabase,
  json,
  Methods,
  Rossa,
  route,
  use,
  z,
} from "rossa";
import type { ctx, SqliteConnection } from "rossa";

const databaseToken = createServiceToken<SqliteConnection>("notes database");
const databasePlugin = createPlugin(async context => {
  const database = await createSqliteDatabase(process.env.DB_FILE ?? ":memory:");
  context.provide(databaseToken, database);
  return () => database.close();
}, { id: "database" });

const noteInput = z.object({ title: z.string().trim().min(1).max(200) });
type NoteInput = z.infer<typeof noteInput>;
type Note = { id: number; title: string };

const notesPlugin = createPlugin(async context => {
  const { db } = context.require(databaseToken);
  await db`CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL)`;

  @route("/notes")
  class NotesController extends Methods {
    async get({ res }: ctx): Promise<Response> {
      const notes = await db<Note[]>`SELECT id, title FROM notes ORDER BY id`;
      return res.json({ notes });
    }

    @use(json(noteInput, { maxSize: 4096 }))
    async post({ body, res }: ctx): Promise<Response> {
      const { title } = body as NoteInput;
      const [note] = await db<Note[]>`INSERT INTO notes (title) VALUES (${title}) RETURNING id, title`;
      if (!note) throw new Error("SQLite did not return the inserted note");
      return res.status(201).json({ note });
    }
  }

  context.registerController(NotesController);
}, { id: "notes", dependencies: ["database"] });

const app = new Rossa().usePlugin(notesPlugin(), databasePlugin());
const server = await app.start({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? "3101"),
});
console.info(`Rossa notes listening at ${server.url}`);

let stopping: Promise<void> | undefined;
function shutdown() {
  stopping ??= app.lifecycle.shutdown().then(() => undefined);
  return stopping;
}
process.once("SIGINT", () => void shutdown().catch(error => { console.error(error); process.exitCode = 1; }));
process.once("SIGTERM", () => void shutdown().catch(error => { console.error(error); process.exitCode = 1; }));
