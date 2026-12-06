# Request guards

Guards run in the request pipeline and can validate a request, add data to its
context, or wrap the response from later guards and route handlers. A guard
factory takes its options and returns the function used by the router.

## Using guards

Register a guard for the whole application with `app.use`, or use the `@use`
decorator on a controller class or handler method:

```ts
import { contentType, rateLimit, use } from "rossa";

app.use(rateLimit({ max: 60, windowMs: 60_000 }));

@use(contentType("application/json"))
class ApiController {
  // Route handlers
}
```

`app.use` prepends guards to the global pipeline, so a guard registered later
runs earlier. Put wrapper guards such as `errorHandler` and
`security` before the work whose response they should wrap. Use the second
argument to a guard factory to override its default error fields, including the
HTTP status (`code`), message, headers, or redirect. Any field you omit keeps
the factory default; `code` finally falls back to `400`.

Global `app.use` registration order is the ordering API. Each call inserts its
guards at the start of the global chain, so the most recently registered guard
runs first. The same rule is already used by the guard recipes and preserves
their existing behavior. There is no separate append/prepend group API.

Class guards run parent-to-child in each class's decorator order. Method guards
are merged after the class slots in bottom-up decorator order. A method guard
with the same explicit ID as a class guard replaces that class slot. Guards on
an inherited method remain with that method; an override uses the new method's
decorators. Returning a response short-circuits downstream guards and the
handler. For wrapper behavior, await `next()` once and return its response.
Calling `next()` more than once currently re-enters downstream work and may
repeat side effects. That misuse has no supported outcome.

Always invoke the guard factory: write `@use(deny())`, not `@use(deny)`. The
pipeline rejects an un-invoked factory with a 500 and a console error naming the
mistake, rather than silently serving a default page. Custom factories follow
the same rule, so register `createGuard(...)(...)`, not `createGuard(...)`.

## Creating a custom guard

Use `createGuard<TOptions>()` to define reusable request logic. Its handler
receives `(ctx, next, options, errorConfig)`. The call to `createGuard` returns
a factory; calling that factory with options creates the guard function you
register with `app.use` or `@use`.

This example checks a tenant header against an allowlist and stores the
validated tenant ID on `ctx.data` for downstream guards and handlers:

```ts
import { createGuard, sendError, use } from "rossa";

const requireTenant = createGuard<{ allowedIds: string[] }>(
  async (ctx, next, options, errorConfig) => {
    const tenantId = ctx.req.headers.get("x-tenant-id");
    if (!tenantId || !options.allowedIds.includes(tenantId)) {
      return sendError(errorConfig);
    }

    ctx.data.tenantId = tenantId;
    return await next();
  },
  {
    id: "require-tenant",
    code: 403,
    message: "Tenant is not allowed.",
  },
);

// Register it for the whole application:
app.use(requireTenant({ allowedIds: ["tenant-123"] }));

// Or apply a configured instance to a controller or route method:
@use(requireTenant({ allowedIds: ["tenant-123"] }))
class TenantController {}
```

When an application has stable request contracts, annotate the handler context
explicitly as `ctx<Params, Session, Body, Query, Form, JwtClaims, AppData>`.
The first five positions retain their existing meaning; the trailing types
cover `ctx.jwtData` and `ctx.data`. `ctx.req.headers` remains the raw `Headers`
object, so reading a header does not validate or narrow its value. Guards and
decorators do not infer handler context types from their schemas; install the
matching runtime validation and use the corresponding explicit type. Response
output is separate from request context and can be checked with the opt-in
`responseSchema({ status: schema })` guard; it does not infer a handler return
type.

The second argument to the returned factory overrides any default error field
for a particular use, including `code`:

```ts
app.use(requireTenant({ allowedIds: ["tenant-123"] }, { code: 451 }));
```

**Behavior change:** a per-call `code` now wins over the factory default. Omitted
fields still fall back to the default config, then to `400` for `code`; the
message defaults to `"Request Failed"` and `headers` are shallow-merged. Use
`sendError(errorConfig)` when rejecting so the merged status, message, and
headers are applied. Return or await `next()` to continue the pipeline, and
avoid calling it more than once.

## Request data and validation

