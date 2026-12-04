# Rossa v0.2 capability guide

Rossa is a Bun-first TypeScript framework for HTTP APIs, WebSockets, SSE, and
MCP. It includes typed validation, OpenAPI and Fetch client generation,
SQLite repositories, and optional plugins, Redis adapters, and observability.
The acceptance guidelines below describe the behavior to preserve as these
capabilities evolve. The [support guide](production-support.md) lists
qualified configurations, and the [release checklist](release-checklist.md)
records acceptance of a specific package artifact.

Use the acceptance guidance in each section when changing the corresponding
area: preserve the documented public behavior, add focused regression coverage,
and update the linked support documents when limits or qualification change.
Treat a behavior as supported only within its stated scope. Keep open roadmap
work, failed or unscored measurements, and evaluation-only integrations out of
the supported capability claim until their own acceptance evidence passes.

## 1. Capability overview

| ID | Area | Current capability |
| --- | --- | --- |
| R01 | HTTP and routing | Decorated HTTP controllers, deterministic route dispatch, request/response helpers, static files and in-process request testing. |
| R02 | Guards and lifecycle | Global, class and method guard chains, wrapper behavior, request lifecycle hooks and managed shutdown. |
| R03 | Security | Configurable security controls and application-owned authentication/authorization boundaries. |
| R04 | Types and validation | Typed request context, schema parsing, input contracts, OpenAPI and generated Fetch clients. |
| R05 | Reliability | Opt-in resource limits, cancellation and bounded cleanup within the documented process scope. |
| R06 | Performance | Reproducible benchmark artifacts exist; only individually qualified rows support comparative claims. |
| R07–R08 | Testing and release | Automated test/build/package checks and release controls; see the checklist for current gate status. |
| R09 | OpenAPI and clients | Declared HTTP operations produce OpenAPI 3.1 and standalone typed Fetch clients. |
| R10 | WebSocket and SSE | HTTP upgrade controllers, topics, optional shared WSS adapters, and one-way event streams. |
| R11 | MCP | Guarded MCP controller integration with a tested, explicitly limited Streamable HTTP subset. |
| R12 | SQL and repositories | Typed repository APIs and a runtime-qualified SQLite dialect; other SQL adapters are not runtime-qualified. |
| R13 | Plugins | Explicit app-scoped registration, ordered startup and reverse-order cleanup. |
| R14 | Shared state | Optional Redis adapters for specific rate-limit, session and WSS contracts; no general distributed runtime. |
| R15 | Observability | Optional bounded events, metrics, DB timing and redacted diagnostics; no built-in exporter or endpoint. |
| R16–R17 | Developer tools and services | Optional CLI, scaffolds and inspection tools; no built-in job queue, scheduler or general DI container. |

## 2. Core HTTP and routing (R01 — P0)

Rossa registers class and method handlers through decorators and `Methods`,
then dispatches Bun `Request` objects through a request context and response
helpers. Route matching is case-sensitive and follows registration order for
eligible literal and named-parameter overlaps. `*` is a literal character,
not a wildcard. HTTP and WebSocket paths have separate route namespaces.
Duplicate declarations and invalid route definitions fail during registration.
HTTP provides explicit `HEAD`, inherited `OPTIONS` with `Allow`, and `404` for
unknown paths or unsupported methods. `app.test(request)` exercises the HTTP
pipeline without opening a socket.

