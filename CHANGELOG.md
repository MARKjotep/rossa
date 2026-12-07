# Changelog

Notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.4]

See the [0.2.4 release notes](doc/release-notes-0.2.4.md) for the Cloudflare
Workers API, local compatibility evidence, and platform-specific limits.

### Added

- Added the `rossa/core` and `rossa/cloudflare` package entry points for portable
  HTTP routing and the Cloudflare module Worker host.
- Added `createWorker`, typed per-request `WorkerContext`, Workers Static Assets
  integration, server-sent events, and Durable Object-backed WebSocket rooms
  with hibernation support.
- Added packed-consumer and local `workerd` coverage for Worker types, routing,
  guards, plugins, fallback and method behavior, cookies, SSE, assets, and room
  upgrades, broadcasts, and hibernation.

## [0.2.3]

See the [0.2.3 release notes](doc/release-notes-0.2.3.md) for application
compatibility and adoption details.

### Added

- Added opt-in SQLite immediate transaction admission with asynchronous busy
  backoff, a bounded wait and a typed timeout. Configure the writer with
  `busyTimeoutMs: 0` to use it.
- Added opt-in session-bound CSRF rotation backed by application-provided
  atomic token state, trusted-proxy client identity, and requester-only
  WebSocket membership snapshots.
- Added an SSE buffering hint with a per-response opt-out and documented Bun's
  inbound WebSocket payload limit and shared rate-limit store configuration.

### Changed

- Restored `br` as the preferred default response encoding. Set
  `Encoding: "none"` to disable compression.
- Graceful shutdown initiates a `1001` WebSocket close before the deadline.
  Request cancellation is recorded separately from server errors.
- Documented `timeout(ms)` as a response deadline. Use the incoming request
  signal separately for cooperative cancellation on client disconnect.
- Recognized missing static assets return an empty 404 with `Cache-Control: no-store`.

### Fixed

- Fixed `smartCache` treating every `Vary` field as uncacheable, which disabled
  caching for every response from an encoding-capable app. Responses whose
  `Vary` selects only `Accept-Encoding` are now cached per emitted
  `Content-Encoding` (identity included) and served only to requests that accept
  that coding; a cached identity body is never labelled with a
  `Content-Encoding`. Other `Vary` members remain uncacheable.

## [0.2.2]

See the [0.2.2 release notes](doc/release-notes-0.2.2.md) for the patch scope
and verification status.

### Added

- Added automatic HEAD-to-GET dispatch for GET routes, with a route-level opt-out;
  opt-in `405` responses with `Allow`; and a base-path-scoped document fallback.
- Added opt-in SQLite `IMMEDIATE` write transactions for read-then-write
  callbacks, without callback replay.

### Changed

- Changed the default static client directory to `./client`; applications using
  the former `./public` default can set `clientPath: "./public"` explicitly.
- Preserved `Vary: Accept-Encoding` on conditional file responses and aligned
  small cached static-file length, modification time, and byte-range headers
  with the streamed-file path.

## [0.2.1]

See the [0.2.1 release notes](doc/release-notes-0.2.1.md) for the patch scope
and verification status.

### Fixed

- Preserve route parameters named `__proto__` as enumerable own properties in
  HTTP and WebSocket controller contexts. Keep the raw capture value and the
  ordinary parameter-object prototype.

## [0.2.0]

See the [versioned release notes](doc/release-notes-0.2.0.md) for the published
0.1.7 API comparison, intentional compatibility changes, migration examples,
security boundaries, and rollback procedure. The declaration comparison is
against the staged T477 tarball. The published 0.2.0 artifact is the baseline
for this patch release. Its release checklist and original release notes retain
the historical qualification evidence.

### Documentation

- Added a deployment support matrix that separates tested, partial and
  unverified behavior for package, runtime, lifecycle, security, transports,
  databases and performance evidence.
- Documented the required session signing secret migration, process-local
  limits, shutdown behavior, SQLite-only runtime qualification, MCP client
  qualification gap, and security disclosure process.
- Corrected README capability statements so exported dialects and MCP SDK
  features are not presented as production-qualified without runtime evidence.