| Guard | Use | Behavior |
| --- | --- | --- |
| `cookies(name)` | Require a cookie | Continues when the named cookie exists in the request's `Cookie` header; returns 401 when it is missing. The value remains available through `ctx.req.cookies.get(name)`. |
| `multipart()` | Multipart forms | Parses `multipart/form-data` into `ctx.form`; uploaded values remain `File` objects with their declared MIME type and repeated names become arrays. Bodies are capped at 1 MiB by default and answer `413` when over; pass `{ maxSize }` to change it. |
| `urlencoded()` | HTML forms | Parses `application/x-www-form-urlencoded` into `ctx.form`; repeated names become arrays. Pass `{ strict: true }` to reject malformed percent-encoding and NUL bytes. Bodies are capped at 1 MiB by default and answer `413` when over; pass `{ maxSize }` to change it. |
| `json(schema)` | JSON body | For POST, PUT, and PATCH, checks the content type and 1 MiB default size limit, parses and validates JSON, and puts the validated result on both `ctx.body` and `ctx.req._json`. The schema must be a `z.object(...)` schema. |
| `keys(names)` | Required body fields | Parses JSON with `ctx.req.json()`, checks top-level keys, then puts the body on `ctx.body`. It does not validate field types. Pass `{ maxSize }` as its second argument to cap the body; omission preserves unbounded behavior. |
| `validateQuery(schema)` | Query validation | Coerces and validates query values, then stores the result in `ctx.query`. Duplicate query names are reduced to their last value. |
| `validateForm(schema)` | Form validation | Parses and validates form values, then stores the result in `ctx.form`. Duplicate field names are reduced to their last value. Pass `{ maxSize }` as its second argument to cap the body; omission preserves unbounded behavior. |
| `validateUrl(options)` | URL limits and rules | Checks URL/query length, duplicate or disallowed query keys, regex rules, malformed encodings, null bytes, and traversal markers in both the pathname and decoded query string. Defaults are 2,048 URL characters and 1,024 query characters. |
| `contentType(rule)` | Content type | Accepts a MIME type, list of MIME types, or a synchronous check function. Parameters such as `charset` are ignored during matching. |

Example schema validation:

```ts
import { json, use, validateQuery, z } from "rossa";

const createUserSchema = z.object({
  name: z.string().trim().min(1),
});
const pageSchema = z.object({
  page: z.coerce.number().int().min(1),
});

@use(json(createUserSchema))
class UserController {}

// For a query route, use @use(validateQuery(pageSchema)).
```

See the [schema guide](schema.md) for the `z` namespace, supported rules,
coercion, output inference, and parsing behavior.

`json(schema)` stores validated data in both `ctx.body` and `ctx.req._json`;
`keys(names)` stores it in `ctx.body`. Read `ctx.body` in handlers;
`ctx.req._json` remains supported for existing code. When `json(schema)` has
already written `ctx.body`, `sanitize()` updates both views in place so they stay
identical.

`keys(names, { maxSize })` and `validateForm(schema, { maxSize })` apply an
opt-in byte cap to their JSON or form read. `maxSize` must be a positive safe
integer; an over-limit body returns `413` and does not continue to the next
guard. Omitting it preserves their unbounded legacy behavior. The same
`maxSize` option is available in the second error-config argument to
`csrf(options, { maxSize })` when double-submit mode reads a JSON or form body.
For form bodies, CSRF caps a clone so a later form parser can still read the
original stream. If FormData was already parsed and cached, it is reused and
the original wire size cannot be checked retroactively. Header-mode CSRF does
not consume a body.

The `json(schema)` guard also accepts `maxDepth` and `maxNodes` in its error
configuration. Both must be positive safe integers when present. Depth counts
the root object/array as 1 and increases for nested containers; nodes count the
root plus each property value and array entry. A structural limit returns
`413` before schema validation. Neither setting has a finite default.

Schema-backed `json`, `validateQuery`, and `validateForm` guards preserve their
existing error response bodies by default. Pass `{ includeIssues: true }` as
the second argument to include safe structured validation details:

```ts
@use(json(createUserSchema, { includeIssues: true }))
class CreateUserController {}
```

The response then adds `details.issues`, whose entries contain only the stable
schema `code`, `path`, and `message`. Rejected values and raw request payloads
are never included. The option affects schema validation failures only;
malformed input handling and redirects keep their existing behavior. See the
[schema guide](schema.md#parse-and-handle-issues) for issue codes and the
Standard Schema shape.

### Strict URL-encoded parsing

By default `urlencoded()` keeps the lenient `Request.formData()` behavior and
passes malformed input through verbatim. `urlencoded({ strict: true })` rejects
a `%` that is not followed by two hex digits (`%ZZ`, a bare `%`) and any NUL byte
with the guard's merged error config (`400` and its default message unless
overridden):

