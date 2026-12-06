# Request and connection resource bounds

These limits describe the Bun 1.4.5 support target. Parser guards, `autoBody()`,
and the raw request helpers can enforce opt-in byte caps while reading;
structural complexity remains a separate boundary described below. Rossa also
provides opt-in per-server HTTP request and WebSocket connection admission caps.

Framework-owned in-memory state also has opt-in limits. The `smartCache()`
response cache always evicts above 1,000 entries and can limit each stored body
with `maxEntryBytes`; without that option, legacy response-size behavior stays
unchanged. WSS topic state and queued history writes can be capped through the
second `Rossa.serve()` argument. Those settings apply to the process-wide WSS
manager. Durable session rows and retained topic history remain the configured
adapter's responsibility.

## In-memory response cache

`smartCache({ ttlMs, maxEntryBytes })` accepts an optional positive safe
integer `maxEntryBytes`. The response is still returned normally when its
encoded body is larger than the configured value, but Rossa does not store it.
Rossa reads the cache clone incrementally and cancels that branch after the
first chunk that exceeds the cap. A single source chunk may itself exceed the
limit and be held transiently while it is detected; the option bounds retained
cache entries, not memory used by the original response.
The cache remains process-local, evicts above 1,000 stored representations
(URL plus emitted `Content-Encoding`), and expires entries according to the
guard TTL. `Vary: Accept-Encoding`, which an encoding-capable app adds even to
identity responses, does not block caching; each emitted coding is stored as a
separate representation. The body limit is per entry; with one consistent
configuration, stored body bytes are bounded by 1,000 times that value. Omit
`maxEntryBytes` to keep the existing unlimited per-response size behavior.
Because middleware instances share a cache, entries inserted earlier with a
larger or omitted limit may remain until their TTL or eviction.

## Rossa request body parsers

`json()`, `urlencoded()` and `multipart()` default to 1 MiB. Their `maxSize`
options set the parser-specific byte limit. The guards reject a declared
oversize `Content-Length` early and enforce actual bytes while reading when
length is absent or understated. JSON, both URL-encoded modes and multipart use
the capped reader, which cancels the source on the first over-limit chunk.
Decoded bodies and parsed results still use memory up to the configured cap.

`req.autoBody({ maxSize })`, `req.text({ maxSize })`, `req.json({ maxSize })`,
and `req.form({ maxSize })` apply an actual-byte cap when they read the request
stream themselves. Omit `maxSize` to preserve the raw helpers' legacy unbounded
behavior. The raw `text/json/form` helpers and the `keys`, `validateForm`, and
double-submit `csrf` guard caps require a positive safe integer when supplied.
`autoBody()` retains its legacy resolution: a positive numeric `maxSize` is
used, while an absent or nonpositive value uses its 1 MiB default. The capped
reader cancels an over-limit stream. Raw helpers reject with an internal
body-too-large error, which body-consuming guards map to `413`; `autoBody()`
throws when its configured byte cap is exceeded. These caps do not add a finite
default to raw helpers.

Request helpers cache their results. If decoded text was consumed before a
capped call, the helper checks the cached string's UTF-8 byte size without
rereading. That size cannot recover the exact original wire bytes for invalid
UTF-8. If `req.form()` already parsed and cached `FormData`, a capped call reuses
it because the original wire bytes cannot be recovered; it cannot retroactively
enforce the cap. Call a capped helper before another consumer when the original
stream must be bounded.

## Bun server controls passed through Rossa

`Rossa.serve(serverOptions)` spreads Bun's server options into `Bun.serve()`.
This includes `maxRequestBodySize` and `idleTimeout`. Bun 1.4.5 documents a
128 MiB default for `maxRequestBodySize`. `idleTimeout` defaults to 10 seconds,
accepts 0 through 255 seconds, and 0 disables it. It bounds inactivity rather
than request duration or simultaneous work; long-running active requests are
not an in-flight count limit. Rossa does not set an application-wide body size
or idle timeout by default.

Bun exposes `server.pendingRequests` and `server.pendingWebSockets` as counts,
not configurable admission caps. Rossa can optionally configure
`server.maxConcurrentRequests` in the first argument to `Rossa.serve()`. It
must be a positive safe integer. Once that many HTTP requests are in flight,
additional requests receive 503 before global guards or route handlers run.
The slot lasts through response-body streaming and is released on completion,
cancellation, and thrown failures. The option is omitted by default, so there
is no finite default cap.

## WebSocket bounds

The second argument to `Rossa.serve(server, wss)` passes Bun WebSocket handler
options through, including `maxPayloadLength`, `idleTimeout`,
`backpressureLimit` and `closeOnBackpressureLimit`. In Bun 1.4.5 the received
message default is 16 MiB; the socket idle timeout default is 120 seconds.
These are transport-level settings, distinct from Rossa's topic settings.