- Replaced legacy session adapter guidance with the required versioned store
  migration, clean-namespace reauthentication and rollback procedure, commit
  timing, failure statuses, cookie behavior, and scoped SQLite evidence.

### Added

- Added `createPlugin()` for reusable plugin factories and `app.usePlugin()`
  for explicit registration. Includes opt-in liveness and request logging
  plugins. See the [plugin guide](doc/plugins.md).
- `app.lifecycle` exposes readiness state and explicit, deadline-bounded
  shutdown. `Rossa.serve()` also accepts optional HTTP in-flight and WebSocket
  connection limits; omitted limits preserve the prior unlimited behavior.
- Added `req.routePath`, opt-in byte caps for raw body readers, JSON depth/node
  limits, multipart part limits, response-schema validation, and stable schema
  issue codes. These limits and response validation remain opt-in unless the
  corresponding guard already had a documented default cap.
- Added `z.union()` / `UnionSchema` for ordered schema alternatives.
- Added opt-in process-wide WSS topic-state and pending-history-save limits.
  Overflow can skip history persistence after live publication; see the
  WebSocket resource-limit guide.

### Changed

- Reduced HTTP request setup and added a packaged v0.2.0 comparison with Bun,
  Elysia, Hono, and Next.js. See the [benchmark report](doc/benchmarks.md) for
  workloads, measurements, and reproduction steps.
- Response compression is now opt-in: the default `Encoding` is `"none"`
  (identity) instead of `"br"`. Set `Encoding: "br"`, `"gzip"`, `"deflate"`
  or `"zstd"` to restore negotiated compression. Negotiation priority is
  unchanged. Automatic compression now skips bodies below a fixed internal
  2 KiB threshold (raised from 1 KiB) and non-textual representations when the
  request allows identity, derives the emitted `Content-Encoding` from the
  actual payload, and merges `Vary: Accept-Encoding` into existing `Vary`
  values. The threshold is not a public option; explicit `res.encode()`
  bypasses it.
- Credentialed CORS no longer reflects arbitrary origins for `origin: "*"`,
  callbacks, or arrays that resolve to a wildcard. Use an explicit origin or
  allowlist when credentials are required.
- Route registration now rejects malformed parameter segments and repeated
  parameter names. Keep each `:name` as a complete path segment; route patterns
  do not support regex or wildcard syntax.
- `DbRepository` rejects unknown `where` columns before building a query. Fix
  misspelled or stale column names instead of relying on a later database error.
- Framework error logging omits exception text when `logErrors` is enabled.
  Applications that need diagnostic details should use `onError` or a custom
  logger and apply their own redaction policy.
- Built-in schema issues now carry stable codes; legacy custom issues without a
  code are normalized to `custom`. Detailed validation responses remain opt-in.
- `SessionAuthInterface(config, secret, store)` now requires a versioned,
  atomic `SessionStore`; legacy `fetchData`, `saveSession`, and
  `deleteSession` subclass adapters must migrate. Deployments using the clean
  `sessions_v2` namespace reauthenticate users; existing rows are not copied.
- `rotate()` and `reset()` stage SID changes for the session guard to commit
  once after a successful 2xx/3xx response. Exceptions, 4xx/5xx responses,
  and pre-commit aborts discard staged writes. Store conflicts return 409;
  store failures return 503; neither response includes the session cookie.
- Session cookies are prepared before storage commit. Wrapped responses keep
  status, status text, body stream, buffering marker and unrelated repeated
  cookies. WebSocket handshake session mounts are readonly, including mounts
  configured writable.

## [0.1.7] - 2026-11-30

### Added

- `RouterManager.registerMCP(...ControllerClasses)` registers one or more
  decorated `McpController` classes alongside HTTP and WSS controllers. Class
  `@use(...)` guards now run through the normal route guard pipeline, with
  inherited guards isolated between subclasses. Each exchange receives a fresh
  controller and server, and `build(server, ctx)` gets the request context after
  guards run. Configure allowed origins in `@mcp(path, { origin })`.

### Changed

- MCP registration is class-only. `registerMCP` no longer accepts controller
  instances, raw path/factory pairs, or per-call options. Raw factory helpers
  remain available through the lower-level MCP API.
- WebSocket sample controllers and their guide now live under `examples/wss/`
  instead of the runtime source tree.

