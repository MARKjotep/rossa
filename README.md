# Rossa

Rossa is a TypeScript web framework for Bun and Cloudflare Workers with
decorator-based routing, request guards, HTTP and WebSocket servers, MCP
endpoints, authentication, and typed database tools. This README is the quick start; see
[`doc/features.md`](doc/features.md) for the complete feature reference.

## Features

| Area | Included features |
| --- | --- |
| [**Application and routing**](doc/routing-style.md) | Bun server startup options and ready callbacks; class and method route decorators; HTTP methods, path parameters, base paths, `OPTIONS` handling, and centralized registration for HTTP, WebSocket, and MCP controllers. |
| [**Requests and responses**](doc/features.md#request-context-and-responses) | Typed request context; JSON, query, form, and multipart access; response helpers for JSON, text, HTML, redirects, cookies, and files; negotiated compression; byte ranges, ETags, and conditional responses; server-sent events. |
| [**Guards and validation**](doc/guards.md) | Global, controller, and method guard pipelines; built-ins for authentication, CORS, CSRF, content type, URL and input checks, rate limits, security headers, static files, and error handling; custom guard factories. |
| [**Schemas**](doc/schema.md) | Zod-inspired `z` builders for objects, strings, numbers, booleans, and arrays; typed inference, coercion, optional/nullable/default values, structured parse issues, JSON Schema, and Standard Schema support. |
| [**Static files**](doc/features.md#static-files) | Root-confined file serving, extension allowlists, small-file caching, ETags, conditional requests, and development mode with caching disabled. |
| [**WebSockets**](doc/websockets.md) | Decorated controllers and lifecycle hooks; per-connection state; handshake guards and capacity checks; topic subscriptions, broadcasts, membership, presence, and persisted history; payload, rate, and backpressure limits. |
| [**Cloudflare Workers**](doc/cloudflare-workers.md) | Portable routing and guards, module Worker hosting, Wrangler-generated binding types, Workers Static Assets, SSE, and Durable Object WebSocket rooms. Bun's server APIs remain on the Bun entry point. |
| [**MCP**](doc/features.md#mcp-model-context-protocol) | Streamable HTTP controller integration; tested POST JSON-RPC requests and SSE replies for tools; per-controller paths and Origin rules; global and class guards; request context passed to `build(server, ctx)`. Independent-client interoperability is not yet verified. |
| [**Authentication**](doc/features.md#authentication) | JWT signing and verification, refresh-token rotation and reuse protection, plus pluggable server-side sessions with typed data and session rotation. |
| [**Database**](doc/db.md) | Typed `DbSchema` definitions and `DbRepository` CRUD, filters, transactions, indexes, schema synchronization, and inspection; SQLite is runtime-qualified. PostgreSQL, MySQL, and MariaDB adapters are exported but real-engine runtime support is unverified. |
| **Typed application state and testing** | [`Field`](doc/field-scopes.md) decorators and shared [`Scope`](doc/scopes.md) values; [`app.test(request)`](#test-requests-without-starting-a-server) for running requests through the router without opening a socket; a configurable WebSocket load harness. |

See the [feature reference](doc/features.md) for the full API, or open a focused
guide for [guards](doc/guards.md), [schema validation](doc/schema.md),
[WebSockets](doc/websockets.md), [sessions](doc/session-auth.md), or the
[database layer](doc/db.md), or [Cloudflare Workers](doc/cloudflare-workers.md).
The maintained [security threat model](doc/threat-model.md)
describes framework controls, application and deployment responsibilities, and
residual risks; [focused security evidence](doc/security-boundaries.md) links
selected controls to their repository test evidence. See the [qualified deployment and
support matrix](doc/production-support.md) before choosing a production deployment.

See the [v0.2.0 HTTP benchmarks](doc/benchmarks.md) for throughput, latency, CPU
and memory measurements on the packaged candidate.

## Install

Rossa 0.2.4 is the current published patch. It adds the Cloudflare Workers
package surface alongside the existing Bun host. Read the
[0.2.4 patch notes](doc/release-notes-0.2.4.md) and the
[Cloudflare Workers guide](doc/cloudflare-workers.md) before adopting it. The
[capability guide](doc/roadmap-v0.2.md) describes supported behavior and its
acceptance guidelines; the [0.2.3 patch notes](doc/release-notes-0.2.3.md)
cover the previous patch.
Session adapters, signing secrets, compression defaults, and credentialed CORS
have intentional migration requirements from the earlier 0.1.7 release.
The Bun support floors are Bun 1.4.5 and TypeScript 5.9.3. TypeScript 5.9.3 or newer is required to
build Rossa from source or typecheck its declarations. Applications running the
published JavaScript do not need TypeScript installed. The hosted CI
qualification targets Bun 1.4.5 and TypeScript 5.9.3 on Ubuntu 24.04 x64 and
macOS 15 arm64. CI also checks the packed declarations with TypeScript 7.0.2
as a newer compiler compatibility target. See the
[support matrix](doc/production-support.md#runtime-and-compiler-support) for
current evidence. In an application, install the published package and import
its public API from `rossa`:

```sh
bun add rossa@0.2.4
```

TypeScript applications should use Bun's type definitions (Bun-created
projects include them by default). For a hand-written project that does not
already declare them, add `@types/bun` as a development dependency:

```sh
bun add -d @types/bun@1.4.5
```

The published package ships bundled JavaScript and TypeScript declarations under
`dist/`. From a source checkout, run `bun run builder.ts` before packing;
`bun pm pack --dry-run` previews the files included. The project intentionally
has no `build` npm script. The package includes the guides under `doc/`, this
README, CHANGELOG, license, third-party notice, and `SECURITY.md`.

## Create a server

Import the public API from the package entry point, create a `Rossa` instance,
declare controller classes, then register them. Route decorators use a path
pattern; named segments such as `:id` are available in `ctx.params`.

```ts
import { Methods, Rossa, route } from "rossa";
import type { ctx } from "rossa";

const app = new Rossa();

@route("/users/:id")
class Users extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ id: params.id });
  }
}

app.register(Users);
app.serve({ port: 3000, hostname: "localhost" });
```

Call `app.getPaths()` after registering controllers to list HTTP paths, including
any `basePath`, with parameter colons removed (for example `["/users/id"]`).

`Rossa` accepts these options:

| Option           | Default      | Purpose                                                                                                   |
| ---------------- | ------------ | --------------------------------------------------------------------------------------------------------- |
| `basePath`       | `""`         | Prefix added to registered HTTP and WebSocket routes.                                                     |
| `clientPath`     | `"./client"` | Directory used by `res.fileServer()`. A relative path is resolved from the parent of `dirPath`.           |
| `dirPath`        | `"./src"`    | Anchor used to resolve a relative `clientPath`.                                                           |
| `methodNotAllowed` | `false`     | Return `405` with `Allow` for known HTTP paths when no handler matches the method.                         |
| `fileExtensions` | `[]`         | Additional extensions to recognize, with or without a leading dot. Built-in extensions remain recognized. |
| `logError`       | `false`      | Log errors caught by the router pipeline.                                                                 |
| `Encoding`       | `"br"`       | Preferred response encoding (`"br"`, `"gzip"`, `"deflate"`, `"zstd"`) negotiated against `Accept-Encoding`; automatic compression skips bodies under 2 KiB and non-textual types. |

Set `clientPath: "./public"` explicitly if your assets are in `public/`.

`app.serve(serverOptions, websocketOptions)` starts Bun's server. The first
argument accepts Bun serve options plus an optional `fn(port, server)` ready
callback. It runs after Bun binds the socket, so `port` is the actual bound port
(including an OS-assigned ephemeral port when `port: 0`); the second argument is
the bound `Bun.Server`. Without `fn`, the startup log prints the bound URL,
including `https` when `tls` is set. The second argument accepts Bun WebSocket
options plus Rossa's optional `messageRateLimit`. If no port is provided, Rossa
uses `3000`.

`app.test(request, encoding?)` runs a `Request` through the same pipeline
without binding a socket. `app.registerWSS(...)` registers WebSocket
controllers, described below.

## Routes and request context

Extend `Methods` and define lower-case HTTP methods such as `get`, `post`,
`put`, `patch`, `delete`, `head`, and `options`. `event` handles server-sent
event requests. A route method receives `ctx`, whose `req` provides request
data and whose `res` builds the response.

```ts
@route("/notes")
class Notes extends Methods {
  async post({ req, res }: ctx): Promise<Response> {
    const note = await req.json<{ title: string }>();
    return res.status(201).json(note);
  }
}
```

Rossa supplies an inherited `options` handler for each declared path. It
returns `204` with an `Allow` header built from the methods registered for that
path, including `OPTIONS` and an implicit `HEAD` when GET is available. HEAD
uses an explicit `head()` first, otherwise it runs the matching GET pipeline
once and returns its status and headers without a body. Disable this for one
route with `@route(path, { headFallback: false })`. OPTIONS on an undeclared
path returns `404`; known-path method misses also return `404` by default. Set
`new Rossa({ methodNotAllowed: true })` to return an empty `405` and `Allow`.
Register one un-decorated `Methods` controller with `app.registerFallback()` to
serve GET/HEAD document misses within the app's `basePath`.

Useful response methods include `text`, `html`, `json`, `success`, `error`,
`redirect`, `redirectLocal`, `null`, `file`, and `fileServer`. Route parameters
are exposed as strings on `ctx.params`; query parameters are available from
`ctx.req.query`. Guards may place validated values on `ctx.query`, `ctx.body`,
or `ctx.form`.

`redirect(url)` forwards any target by contract. When the destination comes from
user input, use `res.redirectLocal(url)` or check it with the exported
`isLocalRedirectTarget(url)`: only origin-relative targets pass, and an invalid
target answers `400 {"success":false,"error":"Invalid redirect target"}` with no
`Location`.

For SSE, a GET request whose `Accept` header allows `text/event-stream` routes
to `event`. Return `res.event.asyncStream(...)`, `res.event.eStream(...)`, or
`res.event.readableStream(...)`; these require a live Bun server. SSE responses
are identity-encoded — the helpers drop any negotiated `Content-Encoding` — so
browsers and Bun `fetch` decode frames without an `Accept-Encoding: identity`
override.

## Guards

Use `app.use(...)` for application-wide guards. Use the `@use(...)` decorator
on a controller class or individual method for narrower scope. A guard factory
is configured first, then the returned guard is passed to `use`:

```ts
import { Methods, Rossa, contentType, rateLimit, route, use } from "rossa";

const app = new Rossa();
app.use(rateLimit({ max: 60, windowMs: 60_000 }));

@route("/api")
@use(contentType("application/json"))
class Api extends Methods {
  get() {
    return Response.json({ ok: true });
  }
}
```

`app.use` prepends guards, so a guard registered later runs earlier. Place
wrapper guards such as `errorHandler` and `security` before the work whose
response they should wrap.

`urlencoded()` and `multipart()` cap bodies at the same 1 MiB default as
`json()` and answer `413` when over; pass `{ maxSize }` to change the limit.

The public entry point exports guard factories for authentication
(`authBearer`, `apiKey`, `auth`, `authorize`), caching (`smartCache`), content
type, cookies, CORS, CSRF, error boundaries (`errorHandler`), headers, IP
filtering, JSON body validation, required JSON keys (`keys`), JWT (`jwtAuth`,
`jwtRefresh`, `jwtRotate`), logging (`logger`, `loggerFN`), multipart and
URL-encoded forms, query and form validation, rate limiting, sanitization,
security headers, sessions, static files, timeouts, and URL validation. Define
reusable custom guards with `createGuard`. See [`doc/guards.md`](doc/guards.md)
for guard behavior and examples.

Sessions accept the service or `{ auth, readonly }`, can be typed with
`session<TData>()` plus `SessionContext<TData>`, and expose
`ctx.session.rotate()` after login. JWT guards expose refresh claims in
`ctx.data.jwtRefreshData`, reject refresh failures with `error_code`
(`invalid`, `expired`, `reused`) and `WWW-Authenticate: Bearer`, and require
`jwtAuth` before `jwtRefresh` on combined routes.

### Rejection and response defaults

- `security()` adds `Referrer-Policy: strict-origin-when-cross-origin`,
  `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`. CSP, HSTS, and
  the other policies are opt-in.
- `sendError()` returns JSON `{ success: false, error }` and only the headers
  you pass. **Behavior change:** it no longer adds
  `Access-Control-Allow-Origin: *`; the `cors` guard owns CORS.
- The `errorHandler()` guard returns a plain-text `500`
  `Internal Server Error`, not JSON.
- A per-call guard `code` overrides the factory default
  (`createGuard(..., { code: 403 })(options, { code: 451 })` answers `451`).

## Static files

Rossa recognizes these extensions by default: `.js`, `.css`, `.html`, `.htm`,
`.mjs`, `.cjs`, `.jsx`, `.tsx`, `.xml`, `.xhtml`, `.jpg`, `.jpeg`, `.png`,
`.gif`, `.webp`, `.avif`, `.bmp`, `.tiff`, `.svg`, `.txt`, `.ico`, `.woff`,
`.woff2`, and `.json`. Add application-specific extensions once for the whole app:

```ts
const app = new Rossa({ fileExtensions: [".pdf", "wasm"] });
```

Dotted and undotted forms normalize (`["mp4", ".webm"]` is equivalent to
`[".mp4", ".webm"]`), matching is case-insensitive, and additions extend the
built-in list instead of replacing it. `req.isFile` checks the composed list.

**Media and binary assets are deliberately not in the default set.** Files such
as `.mp4`, `.mp3`, `.webm`, `.ogg`, `.wav`, `.wasm`, `.pdf`, and `.m4a` are
not recognized until you add them. An unrecognized path passes through the
static guard to routes and any registered document fallback; it may therefore
receive a document response instead of the asset.

`staticFiles({ prefix, root, extensions })` scopes a mount to a subtree, with a
dedicated root, and extends the recognized extensions for that mount only:

```ts
app.use(
  staticFiles({ prefix: "/media", root: "./media", extensions: [".mp4"] }),
);
```

When the static guard handles a recognized path but the asset is missing, it
returns an empty 404 with `Cache-Control: no-store` and does not cache the missing file in Rossa's static cache.
Mount-specific extensions affect that mount's discovery, not `req.isFile`
elsewhere.

The guard serves GET and HEAD together, so it needs no `head()` pairing. A
`res.fileServer()` catch-all does:

```ts
@route("/:file")
class PublicFiles extends Methods {
  get({ req, res }: ctx): Promise<Response> | Response {
    if (req.isFile) return res.fileServer();
    return res.null(404);
  }

  // Dispatch is slot-exact, so HEAD reaches this method, not get().
  // Mirror GET's status and headers with an empty body.
  async head({ req, res }: ctx) {
    if (!req.isFile) return res.null(404);
    const response = await res.fileServer();
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  }
}
```

The static server checks resolved paths against the configured root (including
symlink resolution), caches small files, and supports ETags. Files up to 50 KiB
stay in memory, but each request revalidates the cached entry with a cheap
size/mtime `stat` and evicts it on mismatch, so an edited asset is visible right
after the rewrite instead of after the 15-minute TTL. Larger files are stat'd
fresh on every request and carry a weak `ETag`, `Last-Modified`, and
`Cache-Control` without being buffered. `If-None-Match` accepts `*` and
comma-separated ETag lists under weak comparison and answers `304`; those `304`
responses carry `Vary: Accept-Encoding` when the app negotiates encoding. Pass
`dev: true` (requires `root`) to disable the small-file cache entirely:

```ts
app.use(staticFiles({ root: "./public", dev: true }));
```

See [`doc/features.md`](doc/features.md#static-files).

### Serving a single file

`res.file(file, meta?, extraHeaders?)` sends a Bun file or a `Uint8Array`. Bun
files support byte ranges: a satisfiable `Range` answers `206` with
`Content-Range`. Range slices are always identity-encoded — no
`Content-Encoding` — which keeps media seeking working through the negotiated
encoder. The `bytes` unit is matched case-insensitively, and a multi-range
header such as `bytes=0-1,5-6` serves the first satisfiable range as a normal
single-part `206` (no `multipart/byteranges`) instead of answering `416`. A
`416` keeps `Content-Type`, `Accept-Ranges`, and
`Content-Range: bytes */<size>`.

`FileMeta` accepts `ranges: true` to opt byte ranges in for a `Uint8Array` body
(same single-range behavior as a Bun file); without it, buffers keep
`Accept-Ranges: none`. `etag` and `lastModified` (milliseconds) are optional
validators: when set, they are emitted and enable conditional GET.
`If-None-Match` (`*`, lists, weak comparison) beats `Range` and returns `304`;
`If-Modified-Since` is honored when no ETag matches; `If-Range` (entity-tag or
HTTP-date form) serves the full `200` on mismatch, and unavailable validators
are ignored. Validators are opt-in, so nothing changes when `meta` omits them.

A missing BunFile answers the framework JSON envelope
`{"success":false,"error":"File Not Found"}` (status `404`). Responses whose
body depends on `Accept-Encoding` carry `Vary: Accept-Encoding`, and range
responses never advertise `Content-Encoding`.

## WebSockets

Decorate a `Websocket` subclass with `@wss(path)` and register it with
`app.registerWSS`. Its `open`, `message`, `close`, and `drain` methods handle the
connection lifecycle. Guards on the WebSocket route can place verified identity
in `ctx.data`; Rossa carries that data to `this.contextData` before calling
`open`. `capacityTopics(ctx)` receives the full request context before upgrade;
the long-lived lifecycle hooks use connection state instead. Copy values such
as `ctx.session` or `ctx.jwtData` into `ctx.data` in a guard if the controller
needs them after the handshake.

```ts
import { Rossa, Websocket, wss } from "rossa";
import type { wssMessage } from "rossa";

const app = new Rossa();

@wss("/chat")
class Chat extends Websocket {
  open() {}
  message(message: wssMessage) {
    this.send = JSON.stringify(message);
  }
  onClose(code: number, reason: string) {}
}

app.registerWSS(Chat);
app.serve(
  { port: 3000 },
  {
    maxPayloadLength: 64 * 1024,
    messageRateLimit: { max: 60, windowMs: 10_000 },
    backpressureLimit: 1024 * 1024,
    closeOnBackpressureLimit: true,
  },
);
```

`messageRateLimit` is optional and counts inbound messages independently for
each socket using a fixed time window. When a socket exceeds its limit, Rossa
closes it with code `1008`. `maxPayloadLength`, `backpressureLimit`, and
`closeOnBackpressureLimit` are Bun options. `drain()` runs after Bun drains
buffered outbound data.

`onClose(code, reason)` is the disconnect lifecycle hook; it runs before
`manager.cleanup()`. Close from app code with `this.terminate(code, reason)`
(default `1000`) or `this.ws.close(...)`. The former `close()` hook is a
deprecated alias — override `onClose()` in new code.

To reject a full room before the handshake, override `capacityTopics(ctx)` with
the topics the socket will join. A full topic answers the upgrade with `503`
instead of opening a socket that cannot subscribe. Topics declared after the
handshake keep the `subscribe()` throw.

`this.manager` is a per-connection `subManager` backed by the process-wide
`WSSMAN` singleton. Use it to subscribe to topics, broadcast, inspect members,
set admin flags, and configure room capacity or payload limits. Broadcast
results report each topic as `sent`, `backpressured`, `dropped`, or `oversize`;
`backpressured` is Bun's `-1`-only status and cannot be forced by app code.

`Websocket<TData, TIdentity>` types per-connection state on `this.data`, the
guard identity on `this.user`, and the handshake query on `this.query`.
`broadcast(topics, data, { includeSelf: true })` also delivers the frame to the
publishing socket, `members(topic)` returns a typed `{ id, nickname, userId? }`
list, `WssConfig.presence` emits join/leave frames automatically, and
`WssConfig.history` persists and replays frames through an application
`TopicHistoryStore`.

For the handshake, frame parsing, lifecycle, and sample chat message contract,
see [`doc/websockets.md`](doc/websockets.md).

## MCP (Model Context Protocol)

Rossa integrates an MCP server over Streamable HTTP. The current qualified
contract is POST JSON-RPC requests with JSON or SSE replies for tools. The
installed SDK also exposes resources and prompts, but this release evidence
does not qualify those capabilities. Extend `McpController` and register the
decorated class:

```ts
import { McpController, McpServer, Rossa, authBearer, mcp, use } from "rossa";
import type { ctx as RossaContext } from "rossa";

const app = new Rossa();

@mcp("/mcp", { origin: "https://app.example.com" })
@use(authBearer(async (_ctx, token) => token === process.env.MCP_TOKEN))
class Assistant extends McpController {
  build(server: McpServer, ctx: RossaContext) {
    server.registerTool(
      "echo",
      { description: "Echo a fixed value" },
      async () => ({
        content: [{ type: "text", text: `Request: ${ctx.req.method}` }],
      }),
    );
  }
}

app.registerMCP(Assistant);
```

Pass multiple decorated controllers to `registerMCP` in one call when needed;
each controller uses its own path and Origin settings from `@mcp`.
`build(server, ctx)` receives the Rossa request context after global and class
guards run. Capture authenticated state in tool callbacks for request-level
authorization and tenant-scoped data access.

`origin` accepts full origins, bare hostnames, or scheme wildcards
(`"https://*"` allows any https origin and rejects http, `"http://*"` the
reverse, and `"moz-extension://*"` keeps the SDK's extension behavior). Requests
without an `Origin` header always pass. POST is served, GET and DELETE return
`405`, and OPTIONS/HEAD return `404`. Global `app.use(...)` guards run before
class-level `@use(...)` guards, which run before Origin validation and the SDK
handler. Re-registering the same path replaces the endpoint and its class guard
policy. Header-only guards such as `cors()` do not decorate the SDK's response.
The `origin` option validates MCP request origins; browser CORS response headers
need separate handling at a proxy. This protocol path is tested with
handcrafted HTTP/JSON-RPC requests, not an independent client library.

See the [MCP chapter](doc/features.md#mcp-model-context-protocol) and the
[official TypeScript SDK docs](https://ts.sdk.modelcontextprotocol.io/v2/).

From a source checkout, `bun run examples/mcp/server.ts` starts the sample notes
server backed by Rossa's SQLite repository. It exposes `add-note`, `list-notes`,
and `search-notes`; the complete API and authorization contract is described in
the MCP chapter above.

## Test requests without starting a server

`app.test(request)` runs a `Request` through the same router pipeline and
returns a `Response`. The request and response chapter covers this socketless
testing path.

```ts
const response = await app.test(
  new Request("http://localhost:3000/api", { method: "GET" }),
);
console.log(response.status, await response.text());
```

## Public exports

`src/index.ts` exports `Rossa` and its option types; `Methods`, `RouterManager`,
`route`, and `wss`; guard factories with `use` and `createGuard`; `ctx`, `Req`,
`Res`, and `sendError`; WebSocket classes and `WSSMAN`; MCP (`McpController`,
`McpServer`, `mcp`); authentication (`JWTAuthService`, `JwtEngine`,
`SessionAuthInterface`, `ServerSide`, and the session/JWT types), database, and
`Field`/`Scope` APIs. `JWTAuthService.sign(payload, lifetimeSeconds?)` accepts a
per-call lifetime; the lower-level `JwtEngine.signSeconds` is exported too.

The 0.1.5 surface adds the database types `FindManyOptions`, `DbSchemaOptions`,
and `DbSchemaIndex`; the WebSocket types `WssSocketData`, `TopicMember`,
`TopicPresenceEvent`, `TopicPresenceFrame`, `TopicBroadcastOptions`,
`WssHistoryConfig`, `WssPresenceOptions`, and `TopicHistoryStore`, plus
`DEFAULT_TOPIC_HISTORY_LIMIT`; the request/response types `AutoBodyOptions`,
`AutoBodyResult`, and `CookieOptions`; and the CSRF types `CsrfOptions`,
`CsrfIssueOptions`, and `CsrfIssuedToken`. See
[`doc/features.md`](doc/features.md) for names.

The 0.1.6 surface adds `StaticFilesOptions.dev` and the optional `res.file()`
metadata fields `ranges`, `etag`, and `lastModified`.

The 0.1.7 patch adds class-level MCP guards, passes request context into
`McpController.build(server, ctx)`, and adds variadic
`RouterManager.registerMCP(...ControllerClasses)`. Register decorated
`McpController` classes, and configure allowed origins with
`@mcp(path, { origin })`.

## Documentation and examples

| Document                                                   | Contents                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------- |
| [`doc/features.md`](doc/features.md)                       | Complete feature and API reference.                        |
| [`doc/guards.md`](doc/guards.md)                           | Guard behavior, ordering, and custom guards.               |
| [`doc/schema.md`](doc/schema.md)                           | Built-in `z` schemas, inference, parsing, coercion, and JSON Schema. |
| [`doc/websockets.md`](doc/websockets.md)                   | WebSocket client contract, lifecycle, and limits.          |
| [MCP TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/) | Official MCP server docs for tools, resources, and prompts. |
| [`doc/session-auth.md`](doc/session-auth.md)               | Session service implementation and login backend example.  |
| [`doc/versioning-and-compatibility.md`](doc/versioning-and-compatibility.md) | 0.2.x compatibility intent, migration baselines, and release checks. |
| [`doc/release-checklist.md`](doc/release-checklist.md) | Required v0.2.0 candidate, roadmap, security, platform, package, migration, and approval gates. |
| [`doc/roadmap-v0.2.md`](doc/roadmap-v0.2.md) | Maintained guide to Rossa’s capabilities, acceptance guidelines, and support limits. |
| [`doc/design-principles.md`](doc/design-principles.md) | Naming conventions and explicit registration boundaries. |
| [`doc/db.md`](doc/db.md)                                   | Repository, schema, dialects, and schema synchronization.  |
| [`doc/field-scopes.md`](doc/field-scopes.md)               | Typed `Field` decorators and shared [`Scope`](doc/scopes.md) values. |
| [`doc/routing-style.md`](doc/routing-style.md)             | Route registration and matching model.                     |
| [`doc/production-support.md`](doc/production-support.md)     | Qualified deployment envelope, support matrix, and upgrade policy. |
| [`doc/websockets.md`](doc/websockets.md)              | Group chat, direct message, and WebSocket client contracts. |

Run the sample with `bun run test.ts`.

## Load harness

Run the local WebSocket load harness with `bun run test:load`. It reports
fan-out delivery, latency percentiles, publish statuses, and RSS change.
Configure it with `BENCH_CLIENTS`, `BENCH_DURATION_SECONDS`,
`BENCH_MESSAGES_PER_SECOND`, `BENCH_DELIVERY_TIMEOUT_MS`, or
`BENCH_BACKPRESSURE_LIMIT`. It is a benchmark, not a capacity guarantee.
WebSocket rooms, rate-limit counters, and the small-file cache are process-local;
multi-instance deployments need shared pub/sub, membership state, and rate
limiting.