```ts
@use(urlencoded({ strict: true }, { code: 422, message: "Malformed form" }))
class SignupController {}
```

Strict mode reads the body once and rebuilds the same `FormData` entries, so
repeated fields and `+`/percent decoding keep working. `validateForm(schema)` is
unaffected by the option and still performs its own validation.

### Body size caps

`urlencoded()` and `multipart()` default to the same 1 MiB (`1048576` byte)
limit as `json()`. A larger body is answered with `413` and `json()`'s limit
message before the handler runs. The guard checks the declared
`Content-Length` first and the bytes actually received second, so an absent or
understated header cannot bypass the cap. Pass `maxSize` to change it:

```ts
@use(urlencoded({ maxSize: 64 * 1024 }))
class SmallForm {}

@use(multipart({ maxSize: 5 * 1024 * 1024 }))
class Uploads {}
```

The limit applies to the whole request body, not to individual fields. Uploads
that need more must raise `maxSize` explicitly.

`multipart({ maxParts })` optionally limits all fields and files after Bun has
parsed the bounded body into `FormData`. It must be a positive safe integer;
exceeding it returns `413` before `ctx.form` is assigned. This counts accepted
entries, but does not prevent allocation while FormData is being constructed.
There is no finite default part limit.

### Uploaded file types

`multipart()` preserves the `Content-Type` declared by each part, even though
Bun's `request.formData()` currently reports `File.type` as empty. Names,
sizes, and bytes are unchanged. Bun's `File` constructor adds
`;charset=utf-8` to parameterless text-ish types such as `text/plain` and
`application/json`, so compare with a prefix or parse parameters when matching
those types; explicit parameters such as `text/csv;header=present` are kept as
declared.

## Authentication and access

| Guard | Use | Behavior |
| --- | --- | --- |
| `authBearer(check)` | Custom bearer validation | Reads `Authorization: Bearer <token>` and calls `check(ctx, token)`. The check may be async. |
| `apiKey(check)` | API key validation | Reads `x-api-key` and calls `check(ctx, key)`. |
| `auth(checks)` | Validate several headers | Takes a map of header names to sync or async validators; every listed header must be present and pass. |
| `jwtAuth(service)` | JWT access token | Calls `service.verify(token)` and stores decoded claims in `ctx.jwtData`. Every rejection is a `401` with `WWW-Authenticate: Bearer`. |
| `jwtRefresh(service)` | Refresh token | Reads `x-refresh-token`, claims it once, issues a replacement pair in `ctx.data.jwtTokens`, and stores claims in `ctx.data.jwtRefreshData`. Mount after `jwtAuth` on combined routes, or use `jwtRotate`. |
| `jwtRotate(service)` | Access + refresh rotation | Verifies an `Authorization` token when present, then claims the refresh token and issues a replacement pair. A failed access token returns `401` without claiming the refresh token. |
| `session(service)` | Session lifecycle | Loads the session into `ctx.session`, runs downstream work, and persists or deletes session changes afterward. Accepts `{ auth, readonly }` and a typed data parameter. With no session cookie it creates an anonymous session. |
| `requireSession(validator?)` | Verified session | Use after `session(service)`; continues only for a store-backed session — a validly signed cookie whose row exists and is not expired. Anonymous, forged, unknown-ID, and expired sessions get 401 "Authentication required" by default. An optional validator adds an identity check, e.g. `requireSession((s) => typeof (s as any).userId === "number")`. |
| `authorize(check)` | Authorization | Runs a sync or async policy callback with `ctx`; returns 403 by default when it denies access. Use after authentication. |
| `csrf(options?)` | CSRF token check | On POST, PUT, PATCH, and DELETE, compares a request token with the `csrf_token` cookie. Header mode (default) reads `x-csrf-token`; `{ mode: "double-submit" }` reads a JSON or form body field instead (default `csrf_token`). An optional second error-config argument `{ maxSize }` caps that body read. Issue the cookie with `csrf.issue(ctx)` or set it yourself. |

```ts
import {
  authorize,
  jwtAuth,
  use,
  type JWTAuthService,
} from "rossa";

declare const jwtService: JWTAuthService<{ role: string }>; // initialized by the app

@use(jwtAuth(jwtService), authorize((ctx) => ctx.jwtData.role === "admin"))
class AdminController {}

// @use(session(sessionService))
```

