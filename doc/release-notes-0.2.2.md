# Rossa 0.2.2 patch notes

Rossa 0.2.2 was published on 2026-12-05 from source commit `04c389e`. The
published `rossa@0.2.1` package is the compatibility baseline.

## Added

- `Rossa.serve()` uses a matching GET route for HEAD requests by default and
  suppresses the response body. Set `@route(path, { headFallback: false })` to
  opt a route out.
- Set `methodNotAllowed: true` to return an empty `405` with `Allow` for a
  known HTTP path without a handler for the requested method.
- Register an application document fallback with `app.registerFallback()`.
  It is scoped to the configured base path and stays separate from concrete
  route matching.
- Pass `{ sqliteMode: "immediate" }` to repository transactions that need
  SQLite write intent before a read-then-write callback. The callback is not
  replayed.

## Changed

- The default `clientPath` is now `"./client"`. Set `clientPath: "./public"`
  to retain the previous default directory.
- Conditional `res.file()` responses retain negotiated `Vary` headers.
- Small cached static files expose `Content-Length` and `Last-Modified` and
  support byte ranges consistently with the streamed-file path.

## Pre-publication verification record

Source verification passed on Bun 1.4.5: 963 tests passed, 23 Redis-dependent
tests skipped, and zero failed; typecheck, contract generation checks, OpenAPI
lint, isolated build, and `git diff --check` passed. The OpenAPI linter reported
the existing missing `info.license` warning.

The consumer and crawler results are pre-publication only. Post-publication
Server-Client acceptance remains pending against the published Rossa and Yvee
packages. See the task handoff in the source workspace's
`.ai/reports/T537.md`.
