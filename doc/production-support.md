# Qualified deployment and support

Rossa 0.2.0 has qualification evidence for source
`a679f990ee10f025df0ea8c1d54296525a2df3f3`. The
[default-branch validation run](https://github.com/MARKjotep/rossa/actions/runs/47244881051),
attempt 2, passed Ubuntu 24.04 x64, macOS 15 arm64, and Redis integration and
process gates, and retained the attested archive. The
[release checklist](release-checklist.md) records the artifact digest and
exact package checks, including TypeScript consumers, packed examples, and MCP.
The support floors are Bun
1.4.5 and TypeScript 5.9.3. Application builds and declaration checks require
the TypeScript floor. Applications using published JavaScript do not need
TypeScript installed. Other Bun versions and OS/architecture combinations are
unverified. The current qualification target is one Bun process using SQLite.
Do not infer multi-process, clustered, or horizontally scaled guarantees from
these results.

## Capability and evidence matrix

Availability labels describe whether a capability is included or requires an
opt-in integration; they are separate from evidence status and its qualification
limits. **Built-in** means the framework includes the capability. **Optional**
means it is enabled through configuration, an opt-in API, or an application-
provided integration. **Experimental** is reserved for features explicitly
identified as unstable. **Unsupported** means the repository does not provide
the capability. A label does not change the evidence or qualify additional
configurations.

| Area | Availability | Evidence status | Supported statement and limit |
| --- | --- | --- |
| Routing and guards | Built-in | Tested | Table-driven tests characterize registration-order route overlap, method misses, duplicate paths, OPTIONS/Allow, explicit HEAD, guard order, short-circuiting and wrapper unwind. HTTP order is global guards first, then route selection and context population, then that handler's class/method guard chain, then handler. Global `app.use` prepends each guard, so later registrations enter earlier. Class inheritance is parent-first; decorator stacking is bottom-up; method guards merge into class slots and replace a matching slot. Multiple `next()` calls currently execute downstream more than once. These are observed contracts, not promises of future compatibility without release notes. |
| Managed lifecycle | Built-in | Tested | `app.lifecycle` exposes startup/readiness/draining/stopped state, synchronous readiness checks, and idempotent deadline-bounded shutdown. [Managed lifecycle tests](https://github.com/MARKjotep/rossa/blob/b0fc9871948515d3f929d1b27697131e86e18677/test/Methods/managed-lifecycle.test.ts) cover real HTTP, SSE and WSS listeners. At expiry Rossa requests stream cancellation, terminates remaining sockets and calls `Bun.Server.stop(true)`. The deadline does not cancel arbitrary handler promises that ignore cancellation. No process signal hooks are installed; the application must call shutdown from its own signal/hosting integration. |
| Session and JWT security | Built-in | Shared Redis session behavior verified on exact release candidate; full roadmap open | Session signing now requires a non-empty explicit secret. Runtime does not check secret entropy; supply a randomly generated secret with at least 32 bytes. Session adapters must implement the versioned atomic `SessionStore` contract. The SQLite reference was tested through two separate SQL connections to one on-disk fixture. The opt-in Redis session store and shared revocation behavior passed live Redis and separate-process tests; exact candidate `06409b4` passed hosted Redis, Ubuntu and macOS jobs. This does not qualify Redis HA or cross-region consistency. JWT is HS256 and requires a non-empty key; claim namespace/authorization and issuer/audience policy remain application responsibilities. See the [session guide](session-auth.md) and [security guide](../SECURITY.md). |
| Request limits | Optional | Partial; R14-08 cross-process gate open | `rateLimit` uses process-local counters by default. Configure an atomic shared store explicitly for cross-process accounting; the Redis adapter is available as an opt-in. See [rate limits](rate-limits.md). The framework's other request/body caps are configurable as documented in the [resource bounds guide](resource-bounds.md). |
| Shared-state adapters | Optional | Release Redis/process gates passed; deployment HA unqualified | Redis-backed atomic rate-limit and session stores plus shared WSS presence and broadcast APIs are available as opt-in integrations. Local defaults remain process-local, and `createRedisRateLimitStore` is not automatically wired into the in-memory `rateLimit` guard. Live process outage, recovery, termination, and hosted Redis/OS/package checks passed on exact candidate `06409b4`. Redis HA, replication, cross-region consistency, and durable broadcast are not qualified. See the [shared-state adapter guide](shared-state-adapters.md). |
| Trusted proxy identity | Opt-in | Local contract checks passed; deployment topology unqualified | By default, identity is the Bun socket peer. An explicit `trustProxy` policy can resolve a validated forwarding chain through trusted peers up to `maxHops`. Tests cover a bound loopback listener and simulated peers; validate the actual proxy chain and trust only controlled proxies. |
| WSS and SSE | Built-in | Local lifecycle/protocol and exact-candidate Redis checks passed; deployment limits remain | Tests cover guarded upgrades, topic membership/capacity, configured payload and inbound message limits, close cleanup and SSE disconnect cancellation. Local WSS manager state, membership, presence and in-memory history are process-local. Opt-in shared WSS presence and best-effort broadcast passed live Redis and separate-process tests; the exact `06409b4` candidate passed hosted Redis/OS checks. No delivery/replay guarantee, cross-process backpressure/fairness, high availability, or cross-region consistency is claimed. Optional `maxTopics` bounds distinct local topic state; optional `maxPendingHistorySaves` bounds queued writes per topic and skips persistence at capacity while preserving live publish. Durable retention remains adapter-owned. T293 observed direct-send backpressure from a real non-reading peer; publish/drain/fairness and aggregate capacity remain unqualified. These topic/history caps are disabled unless configured; `maxClients` also defaults to unlimited, with a 65,536-byte default maximum broadcast payload. See the [WebSocket guide](websockets.md). |
| MCP | Optional | Partial; a narrow client path is qualified | The installed server SDK 2.4.0 advertises `2024-10-07`, `2024-11-05`, `2025-03-26`, `2025-06-18`, and `2025-11-25`; framework tests initialize each. The tested transport subset is POST Streamable HTTP with JSON-RPC JSON requests, SSE replies for initialize/tools and JSON replies for a modern-envelope tools/list probe; notifications return 202 without a body. GET and DELETE return 405, including GET with `Accept: text/event-stream`. In the tested legacy POST path, initialize and later calls return no `Mcp-Session-Id`; calls without one are served independently, and the server factory receives a fresh Rossa request context per POST. Rossa retains one SDK handler per endpoint, but does not expose its default in-memory subscription event bus or configure an event store. Subscription delivery, event replay, client reconnect and session resumption are not qualified. Framework tests verify bearer-guard rejection before tool discovery/calls and tenant-scoped tool sets/context. A packed Rossa example was exercised with official `@modelcontextprotocol/client` 2.4.0 for initialize, tools/list, authenticated tools/call and alpha/beta tenant isolation; its ordinary `/health` route also returned 200. POST exchanges pass the request abort signal to tool callbacks; callbacks must cooperate to stop work. GET SSE cancellation and broader cancellation behavior remain unqualified. The SDK README says v2 implements `2026-07-28`, but that revision is absent from its advertised list; one handcrafted modern-envelope `tools/list` probe passed, which does not qualify initialization or broad revision compatibility. Resources and prompts remain unverified. MCP Origin is not authentication, and an absent Origin passes. See the [MCP guide](features.md#mcp-model-context-protocol); the runnable example is maintained in the repository under `examples/mcp/`.
| Database | Optional | SQLite runtime-qualified; other engines unverified | File-backed SQLite tests cover WAL, explicit durability settings, foreign keys, constraints, rollback, nested transaction behavior, bounded writer contention and reopen persistence. WAL still allows only one writer at a time. PostgreSQL, MySQL and MariaDB adapters are exported and have schema/rendering coverage, but no real engine runtime was tested; do not advertise them as production-qualified. Repository `transaction()` does not provide nested savepoints: nested Bun `begin()` is rejected; use Bun savepoints explicitly if needed. See the [database guide](db.md) and [dialect guide](../src/db/dialects/README.md). |
| Cloudflare Workers | Built-in | Local package qualification; one hosted example smoke | The `rossa/core` and `rossa/cloudflare` entries provide a portable HTTP surface and module Worker host. The exact packed candidate passed local workerd HTTP, SSE, assets, and Durable Object WebSocket/hibernation fixtures. A separately deployed portfolio passed page and chat smoke checks; this does not qualify arbitrary Cloudflare accounts, bindings, routes, Range behavior, or edge configuration. See the [Cloudflare Workers guide](cloudflare-workers.md). |
| Package | Built-in | Tested on selected matrix | Exact candidate `06409b4` passed Ubuntu 24.04 x64 and macOS 15 arm64 hosted install, audit, typecheck, tests, build, TypeScript 5.9.3/7.0.2 consumer checks, packed examples, MCP, Redis gates and secret scans in push run [47137380730](https://github.com/MARKjotep/rossa/actions/runs/47137380730). PR run [47137397000](https://github.com/MARKjotep/rossa/actions/runs/47137397000) passed Ubuntu and Redis jobs; its macOS job was queued at this update. Default-branch artifact retention and attestation remain open release gates. |
| CLI and generators | Optional | Packed smoke tested; application-owned entry required | The `rossa` CLI help, controller/resource scaffolds, explicit-entry route/contract inspection and redacted diagnostics passed isolated packed-consumer checks. It imports the specified app module and does not start the app. File writes reject traversal, symlink escape and overwrite attempts; run it with only the filesystem permissions needed for the destination. Discovery-by-convention was not adopted; plugin registration stays explicit. See [CLI guide](cli.md). |
| Observability and diagnostics | Optional | Contract-tested; operational access remains application-owned | HTTP/MCP outcome events, bounded in-memory metrics, explicit DB timing, process-scoped WSS gauges, and deterministic redacted diagnostics have focused tests. Sink delivery is best-effort and bounded; shutdown does not flush. Metrics retain fixed labels, diagnostics expose structural route/plugin metadata, and neither surface is an HTTP endpoint by default. Protect local snapshots and custom sinks as operational data. No OpenTelemetry exporter or deployment-wide telemetry guarantee is provided. See [observability](observability.md) and [diagnostics](diagnostics.md). |
| Performance | Optional | Selected workloads qualified | The [benchmark guide](benchmarks.md) records package-bound results, including qualified HTTP, practical SQLite, SSE, and Rossa WSS broadcast measurements. Rows that exceeded variability limits remain unscored. Strict capacity attempts and their outcome are documented separately. Interpret each result within its recorded workload, host, and runtime. |

"Tested" refers only to the described tests and environment. It does not imply
formal certification, security audit, availability target, or support for
unlisted configurations. The exact candidate's default-branch retained
artifact/provenance, package rollback/migration evidence, and Redis integration
gates remain open. Broader MCP transports, external SQL engine qualification, and reproducible
benchmark qualification remain required v0.2 roadmap gates. Do not claim
support or comparative performance until each corresponding criterion passes.

SQLite applications with latency-sensitive write paths can opt into bounded
asynchronous admission on a zero-native-wait writer connection. Map
`SqliteAdmissionTimeoutError` to a sanitized 503 and use a separate WAL reader
connection for reads. The budget and cancellation cover admission only; startup
and unmanaged raw writes remain separate native operations. See the [adoption
example](db.md#asynchronous-sqlite-write-admission) and verify the behavior on
the deployed Bun version.

## Runtime and compiler support

The Rossa 0.2.0 target sets Bun 1.4.5 as the minimum runtime version. TypeScript 5.9.3 is
the minimum compiler version for building Rossa and checking its public
declarations. Applications using the published JavaScript do not need
TypeScript as a runtime dependency. The maintained CI workflow pins the
support floors and checks Ubuntu 24.04 x64 and macOS 15 arm64. These combinations
are qualified for a release only after both hosted jobs pass on that candidate.
The packed consumer checks run with TypeScript 5.9.3 and 7.0.2. TypeScript
7.0.2 is a newer compatibility target and does not change the minimum version.
Support for other Bun versions, operating systems, and architectures requires
separate test evidence. An increase to either minimum is a compatibility
change and should include upgrade guidance. See the [versioning and
compatibility policy](versioning-and-compatibility.md) for 0.2.x compatibility
intent and migration rules.

## Deployment setup

1. Pin Bun and `rossa` versions in the deployment and lockfile. Bun 1.4.5 is
   the Rossa 0.2.0 runtime floor. See [runtime and compiler
   support](#runtime-and-compiler-support) for qualification status.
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
5. Local rate limits, WSS topics, membership, presence and history are
   process-local. Use explicitly configured shared adapters only for the
   capabilities they support; a reverse proxy or load balancer does not make
   local state shared. The v0.2 Redis integrations and their limits are
   described in the [shared-state adapter guide](shared-state-adapters.md).
6. Configure proxy TLS, forwarded-header policy, request/body limits, idle
   timeouts and WebSocket/SSE pass-through at the hosting layer. Rossa uses the
   socket peer by default; configure `trustProxy` only for controlled proxies
   when forwarded client identity is needed. Validate the actual proxy chain
   and long-lived stream timeout behavior.
7. For managed shutdown, register synchronous readiness checks and arrange for
   the host to mark the instance unready before calling
   `await app.lifecycle.shutdown({ timeoutMs })`. Rossa does not install signal
   handlers. Keep the deadline within the platform's termination window and
   ensure handlers and streams cooperate with cancellation.

## Illustrative single-process deployment layout

```text
Clients (HTTPS, SSE, WebSocket)
        │
        ▼
TLS reverse proxy / load balancer
        │ restricted private connection; streaming and WebSocket upgrade pass-through
        ▼
One Bun 1.4.5 process running Rossa on a private listener
        │
        └── local persistent filesystem for SQLite database and WAL sidecars
```

For example, bind the Bun listener to a private interface such as
`127.0.0.1:3000` when the proxy runs on the same host. Keep TLS termination,
certificate renewal, external health checks, and proxy timeouts in the hosting
configuration. Allow SSE responses to stream without buffering and validate
WebSocket upgrade and idle behavior through the actual proxy. The application
registers its readiness checks and calls managed shutdown from its process
manager integration. Keep a WAL database on an appropriate local filesystem;
do not put it on a network share.

Bun observes the proxy's socket address as the request peer. Rossa uses that
address by default; an explicit `trustProxy` policy can resolve a validated
forwarded chain when its peer and hops are trusted. Configure and validate the
policy against the actual deployment. See [proxy identity and security
headers](proxy-and-security-headers.md).

This diagram is an illustrative component layout, not a tested deployment
recipe. The repository does not qualify a particular proxy, TLS topology,
filesystem, host, or availability target. Sticky routing does not synchronize
process-local counters, caches, rooms, or connections. See the
[troubleshooting runbook](operations-runbook.md) before investigating a
deployment issue.

## Load balancers and rolling replacement

Treat application readiness and the hosting platform's health probe as
separate signals. `app.lifecycle.isReady()` reports whether the managed server
is ready and its registered synchronous readiness checks pass; it does not
register a health endpoint or change load-balancer membership. If the
deployment uses readiness probes, expose an application-owned endpoint that
maps this result to the probe contract, and configure the host or proxy to
stop sending new requests when that endpoint fails. Keep external liveness
checks separate so a temporary dependency failure does not accidentally become
an instruction to restart every instance. Probe behavior and routing policy
must be verified in the chosen hosting environment.

For a rolling replacement, start the new instance and verify its readiness and
deployment-specific dependencies before routing traffic to it. On the old
instance, first make the application's readiness check fail so the hosting
layer can withdraw it from new traffic; then call
`await app.lifecycle.shutdown({ timeoutMs })` from the application's process
or signal integration. Shutdown is idempotent, stops accepting new
connections, waits for tracked work until its single deadline, and then asks
Rossa/Bun to close remaining streams and sockets. Choose a deadline that fits
inside the host's termination window. Rossa installs no signal handler and
does not withdraw itself from a load balancer. See [request and shutdown
lifecycle](request-lifecycle.md#application-shutdown) for the exact lifecycle
and cancellation limits.

Sticky routing can reduce how often a client's later requests or reconnects
move between instances during normal operation. It cannot copy, synchronize,
or recover process-local rate counters, caches, WSS membership, connections,
SSE producer state, or replay history. A reconnect routed back to the same
instance still has no framework-provided SSE replay, and a replacement or
failure can remove that instance's in-memory state. Sticky routing therefore
does not establish consistency, availability, or safe stateful failover. Use
an application-owned shared store or protocol where the application requires
shared durable state, and validate its cross-process behavior separately.

Before enabling a proxy or load-balancer path, exercise it end to end: confirm
ordinary HTTP routing and authorization; confirm SSE headers and that events
arrive without buffering; leave SSE and WSS connections idle across the
configured proxy and Bun timeouts; verify WebSocket upgrade, bidirectional
frames, close behavior and reconnect handling; and confirm disconnects release
stream work. Client identity defaults to the direct Bun socket peer. If using
`trustProxy`, verify the proxy chain, trusted addresses, and hop bound in the
actual deployment; do not trust client-controlled forwarding headers. See [proxy identity](proxy-and-security-headers.md#request-peer-identity),
[SSE deployment behavior](sse.md#disconnects-and-deployment), and [WebSocket
idle and reconnect behavior](websockets.md#idle-connections-and-reconnects).

These steps are operational guidance, not rolling-deployment evidence. No
load balancer, sticky-routing policy, health-probe integration, proxy timeout
configuration, multi-instance behavior, or zero-downtime outcome has been
qualified by the repository tests. The evidence is limited to local listener
and protocol contracts: [managed lifecycle tests](https://github.com/MARKjotep/rossa/blob/b0fc9871948515d3f929d1b27697131e86e18677/test/Methods/managed-lifecycle.test.ts),
[SSE disconnect tests](https://github.com/MARKjotep/rossa/blob/b0fc9871948515d3f929d1b27697131e86e18677/test/Methods/realtime-release.test.ts), [SSE framing tests](https://github.com/MARKjotep/rossa/blob/b0fc9871948515d3f929d1b27697131e86e18677/test/Methods/sse-contract.test.ts),
and the [real-listener routing test](https://github.com/MARKjotep/rossa/blob/b0fc9871948515d3f929d1b27697131e86e18677/test/Integration/release-behavior/http-routing.integration.test.ts). These tests do
not exercise a reverse proxy, health-probe integration, or replacement across
instances. Operators must validate those paths in the selected hosting
environment before relying on the guidance for a rollout.

## Process-local state inventory

The following state is held in the current Bun process unless identified as
adapter-owned. A second process has its own framework maps, counters, caches,
connections and active streams. A load balancer or sticky routing does not
replicate or synchronize them. The bounds below describe retained state, not
capacity or availability guarantees.

| State | Owner and scope | Bounds and behavior | Multi-process consequence |
| --- | --- | --- | --- |
| HTTP rate-limit counters | Rossa `rateLimit` guard; module-level map shared by mounts in one process | Fixed-window records are swept at most once per minute when checked; the map holds at most 100,000 keys and evicts its oldest key on a new-key overflow. | Each process counts independently without an explicitly configured shared store. See [rate limits](rate-limits.md). |
| WSS connections, topic configuration, membership and admins | Rossa's process-wide `WSSMAN`; maps track live sockets, configured topics, topic members, reverse membership and admins. Presence frames are generated from current local membership; there is no separate durable presence store. | Disconnect cleanup removes connection membership and admin entries. `maxConnections`, per-topic `maxClients`, and process-wide `maxTopics` are optional and otherwise unlimited. Topic configuration can remain after members leave. | Broadcast, membership, presence, limits, and topic configuration are local to each process. A proxy does not fan out between managers. See [WebSockets](websockets.md). |
| WSS inbound message counters | Rossa socket handler; one weakly-held fixed-window counter per socket | Configured by `messageRateLimit`; no counter is created when unset. Counter lifetime follows the socket object. | A connection's counter exists only in the process serving that connection. |
| WSS history-save queue and replay | Rossa keeps the last pending save and pending count per topic in process memory. The application supplies the `TopicHistoryStore` used to save and fetch frames. | Replay requests at most 50 frames by default (or the configured limit). `maxPendingHistorySaves` optionally caps queued/running saves per topic; overflow skips the persistence copy while live publication continues. Queue entries clear when saves settle. Durable retention and storage bounds are adapter-owned. | A shared adapter may provide shared durable records, but Rossa's queue and local replay ordering do not coordinate processes. No cross-process fan-out or replay guarantee is qualified. See [WebSockets](websockets.md). |
| Session rows and request metadata | Application-provided `SessionStore` owns session rows, expiry and durable storage. Rossa keeps per-request session bookkeeping in a weak map associated with session objects. | Rossa does not retain a process-wide session-row map or impose row-count/expiry cleanup bounds; those are adapter responsibilities. Request bookkeeping follows object lifetime. | Sessions can be shared only to the extent the chosen adapter supports the deployment's shared-store and atomic-commit requirements. The SQLite fixture evidence does not qualify independently running processes. See [session authentication](session-auth.md). |
| Smart response cache | Rossa `smartCache`; one module-level cache shared across mounts in a process | At most 1,000 stored representations (URL plus emitted `Content-Encoding`). `maxEntryBytes` optionally caps each newly retained body; without it, body size per entry is not bounded by this option. Entries expire by TTL, with expired entries removed during later cache requests. | Each process warms and evicts its own cache; values and invalidation are not shared. See [resource bounds](resource-bounds.md). |
| Static-file cache | Rossa static server; one module-level cache shared by static servers in a process | At most 1,000 entries; each cached file is at most 50 KiB and expires after 15 minutes. Requests revalidate file metadata. Development mounts can bypass caching. | Each process has its own file buffers and cache state. The source files may be shared by the deployment, but cache updates are not propagated. |
| SSE stream and replay state | The request's response stream, producer and (for `eStream`) interval timer live with that process and connection. Rossa formats optional event IDs but does not retain an SSE replay log or reconnect cursor. | Per-connection state ends on close/cancel; there is no framework replay buffer or cross-connection event history. Any producer-held state is application-owned. | Reconnects may reach another process; Rossa provides no SSE replay or event synchronization across processes. See [SSE](sse.md). |
| MCP SDK handler state | One SDK handler is retained per configured endpoint in that process; active exchanges bind their request context separately. Rossa does not expose/configure the SDK event store in this integration. | SDK-owned event state has no Rossa-configured shared-store bound or persistence contract. Subscription delivery and event replay are unqualified. | Handler state is not shared across processes; MCP session resumption and cross-process event replay are not qualified. See the [MCP capability row](#capability-and-evidence-matrix). |

Adapters may persist state outside the process, but their own retention, expiry,
atomicity, and cross-process behavior must be evaluated separately. This
inventory does not establish distributed consistency or deployment-wide
capacity.

## Session store migration and rollback

The new session API requires a `SessionStore<TData>` as the third argument to
`SessionAuthInterface(config, secret, store)`. Replace legacy overrides of
`fetchData`, `saveSession`, and `deleteSession`; see the [session migration
guide](session-auth.md). The reference SQLite adapter is in the repository at
`examples/login/sqlite-session-store.ts`.
Fence all legacy writers before enabling the versioned adapter. The reference
adapter uses a separate `sessions_v2` namespace and does not migrate existing
rows, so this clean-store path requires reauthentication. Do not describe it
as preserving current sessions. If continuity is required, plan a one-time
copy of each live SID, data, and expiry with a fresh version while legacy
writers are stopped.

On rollback, fence versioned writers, switch to a clean legacy namespace, and
invalidate versioned session cookies; users authenticate again. Restoring an
older session snapshot may restore revoked credentials. The tested SQLite
fixture establishes only its two-connection on-disk behavior. Qualification
across separate processes and shared backends belongs to R14; no distributed
session guarantee is made here.

Session changes are committed only after a downstream 2xx or 3xx response is
prepared. Exceptions, 4xx/5xx responses, and observed pre-commit aborts discard
staged changes. Conflicts return generic 409 responses, store failures return
generic 503 responses, and neither includes a session cookie. A handler's
external side effects are not rolled back, and concurrent responses can reach
the browser out of order. WebSocket handshakes load sessions readonly; perform
session mutations through ordinary HTTP responses.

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
checks. Do not assume database schema changes are
automatically reversible. The 0.1.7 MCP API is class-only:
`registerMCP(...ControllerClasses)` accepts decorated controller constructors;
instance and raw factory registration are no longer accepted there. Origin
options belong on `@mcp(path, { origin })`.

On a fully passing push to the default branch, CI retains the packed candidate
from the Ubuntu 24.04 x64 job as a GitHub Actions artifact for 90 days. The
artifact contains the exact tarball used by the TypeScript 7 consumer smoke, a
SHA-256 sidecar, and build metadata with the source revision and workflow run
identity. GitHub also reports a digest for the uploaded artifact archive. This
is short-term CI retention, not a long-term release archive. CI also generates
a signed GitHub artifact attestation for the tarball on the public repository;
verify it against `MARKjotep/rossa` before using the bytes for a release. The
first hosted attestation is pending. The attestation workflow uses GitHub's
OIDC signing and repository attestation permissions in a separate job that runs
only after the support matrix passes on the default branch. Verify the archive
with `gh attestation verify <archive.tgz> -R MARKjotep/rossa`. For v0.2 package
release acceptance, verify rollback to the prior package and session/data
migration behavior for the exact candidate artifact; an external service-
staging deployment rehearsal does not apply to this library package.

When reverting a release, restore application code and configuration together,
then verify health/readiness, database access, HTTP authorization, WebSocket
cleanup and stream termination. A code rollback cannot reverse user data
changes or recover sessions invalidated by a signing-key change.

## Evidence follow-ups

- Candidate `06409b4` passed its exact Ubuntu/macOS matrix, security scan,
  package-consumer checks and Redis gates. Default-branch artifact retention,
  signed provenance, final lifecycle qualification, T016 scoring and owner
  go/no-go remain open. See the [v0.2 release checklist](release-checklist.md).
- Broader MCP qualification remains open beyond the pinned-client example path,
  including
  session resumption, GET SSE, resources, prompts and cancellation.
- Keep real-engine PostgreSQL, MySQL and MariaDB support unclaimed until each
  is tested against its actual engine.
- Complete the R06 benchmark qualification and make no comparative performance
  statement without reproducible evidence.

For vulnerability reporting, see [`SECURITY.md`](../SECURITY.md).

### Cloudflare Workers HTTP package

The `rossa/core` and `rossa/cloudflare` entries provide a portable HTTP surface and a module Worker handler. Local qualification covers decorated routes, plugin registration, guard denial, fallback, method handling and multiple cookies in `workerd`; see the repository's packed Worker fixture for reproduction. This evidence is local only and is separate from the local SSE, asset, and Durable Object room checks.

The Cloudflare packed-consumer fixture also exercises an SSE first frame and cancellation, guarded Workers assets, missing-asset policies, HEAD and conditional requests, room upgrades, broadcast and hibernation in local workerd. In that local fixture a Range request returned the full 200 response; deployed asset Range behavior is not qualified by this result. A separate hosted portfolio smoke exercised one account's configured page routes and chat, not general platform qualification.