`authorize` only evaluates the callback; it does not establish identity. Make
authentication run first and put role, scope, or ownership checks in the
authorization callback. The session guard creates an anonymous session when
there is no valid session cookie, so check an application identity such as
`ctx.session.userId` explicitly in `authorize` when a route requires login.
For JWT routes, declare `jwtAuth(service)` before `authorize(...)` in the same
`@use` call. Missing or invalid credentials then stop with 401 before the
authorization callback runs; a valid identity that fails policy gets 403, and
only an authorized request reaches the handler. The admin route in
`examples/guard-layers/server.ts` uses this order. The
`test/Routing/auth-authorization-order.test.ts` test asserts missing, invalid,
denied, and authorized traces.

`deny(config?)` is the hard-blocking complement of `authorize(check)`, which
continues when its callback allows: `deny` rejects the request unconditionally,
optionally only for matching requests through its `when` predicate.

Compose `requireSession()` after `session(service)` to require a store-verified
session rather than an anonymous one:

```ts
@use(session(sessions), requireSession())
class AccountController {}

// Optional identity refinement:
// @use(session(sessions), requireSession((s) => typeof (s as any).userId === "number"))
```

Without a cookie, `session()` creates a new session; once the handler writes
data the row is saved and the cookie is attached. `requireSession()` allows only
a session whose signed cookie matches a store row that has not expired. Use it
instead of `cookies("session")`, which only checks that a cookie is present and
would accept a forged session ID. If a handler deletes the last session key, the
row is deleted, the cookie is cleared, and later requests are anonymous again,
so `requireSession()` denies them.

### Session mounts, typing, and rotation

`session()` accepts the service instance or a mount object. A readonly mount
loads the session in read-only mode, discards handler writes, and never
persists:

```ts
@use(session({ auth: sessions, readonly: true }))
class PublicPreviewController {}

@use(session<AccountSession>(sessions))
class AccountController {}
```

`SessionContext<TData>` types `ctx.session` with the stored data, so handlers do
not need casts:

```ts
import type { SessionContext } from "rossa";

async profile(ctx: SessionContext<AccountSession>) {
  return ctx.res.json({ userId: ctx.session?.userId });
}
```

Rotate the session identifier after a successful login to defend against
session fixation:

```ts
await ctx.session!.rotate();
ctx.session!.userId = user.id;
```

`rotate()` stages a new signed `sid`; the session guard atomically commits the
final session data and rotation after a successful 2xx/3xx response. An
exception, 4xx/5xx response, or pre-commit abort discards the staged change.
Store conflicts return 409 and store errors return 503 without a session
cookie. A readonly mount ignores rotation with a warning; a hand-built
`new ServerSide()` has no session guard and throws. See the
[session migration guide](session-auth.md) for the versioned store contract.

Session and cookie lifetimes honour fractional days to the millisecond
(`SESSION_LIFETIME: 0.5` is twelve hours); they are independent limits. The
guard prepares cookie headers before committing storage. When `MAX_COOKIE_SIZE`
rejects the cookie it answers with a JSON `500` and does not write the row.
Session commits happen only after downstream returns a 2xx/3xx response.

Replace login and logout data in one call:

```ts
await ctx.session!.reset({ userId: user.id, username: user.name }); // login
await ctx.session!.clear(); // logout
```

`reset(data)` stages a new SID and replaces the final session data; the guard
commits both together after a successful response. The old SID remains valid
until that commit. `clear()` removes every key, so the guard revokes the row
and expires the cookie after a successful response. Both warn and return
without changes on a readonly mount.

### CSRF modes and token issuance

`csrf()` guards unsafe methods only (POST, PUT, PATCH, DELETE). Header mode,
the default, compares the request header (default `x-csrf-token`) with the
`csrf_token` cookie and stays byte-compatible with 0.1.4.

Double-submit mode reads the token from the body instead, which suits HTML
forms and JSON clients that cannot set custom headers:

```ts
import { Methods, csrf, route, use, type ctx } from "rossa";

@route("/lab/form")
@use(csrf({ mode: "double-submit" })) // body field defaults to csrf_token
class LabForm extends Methods {
  async post({ res }: ctx) {
    return res.json({ ok: true });
  }
}
```

A request is accepted only when the cookie token, the body token, and any
supplied header token all agree. Multipart and URL-encoded bodies are parsed
from a clone, so a downstream `urlencoded()` or `multipart()` guard can still
read the body. Use `{ bodyField: "custom" }` to read another field.

Mint the matching cookie with the guard helpers:

```ts
@route("/csrf")
class CsrfToken extends Methods {
  get(requestCtx: ctx) {
    const { token } = csrf.issue(requestCtx); // also returns the serialized cookie
    return requestCtx.res.json({ csrfToken: token });
  }
}
```

