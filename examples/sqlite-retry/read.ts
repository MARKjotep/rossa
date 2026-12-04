import { createSqliteDatabase } from "../../src/db/dialects/sqlite-config";
import { join } from "node:path";
import { withSqliteBusyRetry } from "./retry";

const filename = process.env.ROSSA_SQLITE_FILE ?? join(import.meta.dir, "data/retry-example.sqlite");
const connection = await createSqliteDatabase(filename, { busyTimeoutMs: 250 });

try {
  await connection.db`CREATE TABLE IF NOT EXISTS status (id INTEGER PRIMARY KEY, value TEXT NOT NULL)`;
  await connection.db`INSERT INTO status (id, value) VALUES (1, ${"ready"}) ON CONFLICT(id) DO NOTHING`;

  const status = await withSqliteBusyRetry(async () => {
    const rows = await connection.db<{ value: string }[]>`
      SELECT value FROM status WHERE id = 1
    `;
    return rows[0];
  }, {
    maxAttempts: 4,
    timeBudgetMs: 1_500,
    baseDelayMs: 20,
    maxDelayMs: 150,
  });

  console.log(status?.value ?? "status row missing");
} finally {
  await connection.close();
}
