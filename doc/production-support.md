# Qualified deployment and support

This page states what the current repository evidence supports. It is not a
production certification. Runtime qualification currently means Bun 1.4.5 on
macOS 27.3 arm64 (Apple M1 Pro); Linux CI is configured for Bun 1.4.5 on x64,
but its workflow has not yet run. Other Bun, OS, architecture, proxy and hosting
combinations are unverified. The current qualification target is one Bun
process using SQLite. Do not infer multi-process, clustered, or horizontally
scaled guarantees from these results.

## Capability and evidence matrix

| Area | Evidence status | Supported statement and limit |
| --- | --- | --- |
| Routing and guards | Tested | Table-driven tests characterize registration-order route overlap, method misses, duplicate paths, OPTIONS/Allow, explicit HEAD, guard order, short-circuiting and wrapper unwind. HTTP order is global guards first, then route selection and context population, then that handler's class/method guard chain, then handler. Global `app.use` prepends each guard, so later registrations enter earlier. Class inheritance is parent-first; decorator stacking is bottom-up; method guards merge into class slots and replace a matching slot. Multiple `next()` calls currently execute downstream more than once. These are observed contracts, not promises of future compatibility without release notes. |
| Managed lifecycle | Tested | `app.lifecycle` exposes startup/readiness/draining/stopped state, synchronous readiness checks, and idempotent deadline-bounded shutdown. Tests cover real HTTP, SSE and WSS listeners. At expiry Rossa requests stream cancellation, terminates remaining sockets and calls `Bun.Server.stop(true)`. The deadline does not cancel arbitrary handler promises that ignore cancellation. No process signal hooks are installed; the application must call shutdown from its own signal/hosting integration. |
| Session and JWT security | Partial | Session signing now requires a non-empty explicit secret. Runtime does not check secret entropy; supply a randomly generated secret with at least 32 bytes. JWT is HS256 and requires a non-empty key; claim namespace/authorization and issuer/audience policy remain application responsibilities. See the [security guide](../SECURITY.md). |
| Request limits and proxy identity | Partial | `rateLimit` is in-memory and process-local; it is not a distributed abuse control. With a live server, peer IP comes from Bun's socket and forwarding headers are ignored. There is no trusted-proxy configuration. Put Rossa behind a proxy only when the proxy topology and client-IP policy are understood; do not treat client-supplied forwarding headers as identity. |
| WSS and SSE | Tested with limits | Tests cover guarded upgrades, topic membership/capacity, configured payload and inbound message limits, close cleanup and SSE disconnect cancellation. WSS manager state, membership, presence and any in-memory history are process-local. No cross-process fan-out or replay guarantee is qualified. `backpressured` result mapping is tested with a fake result; real outbound pressure is not reproducibly load-tested. Defaults include unbounded topic membership unless `maxClients` is set and a 65,536-byte maximum broadcast payload. See the [WebSocket guide](websockets.md). |
| MCP | Partial; a narrow client path is qualified | The installed server SDK 2.4.0 advertises `2024-10-07`, `2024-11-05`, `2025-03-26`, `2025-06-18`, and `2025-11-25`; framework tests initialize each. The tested transport subset is POST Streamable HTTP with JSON-RPC JSON requests, SSE replies for initialize/tools and JSON replies for a modern-envelope tools/list probe; notifications return 202 without a body. GET and DELETE return 405, including GET with `Accept: text/event-stream`. Framework tests verify bearer-guard rejection before tool discovery/calls and tenant-scoped tool sets/context. A packed Rossa example was exercised with official `@modelcontextprotocol/client` 2.4.0 for initialize, tools/list, authenticated tools/call and alpha/beta tenant isolation; its ordinary `/health` route also returned 200. The SDK README says v2 implements `2026-07-28`, but that revision is absent from its advertised list; one handcrafted modern-envelope `tools/list` probe passed, which does not qualify initialization or broad revision compatibility. GET SSE streaming/session resumption, resources, prompts and cancellation remain unverified. MCP Origin is not authentication, and an absent Origin passes. See the [MCP guide](features.md#mcp-model-context-protocol); the runnable example is maintained in the repository under `examples/mcp/`.
| Database | SQLite runtime-qualified; other engines unverified | File-backed SQLite tests cover WAL, explicit durability settings, foreign keys, constraints, rollback, nested transaction behavior, bounded writer contention and reopen persistence. WAL still allows only one writer at a time. PostgreSQL, MySQL and MariaDB adapters are exported and have schema/rendering coverage, but no real engine runtime was tested; do not advertise them as production-qualified. Repository `transaction()` does not provide nested savepoints: nested Bun `begin()` is rejected; use Bun savepoints explicitly if needed. See the [database guide](db.md) and [dialect guide](../src/db/dialects/README.md). |
| Package | Partial | The local package smoke passed with a staged build, packed tarball, isolated consumer install, TypeScript import check and runtime import check. A pinned-runtime `bun audit` reported zero vulnerabilities across 52 packages. Only local macOS arm64 was exercised; GitHub macOS/Linux jobs and Gitleaks secret scanning have not run. |
| Performance | Baseline only | Same-host workloads ran for HTTP, SQLite, SSE, WSS and MCP, but the tree was dirty and candidate changes were not accepted. No candidate scoring or peer-framework comparison was performed. Several baseline configurations exceed the recorded variability thresholds and need more samples. The HTTP/MCP/SQL/SSE client and server share one process; CPU/RSS include both. The WSS run is a short low-rate smoke, not a capacity test. Do not use these records as comparative performance or capacity claims. |

“Tested” refers only to the described tests and environment. It does not imply
formal certification, security audit, availability target, or support for
unlisted configurations. Platform CI, secret scanning, broader MCP transport
qualification, external SQL engines and clean candidate performance scoring
remain open release gates.

## Deployment setup

1. Pin Bun and `rossa` versions in the deployment and lockfile. The only
   locally exercised runtime here is Bun 1.4.5 on macOS arm64. Treat other
   targets as requiring your own validation until CI evidence is available.
2. Configure a high-entropy session signing secret (at least 32 random bytes)
   through the deployment secret manager. Pass it explicitly to every
   `SessionAuthInterface` subclass constructor. Never put it in source control
   or logs. JWT and refresh-token secrets also need high entropy; their
   non-empty check does not measure strength.
3. Configure explicit CORS origins when credentials are used. Credentialed
   wildcard reflection is rejected. CORS and MCP Origin checks are browser
   controls, not authentication. Add authorization guards to every protected
   HTTP, WSS, SSE and MCP operation.
4. If using SQLite, place the database on a local filesystem appropriate for
   SQLite WAL and persistent storage. Decide `synchronous` durability and
   `busyTimeoutMs` for the workload; WAL does not allow concurrent writers.
   Back up and restore using SQLite-aware procedures that account for WAL
   sidecar files. No PostgreSQL/MySQL/MariaDB production runtime qualification
   is available from this release evidence.
5. Run one Rossa process when relying on rate limits, WSS topics, membership,
   presence or local history. These values are not shared between processes.
   A reverse proxy or load balancer does not make that state shared.
6. Configure proxy TLS, forwarded-header policy, request/body limits, idle
   timeouts and WebSocket/SSE pass-through at the hosting layer. Rossa uses the
   live socket's peer address and does not currently trust proxy forwarding
   headers. Validate long-lived stream timeout behavior in the actual proxy.
7. For managed shutdown, register synchronous readiness checks and arrange for
   the host to mark the instance unready before calling
   `await app.lifecycle.shutdown({ timeoutMs })`. Rossa does not install signal
   handlers. Keep the deadline within the platform's termination window and
   ensure handlers and streams cooperate with cancellation.

## Session secret migration and rollback

The former default session signing value was the public literal `salty`. The
session service now rejects missing or empty secrets; configure a real secret
when constructing the subclass, for example:

```ts
const sessions = new AppSessionAuthService(db, config, process.env.SESSION_SECRET!);
```

The exact constructor shape depends on the application's subclass. Do not use
the non-null assertion as runtime validation: fail startup if the environment
value is absent. Moving from the old fallback to a deployment secret invalidates
existing cookies signed with `salty`; users must authenticate again. Rollback
to earlier code does not restore those sessions unless it also restores the
old key, which is not a safe long-term recovery plan. Prefer a coordinated
re-authentication and data-preserving rollback of application code. Do not
re-enable a public signing key to preserve old cookies.

## Upgrade and rollback policy

Review the release notes and the support matrix before upgrading. Pin the exact
package version and retain the prior known-good artifact. Run the package
consumer smoke and the application's own database backup/restore and proxy
checks in a staging environment. Do not assume database schema changes are
automatically reversible. The 0.1.7 MCP API is class-only:
`registerMCP(...ControllerClasses)` accepts decorated controller constructors;
instance and raw factory registration are no longer accepted there. Origin
options belong on `@mcp(path, { origin })`.

When reverting a release, restore application code and configuration together,
then verify health/readiness, database access, HTTP authorization, WebSocket
cleanup and stream termination. A code rollback cannot reverse user data
changes or recover sessions invalidated by a signing-key change.

## Release qualification still open

- Run the configured macOS arm64 and Linux x64 CI workflows, Gitleaks secret
  scan and clean consumer check on release artifacts. The pinned-runtime Bun
  audit passed locally with zero vulnerabilities across 52 packages.
- Expand MCP qualification beyond the pinned-client example path, including
  session resumption, GET SSE, resources, prompts and cancellation.
- Keep real-engine PostgreSQL, MySQL and MariaDB support unclaimed until each
  is tested against its actual engine.
- Repeat performance baselines on a clean accepted revision, collect samples
  for noisy configurations, then compare an accepted candidate with identical
  host/runtime/settings before making performance statements.

For vulnerability reporting, see [`SECURITY.md`](../SECURITY.md).