`csrf.issue(ctx, options?)` returns `{ token, cookie }`: a random UUID (or an
explicit `value`), written through `res.setCookie` with a readable default
(`Path=/`, `HttpOnly` off, `SameSite=Lax`, `Secure` derived from the request
URL). `csrf.token(ctx)` returns just the token. Cookie flags and `cookieName`
are customizable through the option object.

### JWT guards

Access and refresh handling are separate guards. On a combined route mount
`jwtAuth` before `jwtRefresh`; the router runs them in the declared order, so the
refresh guard sees an already-validated access token:

```ts
@use(jwtAuth(jwt), jwtRefresh(jwt))
class SessionController {}
```

`jwtRefresh` stores refresh claims in `ctx.data.jwtRefreshData` and leaves
`ctx.jwtData` untouched when `jwtAuth` already populated it. When an
`Authorization` header is present, it verifies the access token before claiming
the refresh token, so a failed access check does not consume the token the
client still needs. A route that refreshes without an access header can instead
use one guard:

```ts
@use(jwtRotate(jwt))
class RotateController {}
```

`jwtRotate` verifies the access token when present, claims the refresh token,
and issues a replacement pair. When the access token is absent, the refresh
claims become `ctx.jwtData`; when it is present, access claims win in
`ctx.jwtData` and refresh claims remain in `ctx.data.jwtRefreshData`.

Refresh rejections keep the guard's `401` status and message and add a
machine-readable `error_code` of `"invalid"`, `"expired"`, or `"reused"`.
JWT guard failures also send `WWW-Authenticate: Bearer`. `reused` means the
token was validly signed but the store no longer considers it available, so a
client can distinguish a replay from a genuinely expired token. Services expose
`consumeWithReason()` for the same distinction; `consume()` keeps its
claims-or-`null` result.

## Network and security controls

| Guard | Use | Options and behavior |
| --- | --- | --- |
| `cors(options)` | Cross-origin headers | `origin` accepts `"*"`, a string, a list, or a callback; also supports `allowHeaders`, `exposeHeaders`, `credentials`, and `maxAge`. It rejects a supplied origin when it is not allowed, then continues the pipeline (including for OPTIONS requests). |
| `header(rules)` | Required/custom headers | Accepts one header name, a list of names, or a map of names to synchronous validators. |
| `ipFilter(options)` | IP rules | `whitelist` and `blacklist` accept exact IPv4 addresses, IPv4 wildcard patterns, and IPv4 CIDR ranges. |
| `deny(config?)` | Hard denial | Unconditionally denies the request with 403 "Forbidden" by default. Options are `code`, `message`, `headers`, `redirect`, and `when(ctx)` to deny only matching requests and let others continue, e.g. `deny({ when: (ctx) => ctx.req.method === "TRACE" })`. |
| `rateLimit(options?)` | Request rate limiting | In-memory per-process counter keyed by IP, method, and path. Defaults: 100 requests per 60 seconds; can add rate and retry headers. |
| `sanitize(options?)` | Parsed request values | Escapes HTML-sensitive characters in strings in `ctx.query`, `ctx.form`, `ctx.body`, and parsed JSON by default. A custom `sanitizeString` and per-area switches are available. Continue context-aware output encoding when rendering. |
| `security(options?)` | Response security headers | Adds `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY` by default. CSP, HSTS, and the Cross-Origin/Permissions policies are opt-in; any header can be set or removed with `false`. |
| `csrf(options?)` | Cross-site request forgery | See Authentication and access. |

Example URL/IP/security setup:

```ts
import { ipFilter, security, use, validateUrl } from "rossa";

app.use(security());
app.use(ipFilter({ blacklist: ["203.0.113.7"] }));

@use(validateUrl({ noDuplicates: true, maxQueryLength: 512 }))
class SearchController {}
```

`deny()` needs no configuration for a blanket block, but accepts a custom
response such as `deny({ code: 503, message: "Under maintenance" })`. Add a
`when` predicate to deny only part of the traffic, for example
`deny({ when: (ctx) => ctx.req.method === "TRACE" })`.

### How `validateUrl()` checks a request

`validateUrl()` runs before the route handler. With no options, it allows URLs
up to 2,048 characters and query strings up to 1,024 characters, and checks for
malformed percent escapes, null bytes, and traversal markers in both the
pathname and the decoded query string. Query allowlists, denylists, duplicate
checks, and value patterns are opt-in.

