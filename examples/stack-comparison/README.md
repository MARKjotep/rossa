# Equivalent notes application comparison

These two small apps expose the same `GET /notes` and `POST /notes` behavior.
Both use Bun 1.4.5, an embedded SQLite database, loopback HTTP, a 4 KiB request
body limit, the same title rules, and one application process. The comparison
is about application-declared runtime packages and setup, not throughput.

## Matched behavior

- `GET /notes` returns `{ "notes": [] }` for a new database, then lists rows in
  ascending ID order.
- `POST /notes` accepts JSON with a string `title`, trims it, requires 1–200
  characters, stores it, and returns `201` with the inserted note.
- Invalid titles return `400` in both applications. Validation error bodies
  are framework-specific and are not compared.
- SQLite is embedded in each server process. `DB_FILE` selects a durable file;
  its default is `:memory:`. `PORT` selects the loopback listener port.
- SIGINT and SIGTERM close the listener and database. The smoke test asserts a
  zero exit status after SIGTERM.

## Counts and definitions

| Measure | Rossa | Hono stack |
| --- | ---: | ---: |
| Application-declared runtime packages | 1 (`rossa`) | 3 (`hono`, `@hono/zod-validator`, `zod`) |
| Service processes | 1 (HTTP app with embedded SQLite) | 1 (HTTP app with embedded SQLite) |
| Setup actions before first run | 1 dependency install | 1 dependency install |
| App source files | 1 server file | 1 server file |

“Runtime packages” counts direct runtime dependencies in each app's
`package.json`, not transitive packages installed by those dependencies.
“Setup action” means installing the app's declared packages; both apps have
working defaults and need no separate database service or configuration step.
Application code counts only `server.ts`; manifests, this comparison harness,
and Bun's runtime are excluded. The Rossa fixture points at the repository
package so it can be run from this checkout; T477 verifies package resolution
from the packed release artifact.

## Setup and run commands

Use Bun 1.4.5. From the repository root, install each app's pinned dependencies:

```sh
bun install --cwd examples/stack-comparison/rossa --frozen-lockfile
bun install --cwd examples/stack-comparison/hono --frozen-lockfile
```

Start either server (in separate terminals):

```sh
bun run --cwd examples/stack-comparison/rossa start
bun run --cwd examples/stack-comparison/hono start
```

The Rossa app listens on `127.0.0.1:3101`; Hono listens on
`127.0.0.1:3102`. Override `PORT` or `DB_FILE` in the environment. Smoke each
server with the same requests, changing only the port:

```sh
curl -i http://127.0.0.1:3101/notes
curl -i http://127.0.0.1:3101/notes \
  -H 'content-type: application/json' \
  -d '{"title":"  comparison note  "}'
curl -i http://127.0.0.1:3101/notes
```

Repeat against port `3102`. The expected created note is
`{"note":{"id":1,"title":"comparison note"}}`. An empty title returns
`400`. Stop either process with Ctrl+C or SIGTERM.

Run the automated live-process smoke test from the repository root:

```sh
bun test examples/stack-comparison
```

It starts each app with a temporary file-backed database and ephemeral port,
checks initial read, rejected input, normalized write, persisted read, and
clean SIGTERM shutdown, then removes the temporary database directory.
