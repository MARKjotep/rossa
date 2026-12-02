# Production troubleshooting runbook

This runbook is for the currently documented Rossa envelope: one Bun 1.4.5
process using SQLite. The evidence covers local macOS arm64 and hosted Ubuntu
24.04 x64 CI; the hosted macOS 14 job did not run. It is not a production
certification, availability target, capacity claim, or qualification of other
Bun, OS, proxy, filesystem, database, or hosting combinations. See the
[support matrix](production-support.md) before treating any observed behavior
as a deployment guarantee.

## Before diagnosing

1. Record the UTC time window, deployed Rossa and Bun versions, instance/process
   identifier, route or stream type, response status, and the operator action
   that preceded the symptom. Compare a single process at a time where
   possible.
2. Preserve relevant application and hosting logs using the application's
   existing logging. Redact cookies, authorization values, session IDs,
   request bodies, personal data, and secrets before sharing them. Rossa does
   not provide a general metrics, tracing, or request-correlation API; do not
   infer a cause from a metric it does not expose.
3. Prefer read-only probes first. Before changing configuration, restarting,
   reverting a schema, or restoring a database, identify the prior known-good
   artifact and verify that a usable backup exists.

## Startup fails or readiness stays false

**Observe:** Check the process exit/error output, Bun bind errors, selected
port/interface, required environment configuration, and whether the host can
reach the listener. Confirm the deployed package/runtime pair against the
[support matrix](production-support.md#capability-and-evidence-matrix).

**Check:** `app.lifecycle.state` reports the managed server state and
`app.lifecycle.isReady()` evaluates registered synchronous checks. Register
checks for dependencies the application considers critical; a false result or
thrown check makes readiness false. These checks are application-provided and
are not an asynchronous dependency monitor. Rossa does not install process
signal handlers. For startup rollback and readiness behavior, see the
[request and shutdown lifecycle guide](request-lifecycle.md).

If startup failed, correct the identified configuration or dependency issue
and retry through the deployment's normal process manager. Avoid repeatedly
restarting while a shared dependency or port conflict remains unresolved.

## HTTP errors, guard denials, or requests that stop completing

**Observe:** Group reports by route, method, status, and time window. A `408`
from the `timeout(milliseconds)` guard means its wait won; it does not prove
that the handler or downstream work was cancelled. Check the configured guard
order and route-specific guard behavior before treating the response as a
handler failure.

**Check:** Review the application's configured authentication, authorization,
validation, CORS, and body-parser guards. `json()`, `urlencoded()`, and
`multipart()` default to a 1 MiB parser cap; configured body or structural
limits can return `413`. An enabled `maxConcurrentRequests` cap returns `503`
before global guards or route handlers when full. These admission controls are
opt-in and per server. See [guard behavior](guards.md),
[resource bounds](resource-bounds.md), and [rate limits](rate-limits.md).

For `429`, inspect the configured fixed-window `rateLimit` options and response
`Retry-After` value. Its counter is process-local, keyed by peer IP, method,
and path, and does not coordinate across processes or restarts. Do not use a
client-supplied forwarding header as proof of caller identity. For generic
`5xx`, correlate the sanitized application error with the route and deployment
change; response status alone does not identify which guard, handler, session
store, or dependency failed.

## Unexpected client IPs or uneven limits behind a proxy

With a live Bun listener, `req.ip` uses the socket peer address. Rossa ignores
forwarded headers for identity and has no trusted-proxy chain configuration.
Check which peer can connect directly to Bun and what address the proxy uses;
enforce the client-IP policy at that network boundary. If every request appears
to come from the proxy, an IP-based rate limit may group callers together. If
the listener is directly reachable, clients may bypass proxy policy. Do not
fix either condition by trusting arbitrary `X-Forwarded-For` input in
application code. Socketless `Rossa.test()` behavior is different and cannot
qualify the live proxy boundary. See [proxy identity](proxy-and-security-headers.md#request-peer-identity).

## SSE disconnects, delayed events, or reconnect loops

**Observe:** Record whether the connection reaches the client, the delay from
write to receipt, disconnect timing, and the proxy/load-balancer path. A
successful local stream does not establish that an intermediary preserves it.

**Check:** Confirm the route uses an SSE helper and that the hosting path allows
`text/event-stream` to pass through without buffering or an incompatible idle
timeout. Validate this through the actual deployment. Rossa disables Bun's
request timeout for SSE, but does not configure the proxy. There is no automatic
heartbeat, `Last-Event-ID` replay, or retained-event recovery. The client's
`retry` hint is not a replay guarantee. On cancellation, the chosen producer's
documented cleanup runs; unrelated handler work is not thereby cancelled. See
the [SSE guide](sse.md#reconnection-replay-and-heartbeats) and
[resource bounds](resource-bounds.md).

## WebSocket upgrade failures, idle closes, or missing messages

**Observe:** Distinguish an HTTP failure before upgrade from a close after
connection. A `503` may indicate an enabled per-server connection cap, a
declared topic-capacity rejection, or another application/deployment failure;
inspect the configured limits and sanitized application logs. Record close
code/reason supplied to the application's `onClose()` hook when available.

**Check:** Verify authorization guards run for the upgrade and the requested
topic, then inspect `maxConnections`, declared `capacityTopics()`, topic
`maxClients`, inbound `maxPayloadLength`, broadcast `maxPayloadSize`, and
message-rate options. These controls are opt-in as documented. Bun's default
WebSocket idle timeout is 120 seconds; protocol pings are transport keepalive,
not an application heartbeat. Clients own reconnect, reauthentication, and
restoring subscriptions. Broadcast status is not client receipt or processing
acknowledgment. Topic membership and manager state are process-local; there is
no qualified cross-process fan-out or replay. See the
[WebSocket guide](websockets.md#idle-connections-and-reconnects),
[resource bounds](resource-bounds.md#websocket-bounds), and
[production support](production-support.md#capability-and-evidence-matrix).

On close or overload, check the application's cleanup path and whether a
reconnect storm is adding load. Reduce client retry pressure through the
application's reconnect policy; Rossa does not schedule client reconnects or
provide a durable delivery queue. Real outbound WebSocket backpressure has not
been reproducibly load-tested, so do not diagnose capacity from in-process
publish statuses alone.

## SQLite busy errors, slow writes, or backup concerns

**Observe:** Capture the sanitized operation context, whether it is a read or
write, transaction duration, and effective SQLite configuration. WAL permits
readers alongside a writer but SQLite still allows only one writer at a time.
The default `busyTimeoutMs` is 5 seconds; after that, a competing write can
fail. Rossa does not automatically retry. Do not add a generic retry around a
transaction that can repeat external side effects.

**Check:** Identify long-running transactions/readers and review the configured
`busyTimeoutMs`, journal mode, and synchronous durability setting. If using
`sqliteWalCheckpoint`, inspect its returned `busy`, `log`, and `checkpointed`
counts; a checkpoint may be partial when readers hold snapshots. Use
`sqliteIntegrityCheck` for a read-oriented integrity diagnostic when
appropriate. Do not delete WAL/SHM files or copy only the main `.db` while
connections may be active.

Before backup or restore, stop or coordinate writers according to the
application's procedure and create/verify a SQLite-aware snapshot, such as the
SQLite Online Backup API or a completed `VACUUM INTO`. Test the snapshot's
integrity and expected rows before any restore. Rossa provides no backup/restore
helper, and the documented snapshot test is not an operational recovery drill.
WAL databases must use a local filesystem; do not place them on a network
filesystem. See the [database guide](db.md#sqlite-setup) and
[support matrix](production-support.md#deployment-setup).

## Shutdown hangs or clients see abrupt disconnects

**Check:** Have the host mark the instance unready, then call
`await app.lifecycle.shutdown({ timeoutMs })` from the application's signal or
hosting integration. Choose a deadline within the platform's termination
window. Managed shutdown stops accepting framework work and waits for tracked
work; at the deadline it requests stream cancellation, terminates remaining
sockets, and stops the Bun server. It cannot cancel arbitrary handler promises
that ignore cancellation, and Rossa installs no signal hooks. Ensure
application-owned background work and database handles have their own close
path. See the [request and shutdown lifecycle guide](request-lifecycle.md) and
[production setup](production-support.md#deployment-setup).

If shutdown was forced, inspect application-owned work and database state
before restarting traffic. Do not infer that an external side effect was
rolled back just because the HTTP response or stream ended.

## Deployment change or rollback

Before rollout, pin Bun and Rossa versions, retain the prior known-good
artifact, and validate application database migrations, proxy behavior,
readiness, authorization, and stream handling in staging. For an incident,
first stop or fence writers if the recovery procedure requires it, then verify
the available backup and schema compatibility before restoring data. A code
rollback does not reverse writes already made by the new version, restore
invalidated sessions, or undo external side effects. Restore application code
and compatible configuration together, then check readiness, database access,
authorized HTTP behavior, and stream/socket cleanup. Do not roll back by
re-enabling a public or retired signing secret. See
[upgrade and rollback policy](production-support.md#upgrade-and-rollback-policy).

## Qualification boundaries

The runbook describes troubleshooting paths supported by the current docs and
tests. The hosted macOS CI leg, deployed proxy behavior, other database engines,
multi-process coordination, durable realtime replay, real outbound WebSocket
backpressure, production-scale capacity, and availability targets are not
qualified here. Validate deployment-specific behavior in the actual target
environment before relying on it.