```ts
app.use(
  validateUrl({
    maxUrlLength: 300,
    maxQueryLength: 120,
    allowedKeys: ["page", "sort"],
    disallowedKeys: ["debug"],
    noDuplicates: true,
    patterns: {
      page: /^\d{1,3}$/,
      sort: /^(name|price)$/,
    },
  }),
);
```

With those rules, these URLs pass the URL guard:

```text
/products?page=2&sort=price
/products?sort=name
```

These requests fail, for the indicated reason:

| URL | Result |
| --- | --- |
| `/products?page=1&page=2` | Rejected because `noDuplicates` is enabled. |
| `/products?page=abc` | Rejected because `page` does not match its regular expression. |
| `/products?sort=recent` | Rejected because `sort` does not match its regular expression. |
| `/products?debug=true` | Rejected because `debug` is not allowlisted; it is also explicitly disallowed. |
| `/products?filter=active` | Rejected because `filter` is not in `allowedKeys`. |
| `/files/../private` | Rejected as path traversal. |
| `/files/%252e%252e/private` | Rejected after repeated decoding reveals `../`. |
| `/search?q=%ZZ` | Rejected as malformed percent-encoding when path sanitization is on. |
| `/search?next=../private` | Rejected as query traversal (decoded `../`). |
| `/search?next=%252e%252e%252fprivate` | Rejected after repeated decoding of the query. |

`allowedKeys` examines parameter names, and each configured `patterns` rule
checks every value for that name. A pattern does not require its key to be
present; use a separate validation rule if the parameter is mandatory.

**Behavior change:** traversal markers are now rejected in the decoded query
string as well as the pathname, so a query value containing `../`, `..\`, or
`/..` returns `400` under the defaults. Set `sanitizePaths: false` to disable
the decode, null-byte, and traversal checks for both places; URL length and query
rules still run. Reports that only used the pathname can therefore see new `400`
responses for traversal-like query data. Rejecting the value is intentional:
query data can also reach filesystem or template sinks.

The guard rejects suspicious requests; it does not rewrite or sanitize them.
It also does not validate route parameter formats, so validate IDs in the
handler or with a route-specific guard.

The IP matcher currently handles IPv4 formats. A matching whitelist entry
allows the request immediately, but a non-matching address is not rejected by
the current implementation unless it also matches the blacklist. The rate
limiter and cache are process-local and do not share state between server
instances.

## Rejection and framework response shapes

These shapes are stable and safe to assert in application tests.

### `sendError()` and CORS

`sendError(config)` returns `application/json` with `{ success: false, error }`
(plus `details` when supplied) and emits only the headers in `config.headers`,
plus `Content-Type` and `Location` where applicable.

**Behavior change:** `sendError()` no longer adds
`Access-Control-Allow-Origin: *`. Previously every guard rejection advertised a
wildcard CORS grant. The `cors` guard now owns CORS: mount it before the guards
whose rejections a browser must read. To opt in for a single response, pass the
header explicitly:

```ts
return sendError({
  code: 403,
  message: "Forbidden",
  headers: { "Access-Control-Allow-Origin": "https://app.example.com" },
});
```

A CORS rejection is itself a plain `403` JSON error with no wildcard grant.

### `security()` default headers

| Header | Default value |
| --- | --- |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |

`Content-Security-Policy` and `Strict-Transport-Security` are opt-in because
their correct values depend on the application and deployment. The
Cross-Origin-Embedder/Opener/Resource and `Permissions-Policy` headers are also
opt-in. Pass a string to set a header, `false` to remove it, or omit it to keep
the default shown above.

### Inherited OPTIONS and HEAD

Every declared path answers OPTIONS with `204 No Content`, an empty body, and an
`Allow` header listing every method registered for that path, including
`OPTIONS` and implicit `HEAD` when GET is available. OPTIONS on a path with no
route returns `404`.

| Request | Result |
| --- | --- |
| OPTIONS on a declared path | `204`, empty body, `Allow: <effective methods + OPTIONS>`; includes implicit HEAD for GET |
| OPTIONS on an undeclared path | `404` |
| HEAD with a `head` handler | That handler's response (HTTP suppresses the body) |
| HEAD without a `head` handler | Runs GET once unless `@route(path, { headFallback: false })` opts out; result has no body |
| A method with no handler on a declared path | `404` by default; `Rossa({ methodNotAllowed: true })` opts into empty `405` with `Allow` |

Override the inherited `options` method to customize the response. The CORS guard
still owns preflight headers; the inherited handler only advertises methods.

### `errorHandler()` 500 body

The `errorHandler(options?)` guard answers an uncaught downstream error with a
plain-text `500`, not JSON: `Content-Type: text/plain; charset=utf-8` and the
body `Internal Server Error` (or `options.message`). That is a different shape
from a guard rejection, which is JSON via `sendError()`. `onError` replaces both
the status body and the default message.

Without the guard, the core pipeline boundary answers an uncaught error with an
empty `500` (and logs the fixed marker `[rossa] Request failed.` when
`logError` is enabled). Exception text is not included in this framework log.
Application-provided logging formatters remain responsible for their own
redaction. The `onError(error, ctx)` hook receives the original thrown value and
request context; its returned `Response` becomes the response for that request.
The framework does not add a shared error base class: schema, request-body,
database, and WebSocket capacity errors retain their own types and handling
boundaries. See [security boundaries](security-boundaries.md).

## Response and pipeline guards

| Guard | Use | Behavior |
| --- | --- | --- |
| `logger(label?)` | Request logging | Logs method, path, timestamp, and an optional label before downstream work. |
| `loggerFN(formatter)` | Custom logging | Calls the formatter after downstream work with `{ ctx, res, timestamp, method, url }`, then logs a truthy return value. |
| `timeout(milliseconds)` | Downstream wait timeout | Stops waiting after the limit and returns 408 by default. The optional error config can set its response code/message. It does not abort work already running downstream. |
| `smartCache({ ttlMs, maxEntryBytes? })` | In-memory GET cache | Caches cacheable `200` GET responses by full URL, including the query string. Requests with `Authorization`, `Cookie`, or `Range` headers bypass it, as do `no-cache`/`no-store` requests. Responses with `Set-Cookie`, `Content-Range`, a `Vary` member other than `Accept-Encoding`, private/no-store/no-cache directives, or zero max-age are not stored. Encoding-capable apps add `Vary: Accept-Encoding` to identity and compressed responses alike, so the cache stores one representation per emitted `Content-Encoding` (identity included) and serves only a coding the request accepts; a cached identity body never gains a `Content-Encoding`. The store is per-process, capped at 1,000 stored representations, and sweeps expired entries. Optional `maxEntryBytes` skips storing a larger encoded body while still returning the response; omit it for the existing unbounded per-entry behavior. Use only for public responses. |
| `staticFiles(options?)` | Static files | Sends GET and HEAD requests for recognized file paths to a static file server. Without options it is a global mount; use `prefix` and `root` to scope a mount. |
| `errorHandler(options?)` | Error boundary | Catches thrown errors from downstream guards and handlers; returns a plain-text `500` `Internal Server Error` unless `message` or `onError` is supplied. Place it before the work it should catch. |

```ts
import { errorHandler, staticFiles } from "rossa";