Responses include JSON, text, HTML, redirects, cookies, files, compression,
conditional responses and byte ranges within the documented response
contracts. Static serving confines resolved files to its configured root and
supports the tested MIME, cache and validator behavior. See [routing style](routing-style.md),
[routing path rules](routing-paths.md), [feature reference](features.md#routing),
[response headers](response-headers.md), and [static-file behavior](features.md#static-files).

**Acceptance guidance:** keep the route/method/overlap matrix passing, verify
wire behavior for bodyless and conditional responses, preserve root
containment, and update route identity or response compatibility guidance with
any public behavior change.

## 3. Guards, middleware and lifecycle (R02 — P0)

`app.use()` registers global guards; `@use()` scopes guards to a controller or
method. Later global registrations run earlier. HTTP runs global guards before
route dispatch, then the selected route's class and method guards before its
handler. Guards may short-circuit or wrap the downstream response with
`await next()`. A guard should call `next()` once; repeated calls are observed
behavior, not a supported contract. Request-local data belongs on `ctx`.

The managed lifecycle reports startup, readiness, draining and stopped states.
Shutdown is idempotent and uses one deadline while closing accepted HTTP,
SSE, WebSocket and plugin resources covered by the lifecycle contract. It does
not cancel arbitrary handler promises that ignore cancellation and does not
install process signal handlers. See [guard guidance](guards.md),
[request lifecycle](request-lifecycle.md), [managed lifecycle and production
limits](production-support.md#capability-and-evidence-matrix), and [plugins](plugins.md).

**Acceptance guidance:** assert exact order on success, rejection, exception
and cancellation paths; retain request isolation; test listener and resource
cleanup on a live server; document work the application or host must perform.

## 4. Security (R03 — P0)

Rossa provides opt-in guards for bearer/JWT authentication, authorization,
sessions, CSRF, CORS, content and URL validation, rate limiting, security
headers, IP rules and request logging. Session signing requires an explicit
non-empty secret and versioned stores prevent stale writes from replacing
newer session state. JWT uses HS256; claim authorization, issuer/audience
policy and key rotation remain application responsibilities. CORS and MCP
Origin checks are not authentication. Live socket peer identity is used;
there is no trusted-forwarded-proxy configuration.

Body and parser limits are available as documented, with some limits opt-in.
Static paths are root-confined and repository SQL values are bound. WSS
handshake and subscription authorization are application policies. MCP tool
identity, tenant authorization and side-effect policy also remain in app code.
See [security policy](../SECURITY.md), [threat model](threat-model.md),
[security boundaries](security-boundaries.md), [JWT guidance](jwt-security.md),
[proxy and security headers](proxy-and-security-headers.md),
[resource bounds](resource-bounds.md), and [WSS security boundaries](websocket-security-boundaries.md).

**Acceptance guidance:** add negative tests at each changed trust boundary,
prove secrets and rejected inputs are not exposed in framework responses or
logs, and state which policy belongs to application code or deployment
configuration. Do not turn a focused test into a blanket security claim.

## 5. Types and validation (R04 — P0)

Request context supports explicit generics for route parameters, session,
validated body and application data. Raw request JSON defaults to `unknown`;
schema guards provide the validated/coerced boundary. Rossa's schema builders
support typed inference, parsing and issue paths, plus a documented subset of
JSON Schema and Standard Schema. JSON Schema projection does not represent
Rossa parsing transforms; unsupported constructs are reported rather than
silently widened. Response validation is opt-in and preserves valid response
bytes and metadata. See [schema guide](schema.md), [operation inputs](operation-input.md),
and [response validation](response-validation.md).

**Acceptance guidance:** check runtime output and inferred types independently,
preserve issue paths and redaction, and test the documented schema subset and
unsupported cases. Keep raw input distinct from parsed application values.

## 6. Reliability and lifecycle management (R05 — P0)

Configurable HTTP concurrency, WebSocket connection/topic, request-body,
parser, cache and pending-history limits are available in their documented
scopes. Many caps are opt-in; omitted options preserve the stated defaults.
SSE cancellation releases helper-owned streams and timers. WSS cleanup and
managed shutdown have local listener evidence. SQLite writer contention is
bounded by its configured retry and timeout behavior. These controls do not
bound Bun's lower-level transport buffers, arbitrary application work, or
deployment-wide capacity. See [resource bounds](resource-bounds.md),
[request lifecycle](request-lifecycle.md), [database guidance](db.md), and
[production support](production-support.md).

**Acceptance guidance:** test admission and release on normal completion,
cancellation, rejection and failure; test deadline behavior against live
connections; state process scope and any opt-in default. Do not infer a
production capacity figure from a limit test.

## 7. Performance engineering (R06 — P0)

Benchmark scripts and retained records cover selected HTTP, SQLite, SSE, WSS,
MCP, telemetry and peer-framework workloads. A result supports only its
recorded source/package/runtime, workload and machine configuration. Some
required rows remain unscored because variability exceeds the qualification
threshold; strict 10,000 RPS attempts failed and are retained as failures.
The WSS smoke is not a capacity test, and local measurements are not
production guarantees. There is no general performance or capacity claim.
See [benchmark method and disposition](benchmarks.md),
[qualification records](benchmarks-v0.2.0-qualification.json),
[retained benchmark data](benchmarks-v0.2.0-final.json), and the
[release checklist](release-checklist.md#candidate-and-same-revision-qualification).

**Acceptance guidance:** publish comparisons only from reproducible,
individually scored records with matching artifact and workload provenance.
Keep failed, noisy and exploratory measurements visible as such; never promote
them to supported performance behavior.

## 8. Testing and release engineering (R07–R08 — P0)

The repository includes focused and integration tests, type/declaration checks,
package-consumer checks and hosted runtime/OS workflows. The documented support
floor is Bun 1.4.5 and TypeScript 5.9.3; TypeScript 7.0.2 is an additional
consumer compatibility target. Qualification applies only to tested runtime,
compiler, OS, architecture and candidate combinations. Package artifact
retention, provenance, migrations, security review and benchmark gates have
their own release criteria. The exact current pass/fail state changes over
time, so use the [release checklist](release-checklist.md) and
[support matrix](production-support.md#runtime-and-compiler-support) as the
source of truth.

**Acceptance guidance:** qualify the exact candidate artifact and supported
matrix, run the listed checks, preserve their results and close each checklist
gate with evidence. A successful source test run alone does not qualify a
published package or release.

## 9. OpenAPI, typed RPC and client integration (R09 — P1)

Decorated HTTP operations expose immutable descriptors for generation of
OpenAPI 3.1 documents and standalone TypeScript Fetch clients. The OpenAPI
generator rejects unsupported schema projections and route conflicts. Client
inputs model declared wire fields; results distinguish declared statuses,
unexpected statuses and transport/input/auth/decode failures. Generated
clients use standard Fetch and do not import Rossa or Bun. They make one
request per invocation and do not generate WebSocket, MCP or SSE clients.
See [OpenAPI and client generation](openapi.md) and [operation input contracts](operation-input.md).

**Acceptance guidance:** keep snapshots deterministic, verify generated output
with a consumer compiler, and exercise declared and unsupported contract
cases. Keep each non-HTTP protocol on its own contract.

## 10. Real-time infrastructure (R10 — P1)

Decorated WSS controllers support handshake guards, per-connection state,
topics, membership, presence, broadcasts and configured message/capacity
limits. Local manager state is process-scoped. Optional Redis-backed shared
presence and broadcast adapters have separate-process tests, but Pub/Sub is
best-effort: acceptance by a transport is not client delivery, and there is
no durable broadcast, total order, high availability or cross-region claim.
Topic history adapters own durable retention.

SSE helpers emit server-to-client event streams and clean up supported
producers on disconnect. Rossa does not retain an SSE replay log, read
`Last-Event-ID` automatically, or send automatic heartbeats. Proxy buffering
and timeout behavior must be checked in the deployment. See [WebSocket guide](websockets.md),
[SSE guide](sse.md), and [shared-state adapters](shared-state-adapters.md).

**Acceptance guidance:** test handshake authorization, membership cleanup,
capacity and cancellation; distinguish attempted, accepted and delivered
messages; test adapter failure and tenant boundaries; document replay and
proxy behavior only when independently evidenced.

## 11. MCP and AI-connected services (R11 — P1)

Rossa mounts decorated MCP controllers backed by the official server SDK.
Global and class guards run before the configured handler, and request-local
context is supplied to its builder. The qualified subset covers POST
Streamable HTTP tool flows, notifications, selected JSON-RPC behavior and a
packed official-client example. It does not establish blanket protocol
compliance: GET SSE, session resumption, resources, prompts, subscription
delivery and broader cancellation remain unqualified. Origin is not
authentication; tool authorization and side-effect policy are application
owned. See [MCP feature reference](features.md#mcp-model-context-protocol)
and the [support matrix](production-support.md#capability-and-evidence-matrix).

**Acceptance guidance:** test the exact advertised capability and transport,
guard-before-discovery/call ordering, tenant isolation and declared schemas
with an independent client for interoperability claims. Name untested
transports and capabilities.

## 12. SQL repository and storage (R12 — P1)

`DbRepository` offers typed CRUD/filter operations, schema definitions,
transactions, indexes and inspection. Values are bound and dynamic identifiers
are checked against repository metadata. SQLite is runtime-qualified for the
documented file-backed setup, WAL and tested transaction/concurrency behavior.
WAL still permits one writer at a time. PostgreSQL, MySQL and MariaDB adapters
are exported, but have no real-engine runtime qualification. Rossa does not
provide a general ORM or destructive migration runner. See [database guide](db.md)
and [dialect support notes](../src/db/dialects/README.md).

**Acceptance guidance:** prove binding, transaction rollback, mapping,
contention and cleanup against the real engine before extending an engine's
support claim. Keep migration and backup responsibility explicit.

## 13. Plugins and extensibility (R13 — P1)

`app.usePlugin(...plugins)` registers plugins explicitly on one app.
`createPlugin()` defines reusable factories, and Rossa includes opt-in
`healthPlugin()` and `requestLoggingPlugin()` factories. `app.start()` runs
initializers in dependency order. Startup failure rolls back
completed plugins; cleanup attempts all disposers and reports failures.
Plugin contexts expose narrow controller, guard, MCP and typed-service
contributions without exposing router internals. There is no general-purpose
dependency-injection container or plugin subpath package API. See [plugin guide](plugins.md).

**Acceptance guidance:** test dependency ordering and cycles, duplicate
registration, two-app isolation, startup rollback, cleanup failures and
consumer-visible types. Keep additions within the documented extension
boundary.

## 14. Horizontal scaling and distributed state (R14 — P1)

The default in-memory rate counters and WSS state are process-local. Optional
Redis adapters provide atomic rate-limit storage, versioned session storage and
shared WSS presence/broadcast APIs. Each adapter covers a specific contract;
using one does not make unrelated framework state distributed. Redis Pub/Sub
does not provide durable delivery or high availability. Redis HA, replication,
cross-region consistency and deployment-wide capacity are not qualified. See
[shared-state adapters](shared-state-adapters.md) and the
[process-local state inventory](production-support.md#process-local-state-inventory).

**Acceptance guidance:** specify atomicity, expiry, failure and recovery
semantics per adapter; test independent clients or processes where the claim
requires them; keep default local behavior and adapter limits distinct.

## 15. Observability and production operations (R15 — P1)

Optional framework events cover selected HTTP/MCP outcomes, bounded in-memory
metrics, explicit database timing, process-scoped WSS gauges and deterministic
redacted diagnostics. Sink delivery is bounded and best-effort; shutdown does
not flush. Diagnostics and metrics are not exposed over HTTP by default.
There is no OpenTelemetry exporter or deployment-wide telemetry guarantee.
Applications own sink delivery, access control, retention and operational
alerting. See [observability](observability.md), [diagnostics](diagnostics.md),
[operations runbook](operations-runbook.md), and [security boundaries](security-boundaries.md).

**Acceptance guidance:** assert stable event identity, request isolation,
redaction, bounded storage and failure behavior. Treat custom sinks and local
diagnostic snapshots as operational data requiring application controls.

## 16. Developer tooling and optional services (R16/R17 — P2)

The optional `rossa` CLI scaffolds controller/resource files and inspects
routes, contracts and redacted diagnostics from an explicit app entry point.
Inspection does not start the server or discover/register files. Scaffolding
refuses overwrite and escaping output paths. Bun's `--watch` is the documented
development reload path; it is not a graceful async-resource shutdown
guarantee. Runnable examples cover REST/guards, authentication, SQLite,
real-time, MCP and plugins. See the [CLI guide](cli.md) and
[repository example index](https://github.com/MARKjotep/rossa/blob/a679f990ee10f025df0ea8c1d54296525a2df3f3/examples/README.md).

Rossa intentionally does not include a background job queue, scheduler or
durable job engine. Applications own those services and their persistence.
Typed plugin services are app-scoped, not a general DI system. No capability
claim is made for automatic project discovery or code generation beyond the
documented CLI commands.

**Acceptance guidance:** verify packed CLI behavior in a clean consumer,
including path safety and listener-free inspection; run advertised examples
against the package artifact; keep queue, scheduler and DI proposals separate
until they have explicit interfaces and acceptance criteria.

## Maintaining this guide

When a behavior, support claim, or acceptance guideline changes, update its
section here and the linked reference. Record release-specific evidence in the
checklist and keep the R01–R17 heading anchors stable.