### Fixed

- Corrected MCP guard documentation and added regression coverage for unguarded
  endpoints, supported handler methods, inherited policies, and multi-controller
  registration.

## [0.1.6] - 2026-11-25

### Fixed

- Static files above the 50 KB threshold now send an `ETag`,
  `Cache-Control: public, max-age=900, must-revalidate`, and `Last-Modified`
  instead of no cache headers at all. The validator is derived from file size
  and `mtimeMs` so large assets stay unbuffered, and a matching `If-None-Match`
  returns `304` with the same headers.
- Range responses no longer advertise a `Content-Encoding`: `206` slices are
  sent identity-encoded, so seeking a compressed media file no longer yields
  undecodable bytes (B1).
- `416 Range Not Satisfiable` responses keep `Content-Type`, `Accept-Ranges`,
  and `Content-Range: bytes */<size>` instead of dropping the file headers (B2).
- A satisfiable multi-range header such as `bytes=0-1,5-6` serves the first
  satisfiable range as a normal single-part `206`; it no longer answers `416`
  while a range could be served (B3).
- Range units are matched case-insensitively, so `Bytes=0-1` is honored (B4).
- `res.file()` with a `Uint8Array` body defaults `Content-Length` to the actual
  byte length and ignores bogus or negative `meta.size` values (B5).
- File responses whose body depends on `Accept-Encoding` carry
  `Vary: Accept-Encoding`, including static `304` responses, so shared caches
  cannot reuse a compressed variant for an identity client (B6).
- The small-file cache revalidates each request with a size/mtime `stat` and
  evicts on mismatch, so an edited asset is served immediately after the
  rewrite instead of after up to 15 minutes (B7).
- `If-None-Match` accepts `*` and comma-separated ETag lists under weak
  comparison, matching HTTP validator rules instead of requiring an exact
  string (B8).

### Added

- `If-Range` support for `res.file()` range requests: a matching entity-tag
  (weak comparison) or HTTP-date continues the `206`; a mismatch serves the full
  `200`, and validators unavailable on the file are ignored (F1).
- Optional `FileMeta.etag` and `FileMeta.lastModified` validators enable
  conditional GET for `res.file()`: `If-None-Match` (`*`, lists, weak
  comparison) beats `Range` and returns `304`, and `If-Modified-Since` is
  honored when no ETag matches. Omitting them leaves responses unchanged (F2).
- Multi-range requests are specified as first-satisfiable single-part `206`
  responses; the server never emits `multipart/byteranges` (F3).
- `FileMeta.ranges: true` opts `Uint8Array` bodies into byte ranges with the
  same single-range behavior as Bun files; without it buffers keep
  `Accept-Ranges: none` (F4).
- A missing BunFile in `res.file()` answers the framework JSON envelope
  `{"success":false,"error":"File Not Found"}` with status `404` instead of
  plain text (F5).
- `staticFiles({ root, dev: true })` disables the small-file cache entirely for
  install-time asset editing and requires `root`. The TTL, the > 50 KB
  always-fresh path, and the cache-on default are unchanged when `dev` is
  omitted (F6).

## [0.1.5] - 2026-11-23

### Fixed

- MCP `origin` scheme wildcards: `origin: ["https://*"]` now allows any https
  origin (and `"http://*"` any http origin) instead of matching nothing. Rossa
  validates `http`/`https` wildcards itself before handing the request to the
  MCP SDK, whose own wildcard rule honours only non-web schemes. Semantics:
  `"https://*"` allows every https origin and rejects http, `"http://*"` is the
  inverse, non-web wildcards such as `"moz-extension://*"` behave exactly as
  before, exact origins stay exact (scheme/host/port), plain hostname entries
  stay port-agnostic, missing `Origin` headers still pass, and omitting
  `origin` still disables validation (B2).

### Added

**Database**

- `DbRepository.findMany({ where?, orderBy?, limit? })` for typed, ordered,
  limited reads without raw SQL. Columns and directions are validated against
  the schema and bound as parameters.
- Declarative secondary indexes: `new DbSchema(table, columns, dialect, {
  indices: [{ name, columns, unique? }] })`, emitted idempotently by
  `create()`/`createSQL()` for every dialect, with `indices`,
  `createTableSQL()`, `createIndexSQLs()`, and `createStatements()`.