app.use(staticFiles());
app.use(errorHandler({ logErrors: true }));
```

Because `app.use` prepends guards, the last registration runs first. In this
example the error guard wraps static serving and route handling.
The core server also has a final error handler for uncaught pipeline errors.

`timeout(milliseconds)` only selects the timeout response after the timer wins
its race with downstream work. The request's `AbortSignal` remains available at
`ctx.req.request.signal`, but the timeout guard does not abort it. A downstream
handler or guard that is still awaiting a promise can continue running after
the 408 (or configured response) has been returned. This is separate from
Bun's `idleTimeout` server option, which Rossa passes through to `Bun.serve()`
and which limits transport inactivity rather than application work duration.
See [request and shutdown lifecycle](request-lifecycle.md#cancellation-boundaries).

Mount `timeout(milliseconds)` with `app.use(...)` for a request-pipeline wait
limit, or with `@use(timeout(milliseconds))` to scope it to a class or method
operation. A timeout response means the wait ended; it does not mean that the
underlying handler work was cancelled. Bun's `idleTimeout` remains a separate
server transport setting. Thrown errors and request-signal aborts are distinct
paths; see the [timeout scopes](request-lifecycle.md#timeout-scopes).

### Static file mounts

`staticFiles(options?)` accepts:

| Option | Type | Behavior |
| --- | --- | --- |
| `prefix` | `string` | Intercepts only paths under this prefix. The decoded pathname is compared at a path-segment boundary, so `/assets` matches `/assets` and `/assets/app.js` but not `/assetsfoo.png`. Non-matching paths call `next()`, so later guards and routes still run. Omit it to intercept every file-like path. |
| `root` | `string` | Serves this mount from its own directory instead of the app-wide `clientPath`. Relative paths resolve against `process.cwd()`; absolute paths are used as-is. With a `prefix`, the prefix is stripped before the lookup, so `/files/logo.png` maps to `<root>/logo.png`. Without a prefix the full request path is used. |
| `extensions` | `string[]` | Additional extensions recognized by this mount, with or without a leading dot. They add to the built-in list, and the app-wide `fileExtensions` setting still applies. |

The default extensions are `.js`, `.css`, `.html`, `.htm`, `.mjs`, `.cjs`,
`.jsx`, `.tsx`, `.xml`, `.xhtml`, `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`,
`.avif`, `.bmp`, `.tiff`, `.svg`, `.txt`, `.ico`, `.woff`, `.woff2`, and
`.json`. Add extensions for the whole app with `fileExtensions`, or for one
mount with `extensions`:

```ts
const app = new Rossa({ fileExtensions: [".pdf", "wasm"] });
app.use(staticFiles({ prefix: "/media", root: "./media", extensions: ["mp4", ".webm"] }));
```

Extensions are normalized with or without a leading dot and matched without
case sensitivity. Both options add to the defaults. The app-wide list controls
`req.isFile`; mount additions also allow that guard to recognize its own paths,
without changing `req.isFile` elsewhere. For example, configure `mp4` before
expecting the mount to discover `/media/video.mp4`.

When the guard handles a recognized missing asset, it returns an empty 404 with `Cache-Control: no-store` and does not store the
missing file in Rossa's static cache. An unrecognized path
passes through to routes and any registered document fallback, which may return
a document response rather than the asset.

Only `GET` and `HEAD` requests are intercepted, and HEAD responses keep the
file headers with an empty body. `prefix` and `root` compose freely, and scoped
mounts keep the full traversal defenses: encoded traversal and symlink escapes
return 403. A bare prefix such as `/files` is not a file-like path, so a
request for it falls through to routes.

A mount without `prefix` intercepts **every** file-like path before route
guards run. Protected files therefore cannot be gated by route guards, and a
route whose path ends in a recognized extension (for example
`/reports/daily.pdf`) is answered by the file server instead of the route. Give
each mount an explicit prefix when it is meant to be scoped.

```ts
import { staticFiles } from "rossa";

