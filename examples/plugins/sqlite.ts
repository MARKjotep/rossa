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
} from "../../src/index";
import type { ctx, SqliteConnection } from "../../src/index";

const sqlite = createServiceToken<SqliteConnection>("notes database");

const sqlitePlugin = createPlugin<{ filename: string }>(
  async (context, { filename }) => {
    const connection = await createSqliteDatabase(filename);
    try {
      context.provide(sqlite, connection);
    } catch (error) {
      await connection.close().catch(() => {});
      throw error;
    }
    return () => connection.close();
  },
  { id: "sqlite" },
);

const noteInput = z.object({ title: z.string().trim().min(1).max(200) });
type NoteInput = z.infer<typeof noteInput>;
type Note = { id: number; title: string };

const notesPlugin = createPlugin(async context => {
  // Resolve the service during startup. Both endpoint methods capture this db.
  const { db } = context.require(sqlite);
  await db`
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL
    )
  `;

  @route("/notes")
  class NotesController extends Methods {
    async get({ res }: ctx): Promise<Response> {
      const notes = await db<Note[]>`SELECT id, title FROM notes ORDER BY id LIMIT 100`;
      return res.json({ notes });
    }

    @use(json(noteInput, { maxSize: 4096 }))
    async post({ body, res }: ctx): Promise<Response> {
      const { title } = body as NoteInput;
      const [note] = await db<Note[]>`
        INSERT INTO notes (title) VALUES (${title}) RETURNING id, title
      `;
      if (!note) throw new Error("SQLite did not return the inserted note");
      return res.status(201).json({ note });
    }
  }

  context.registerController(NotesController);
}, { id: "notes", dependencies: ["sqlite"] });

const app = new Rossa().usePlugin(
  notesPlugin(),
  sqlitePlugin({ filename: process.env.ROSSA_SQLITE_FILE ?? ":memory:" }),
);
const server = await app.start({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? "3001"),
  fn() {},
});

async function shutdown() {
  try {
    await app.lifecycle.shutdown();
  } catch (error) {
    console.error("Example shutdown failed", error);
    process.exitCode = 1;
  }
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
console.info(`SQLite notes example listening at ${server.url}`);