Rossa topic `maxPayloadSize` limits broadcasts sent through the topic manager;
it is not an inbound WebSocket frame limit. Topic `maxClients` limits members
of that topic, with no finite default (`Infinity`). A route can declare
`capacityTopics()` to reject an upgrade before it joins a full topic, and
`subscribe()` checks capacity again. These controls do not impose a total
connection cap: sockets that do not join a capped topic and the process-wide
connection registry remain unbounded by Rossa. The second argument to
`Rossa.serve(serverOptions, wssOptions)` can optionally set
`wssOptions.maxConnections` to a positive safe integer. This per-server count
includes pending guarded upgrades as well as open sockets; handshakes above the
cap receive HTTP 503 before upgrade. A failed or rejected upgrade releases its
reservation, and an accepted socket holds capacity until close. Omission keeps
the existing unlimited behavior. The optional `messageRateLimit` is a
per-socket fixed-window message count, not a total connection or memory bound.

Both admission settings are process-local, per-server controls. They do not
coordinate across server instances or processes and do not bound Bun's lower
level connection queues, transport buffers, or memory used before Rossa's
handler runs.

## WebSocket topic and history queue state

The second `Rossa.serve(serverOptions, wssOptions)` argument accepts optional
positive safe integers `maxTopics` and `maxPendingHistorySaves`. `maxTopics`
caps distinct configured or active topic-state keys in the singleton WSS
manager. When it is full, a topic listed by `capacityTopics()` is rejected with
HTTP 503 before upgrade; a late `subscribe()` or `setTopicConfig()` throws a
topic-state capacity error. This cap includes configuration-only topics that
remain registered for the process lifetime.

`maxPendingHistorySaves` caps queued or running persistence operations per
topic. At capacity, broadcasts still publish normally, but Rossa skips that
frame's history save; subsequent frames can be saved after an earlier write
settles. This setting bounds each topic's queue. Configure both `maxTopics` and
`maxPendingHistorySaves` when a combined upper bound on history queue state is
needed. Both options are omitted by default. Each `Rossa.serve()` call replaces
the process-wide values: omitting a limit clears that cap. Neither option
bounds history retained by the adapter or total Bun transport buffers.
`history.limit` only controls the number of rows requested for replay.

## Headers, uploads and structural complexity

The Bun 1.4.5 CLI documents `--max-http-header-size`, defaulting to 16 KiB.
It is a runtime launch option, not a `Rossa.serve()` setting. Rossa does not
provide a header-byte limit or test enforcement of Bun's parser limit here.
For deployments that need a configurable header boundary, apply it at process
launch where supported or at the reverse proxy/load balancer. Confirm the
chosen runtime and proxy settings in deployment rather than assuming Rossa
controls them.

JSON guards accept optional `maxDepth` and `maxNodes` structural limits. Each
must be a positive safe integer when supplied. The root object or array has
depth 1; each nested container increases depth, while `maxNodes` counts the root
and every property value or array entry. Exceeding either limit returns `413`
before schema validation. Neither has a finite default.

`multipart({ maxParts })` accepts an optional positive safe integer and counts
all parsed FormData entries, including fields and files, before assigning
`ctx.form`. Exceeding it returns `413`. This is an accepted-entry limit checked
after Bun has built the `FormData`; it does not prevent parser allocation.
Multipart's `maxSize` remains the bound on bytes read from the wire. These
options do not replace application-level file handling or schema rules.

Reverse proxies and ingress services can add independent body, header,
connection, buffering and rate limits; those are deployment controls and are
not configured by Rossa.

For WebSockets, Rossa does not impose a universal Origin or authorization
policy. The application owns Origin checks and connection authorization for its
cookie or token deployment. See the [WebSocket security boundaries](websocket-security-boundaries.md)
guide. An application mounted WSS guard can enforce the chosen Origin policy
before upgrade; authorization must also happen before private topic subscription
and message handling.

When `Rossa` is configured with `logError: true`, framework pipeline failures
write the fixed marker `[rossa] Request failed.` rather than exception text.
Application-provided logging formatters remain application-owned and need
their own redaction policy.

## Local evidence and runtime references

The repository's body-cap tests cover the parser byte boundary, including
understated lengths. Stream cancellation, exact UTF-8 limits, parser caching
and bounded `autoBody()` branches are covered in
`test/Security/body-stream-bounds.test.ts`; raw helper behavior and the
pre-consumed helper cache boundary are characterized in
`test/Security/resource-bounds-contract.test.ts` and
`test/Security/body-stream-bounds.test.ts`;
`Rossa.serve()` pass-through is visible in `src/core/rossa.core.ts`. The
existing WebSocket size and per-topic capacity checks are covered by
`test/WSS Security/websocket-security.test.ts` and
`test/WSS Security/upgrade-capacity.test.ts`. No test in this guide claims to
exercise Bun's HTTP header-size enforcement.

- [Bun HTTP server options and timeouts](https://bun.com/docs/runtime/http/server)
- [Bun WebSocket limits](https://bun.com/docs/runtime/http/websockets)
- [Bun CLI configuration and arguments](https://bun.com/docs/runtime/bunfig)