- `Column.autoIncrement()` (with `Column.isAutoIncrement`) on `serial()`,
  `int()`, and `bigint()` columns, rendered per dialect (`AUTOINCREMENT` on
  SQLite primary keys, PostgreSQL identity, `AUTO_INCREMENT` for non-serial
  MySQL columns).

**Guards and sessions**

- `csrf({ mode: "double-submit", bodyField? })`: compares a JSON or form body
  token with the `csrf_token` cookie, still rejecting a supplied mismatched
  header. Header mode is unchanged.
- `csrf.issue(ctx, options?)` / `csrf.token(ctx)` mint a token, write the
  matching cookie through `res.setCookie`, and return `{ token, cookie }`.
- `session.reset(data)` rotates and replaces the stored data in one call;
  `session.clear()` empties it so the guard deletes the row and expires the
  cookie. Both are no-ops with a warning on readonly mounts.
- `res.setCookie(name, value, options?)` and `res.clearCookie(name, options?)`:
  direct `Set-Cookie` writes with per-call header preservation, reusing
  `CookieOptions` and value sanitization.

**WebSockets**

- `broadcast(topics, data, { includeSelf: true })` also delivers the frame to
  the publishing socket; the default stays sender-exclusive.
- `WssConfig.presence` (`true` or `{ join?, leave? }`) emits automatic
  `{ type, topic, member, members }` join/leave frames, and
  `manager.members(topic)` returns a typed `TopicMember[]`.
- `WssConfig.history` persists accepted frames through a `TopicHistoryStore`
  and replays them oldest → newest on join, with `limit`, `replay`, and
  `persist` controls (`DEFAULT_TOPIC_HISTORY_LIMIT` is `50`).
- `Websocket<TData, TIdentity>` types the guard identity on `this.user` and the
  handshake query on `this.query` (resolved by the default
  `capacityTopics(ctx)`); `this.ws` is now `ServerWebSocket<WssSocketData>`.

**Request**

- `req.autoBody<T>(options?)`: content-type-aware, cached body selection
  (`json` / `form` / `text` / `empty`), 1 MiB default cap, malformed JSON falls
  back to raw text.

### Changed

- **`DbDialectAdapter` contract:** custom dialect implementations must now
  provide `createIndexSQL(table, index)` and `createIndex(db, schema, index)`.
  Adapters written against 0.1.4 no longer satisfy the interface.
- Documentation covers the 0.1.5 surface, including typed WebSocket identity,
  presence/history, cookie writes, CSRF modes, and the explicit `head()` pairing
  for `res.fileServer()` asset controllers (the built-in `staticFiles()` guard
  already answers GET and HEAD together).

## [0.1.4] - 2026-11-23

### ⚠️ Behavior change

- `res.redirect()` is now safe by default. It accepts only origin-relative
  targets and answers `400 {"success":false,"error":"Invalid redirect target"}`
  (with no `Location`) for anything off-origin — absolute, protocol-relative,
  backslash, scheme (`javascript:`, `data:`), or encoded-authority targets.
  Apps that redirect to external URLs must switch to the new
  `res.redirectExternal(url, status?)`, which allows only absolute `http:` or
  `https:` URLs. Bare relatives are normalized (`dashboard` → `/dashboard`,
  `?q=1` → `/?q=1`); `redirectLocal()` remains as an alias, and
  `isLocalRedirectTarget()` shares the same logic.

### Added

- `createSqliteDatabase()`, `configureSqlite()`, `sqliteIntegrityCheck()`, and
  `sqliteWalCheckpoint()` in the database module. They open a Bun SQL SQLite
  connection with WAL, `synchronous=NORMAL`, foreign keys, and a busy timeout,
  and expose the effective settings.

### Changed

- SQLite `optimize()` now also runs `PRAGMA optimize` before `VACUUM` to keep
  query-planner statistics current.
- SQLite `getTableStats()` reports real database size (page count × page size,
  formatted for humans) instead of `"N/A (SQLite file-level)"`.

## [0.1.3] - 2026-11-23

### Fixed

