# Plugin examples

Run these commands from the repository root with Bun and the repository dependencies installed.

| Example | Run | What it shows |
| --- | --- | --- |
| [Basic plugins](basic.ts) | `bun run examples/plugins/basic.ts` | Built-in plugins and an app-scoped logger service. Listens on port 3000. |
| [SQLite-backed endpoints](sqlite.ts) | `bun run examples/plugins/sqlite.ts` | Two plugins share a SQLite connection with decorated HTTP methods. Listens on port 3001 by default. |
| [Request metrics](metrics.ts) | `bun run examples/plugins/metrics.ts` | One plugin installs both a request guard and a controller that reads its counters. Listens on port 3002 by default. |
| [Redis rate limit](redis-rate-limit.ts) | `bun run examples/plugins/redis-rate-limit.ts` | One plugin owns the Redis connection, and a dependent plugin uses it in a route-local guard. Listens on port 3003 by default. |

## How the endpoint gets SQLite

1. `sqlitePlugin` opens the connection at startup and publishes it with `context.provide(sqlite, connection)`.
2. `notesPlugin` declares a dependency on `sqlite`. Rossa initializes SQLite first even though the notes plugin appears first in `app.usePlugin()`.
3. During its initializer, `notesPlugin` calls `context.require(sqlite)` and registers a controller whose `get()` and `post()` methods close over that connection. Each request uses the same app-scoped connection.
4. On Ctrl+C or SIGTERM, managed shutdown drains accepted requests before the SQLite plugin closes the connection.

```sh
bun run examples/plugins/sqlite.ts
```

In another terminal:

```sh
curl http://127.0.0.1:3001/notes
curl -i http://127.0.0.1:3001/notes \
  -H 'Content-Type: application/json' \
  -d '{"title":"My first note"}'
curl http://127.0.0.1:3001/notes
```

The first GET returns an empty list. POST validates the title and returns `201` with the inserted note. The last GET returns that note. The default database is in memory, so a restart empties the list. To try persistence, set `ROSSA_SQLITE_FILE=/tmp/rossa-plugin-notes.sqlite` when running the example. Set `PORT` to choose another port.

## Request metrics

Run the metrics example, then call `/hello` and read the counters:

```sh
curl http://127.0.0.1:3002/hello
curl http://127.0.0.1:3002/metrics
```

The plugin's guard counts returned responses by status and measures the average time spent in downstream request processing. The metrics controller reads the same app-scoped counters. Reading `/metrics` does not increment them. The counters are in memory and reset on restart.

## Redis rate limit

Run a local Redis server and then start the example. `REDIS_URL` selects the instance and defaults to `redis://127.0.0.1:6379`.

```sh
bun run examples/plugins/redis-rate-limit.ts
```

Send four requests within one minute:

```sh
for request in 1 2 3 4; do
  curl -i http://127.0.0.1:3003/limited
done
```

The first three requests return `200` and the fourth returns `429` with a retry header. The example chooses a fresh namespace on each run. To try sharing the quota across two instances, give both the same `REDIS_URL` and `ROSSA_RATE_LIMIT_NAMESPACE`, with different `PORT` values. Managed shutdown closes each app's Redis connection.