// Public assets: a scoped mount that runs before authentication.
app.use(staticFiles({ prefix: "/assets" }));

// Private files: served from their own root, only after authentication.
app.use(staticFiles({ prefix: "/files", root: "./private-files" }));
app.use(authGuard);
```

Because `app.use` prepends, `authGuard` (registered last) runs first, so a
denied request never reaches the `/files` mount. Guard order is the ordering
mechanism: register the authentication guard after the mount it protects. A
global `staticFiles()` with no prefix would run before that guard and serve the
file anyway.

## Schema helper

`rossa` exports a small zod-style `z` API. Build schemas with `z.string()`,
`z.number()`, `z.boolean()`, `z.array(item)`, and `z.object(shape)`, then add
`.min`, `.max`, `.int`, `.email`, `.trim()`, `.optional()`, `.nullable()`, or
`.default(value)`. All modifiers return fresh schemas, so a base schema can be
reused safely. `.trim()` normalizes strings before rules run and in the parsed
output.

```ts
import { json, use, validateQuery, z } from "rossa";

const createUserSchema = z.object({
  name: z.string().min(1).max(64),
  email: z.string().email(),
  role: z.string().default("user"),
});

const pageSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  enabled: z.coerce.boolean().default(false),
});

type CreateUser = z.infer<typeof createUserSchema>;

@use(json(createUserSchema))
class UserController {}

// For a query route, use @use(validateQuery(pageSchema)).
```

`schema.parse(value)` returns parsed data or throws `SchemaError` with
`issues` (`{ path, message }` entries). `schema.safeParse(value)` returns
`{ success: true, data }` or `{ success: false, error }`. Use `z.coerce.*` for
query and form values, which arrive as strings; an empty or non-numeric string
is a validation error rather than `0`. Unknown object keys are stripped from
the parsed output (zod `.strip()` behavior). JSON validation checks parsed
types as provided unless you explicitly use `z.coerce.*`. Every schema also
implements the Standard Schema contract (`~standard`) and exposes
`toJSONSchema()`, so the same values can be handed to tools such as the MCP SDK.
See the [schema guide](schema.md) for the complete supported `z` API and its
type inference and JSON Schema behavior.