- Redirect targets: untrusted input can no longer send a user to another origin.
  The fix ships as a dedicated safe-target API — `res.redirectLocal(url)` plus
  the `isLocalRedirectTarget(url)` helper. Plain `res.redirect` still forwards
  any target by contract (existing apps keep working) but can no longer inject
  extra headers: CR/LF/NUL and other control characters are stripped from the
  `Location` value.
- Header injection: invalid header values are sanitized when written and again
  when the response is assembled, so a CRLF value can no longer poison the
  builder or drop the connection. `errorHandler()` always answers with a safe
  response (and falls back to a header-free plain-text `500` if assembly still
  throws).
- Body caps: `urlencoded()` and `multipart()` now default to the same 1 MiB
  limit as `json()` and answer `413` with the same error shape. The declared
  `Content-Length` and the bytes actually received are both checked, so a
  lying header cannot bypass the cap.
- SSE: `res.event.*` responses no longer advertise a `Content-Encoding` they do
  not apply. Streams are identity-encoded and decodable by Bun `fetch` and
  browsers without an `Accept-Encoding: identity` override. Normal compressed
  responses are unchanged.

### Added

- `res.redirectLocal(url, status?)` and `isLocalRedirectTarget(url)` for
  origin-relative-only redirects. Invalid targets answer
  `400 {"success":false,"error":"Invalid redirect target"}` with no `Location`.
- `urlencoded({ maxSize })` and `multipart({ maxSize })` body-size caps.
- WebSocket pre-handshake capacity rejection: override `capacityTopics(ctx)` to
  declare the topics a socket will join; a full topic answers the upgrade with
  `503 Service Unavailable` before the handshake instead of delivering a socket
  that cannot subscribe.
- `Websocket.onClose(code, reason)` lifecycle hook (runs before
  `manager.cleanup()`) and `Websocket.terminate(code?, reason?)` as the single
  app-side close path. The old `Websocket.close()` hook is deprecated as an
  alias.
- `backpressured` is documented as a Bun `-1`-only status that application code
  cannot force; it stays in the publish-result union because Bun can return it.

## [0.1.2] - 2026-11-23

### ⚠️ Behavior change

- `sendError` no longer adds `Access-Control-Allow-Origin: *` to error responses,
  so guard rejections are no longer readable by every origin in the browser.
  Apps that relied on the wildcard must set the header explicitly — through the
  `cors()` guard or through a guard's error config, e.g.
  `{ headers: { "Access-Control-Allow-Origin": "..." } }`.

### Fixed

- `serve()` hands the actually bound port to the ready callback and logs the
  bound URL, so `port: 0` reports the OS-assigned port (and `https` with TLS)
  instead of the configured value.
- `multipart()` preserves the MIME type declared on uploaded parts, so `File.type`
  keeps its value instead of being empty.
- `validateUrl` also rejects path-traversal markers in the query string rather
  than checking the path alone.
- `createGuard` honours a per-call `overrideConfig.code` over the guard default.
- Session and cookie lifetimes accept fractional days with millisecond
  precision instead of truncating to whole days.
- A `MAX_COOKIE_SIZE` overflow no longer leaves an orphaned session record or
  surfaces as an empty 500 response.
- Routes that combine `jwtAuth` and `jwtRefresh` no longer overwrite
  `ctx.jwtData`, and a rejected refresh no longer consumes the refresh token.

### Added

- `urlencoded({ strict: true })` opt-in strict parsing mode.
- `json()` also populates `ctx.body` (alongside the existing `ctx.req._json`).
- `session({ auth, readonly })` mounts, `ctx.session.rotate()`, and a typed
  `SessionContext<T>`.
- `jwtRotate` guard: verifies the access token and rotates the refresh token in
  one step.
- Machine-readable refresh rejection reasons in `error_code`
  (`invalid` | `expired` | `reused`).
- `WWW-Authenticate: Bearer` on JWT 401 responses.
- Per-call JWT lifetimes with `sign(payload, lifetimeSeconds?)`.
- Optional `deleteExpired(before)` hook on refresh-token stores for cleanup of
  expired rows.
- Documented claim-once semantics for refresh-token stores (deleting the row or
  marking it consumed are both valid).
- Guard rejection shapes documented in `doc/` and pinned by smoke tests.
