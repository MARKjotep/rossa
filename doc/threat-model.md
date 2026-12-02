# Rossa threat model

Reviewed: 2026-12-01  
Scope: the Rossa 0.1.7 framework behavior described in this package. This is a
maintained statement of scoped controls and remaining responsibilities, not a
claim that every application or deployment is secure.

## Scope and assumptions

Rossa is a Bun and TypeScript framework for HTTP routing, guards, static files,
sessions and JWT helpers, WebSockets, SSE, MCP endpoints, and database access.
The model assumes a supported Bun runtime, a single Rossa process unless an
application explicitly supplies shared infrastructure, and an operator who
controls deployment secrets, network exposure, storage, and application route
policy. See the [production support matrix](production-support.md) for runtime
qualification and deployment limits.

The main assets are user and tenant data, credentials and signing keys, session
and refresh state, files exposed by static mounts, database integrity and
availability, and server capacity. Relevant threat actors include unauthenticated
Internet clients, authenticated users attempting cross-tenant or privilege
abuse, hostile browser origins, malicious or compromised dependencies, and
operators or proxies with incorrect trust configuration. The trust boundaries
are the client-to-Bun listener, Rossa guard-to-handler transition, application
authorization and tool callbacks, proxy-to-origin network, filesystem root,
database adapter, and external session/refresh stores.

In the table, “framework control” describes implemented behavior with named
evidence. It does not mean that the feature is enabled in every app. Application
owners choose route guards and authorization; deployment owners control secrets,
network and proxy policy, runtime configuration, and durable/shared services.
Evidence test names refer to repository tests and are not package links. The
linked guides are included in the published package.

## Threat scenarios and ownership

| Surface and abuse scenario | Framework controls and evidence | Residual risk and owner / next action |
| --- | --- | --- |
| **HTTP routes and request bodies:** an unauthenticated caller reaches a sensitive endpoint, sends oversized or complex input, exploits guard ordering, or induces sensitive error logging. | Global, controller, and method guards run before handlers according to the documented pipeline; body parser defaults and opt-in structural/body limits are described in [guards](guards.md), [resource bounds](resource-bounds.md), and [request lifecycle](request-lifecycle.md). Error logging uses a fixed marker when enabled. Evidence includes `test/Routing/request-lifecycle-contract.test.ts`, `test/Security/admission-limits-contract.test.ts`, and `test/Security/error-redaction-contract.test.ts`. | No route is authenticated automatically. Raw request helpers and several structural/body caps are unbounded unless configured; `Rossa.serve()` does not impose a global body cap or request admission cap by default. Application owners must classify routes, install authentication and authorization, and configure suitable bounds. Deployment owners must set Bun/proxy limits and monitor capacity. |
| **Cookies and server-side sessions:** an attacker steals or fixes a session, or a weak secret, unsafe cookie setting, stale store row, or non-atomic rotation compromises identity. | Cookie defaults, signing behavior, `requireSession()`, staged rotation, and the versioned adapter contract are described in [session authentication](session-auth.md). Signing requires a non-empty secret; cookie defaults include HttpOnly, Secure, SameSite=Lax, and path `/`. Evidence includes `test/Auth/session-*`, `test/Security/deny-require-session.test.ts`, and the two-connection on-disk SQLite session fixture described in the guide. | Runtime does not enforce secret entropy or length. Applications supply the session store and own its atomicity, persistence, availability, expiry cleanup, and access policy. The SQLite fixture does not qualify independently running processes or a shared backend; broader backend qualification remains for R14. Handler side effects are not rolled back when session commit is skipped or fails, and clients may receive concurrent responses out of order. Operators must fence legacy writers during migration, use reauthentication when adopting the clean `sessions_v2` namespace or rolling back, provide a high-entropy deployment secret, choose cookie settings for TLS and site topology, and monitor/backup the store. |
| **JWT access and refresh tokens:** a stolen, forged, replayed, or mis-scoped token is accepted, or secret rotation invalidates active credentials. | [JWT security](jwt-security.md) documents HS256-only verification, timing-safe signature checking, `typ`, finite `iat`/`exp`, expiration, and replacement of issue-time claims. Evidence includes `test/Auth/jwt-validation-contract.test.ts` and `test/Auth/jwt-refresh-replay.test.ts`. | A valid signature alone does not enforce issuer, audience, `nbf`, subject, tenant, scope, or authorization. Key strength is not enforced; key replacement immediately invalidates old tokens and there is no overlapping-key rotation support. Refresh replay resistance depends on an injected store whose `consume()` is atomic and durable as required by the deployment. Application owners validate claim meaning and authorize every operation; operators manage high-entropy keys and the refresh store. |
| **WebSockets:** a hostile site opens a cookie-authenticated socket, or a connected user joins a private topic, sends abusive frames, or exhausts connection resources. | WSS route guards execute before upgrade; configured Bun frame limits and optional Rossa message-rate, topic capacity, and broadcast-size checks are covered in [WebSocket security boundaries](websocket-security-boundaries.md) and [resource bounds](resource-bounds.md). Evidence includes `test/Security/websocket-origin-contract.test.ts`, `test/WSS Security/websocket-security.test.ts`, and `test/WSS Security/upgrade-capacity.test.ts`. | There is no universal Origin or authentication policy. Origin is not identity, and handshake success does not authorize topics or actions. Topic membership and fan-out are process-local; real network backpressure and cross-process behavior are not qualified. Application owners install an Origin policy appropriate for browser cookies, authenticate handshakes, and authorize each private action. Operators configure limits and test proxy upgrade behavior. |
| **SSE:** an unauthorized subscriber observes a private stream, or a long-lived producer consumes resources after a disconnect. | SSE requests follow ordinary route selection and guards; stream helpers encode event responses and support cancellation. [Request lifecycle](request-lifecycle.md) and [production support](production-support.md) describe cancellation and lifecycle coverage. Evidence includes `test/Methods/realtime-release.test.ts` and `test/Methods/managed-lifecycle.test.ts`. | The framework does not authenticate subscribers, promise replay or durable delivery, or cancel arbitrary handler promises. Applications must guard subscriptions, scope emitted data, and stop producer work on cancellation where possible. Operators must configure stream timeouts and proxy buffering/disconnect behavior. |
| **MCP:** a remote caller invokes tools without authorization, crosses tenant boundaries, or mistakes Origin validation for authentication. | MCP uses the SDK request handler; global and class guards run before tool handling, and optional Origin matching is documented in the [MCP guide](features.md#mcp-model-context-protocol). The guide and [production support matrix](production-support.md) state the tested client/transport subset and its gaps. Evidence includes `test/MCP/mcp-guards.test.ts`, `test/MCP/origin-wildcard.test.ts`, and the packaged example qualification recorded in the support matrix. | Origin is disabled when unset and requests without Origin pass. Origin and browser CORS are not authentication. GET SSE/session resumption, resources, prompts, cancellation, and broad protocol-version compatibility remain unverified. Application owners must authenticate the endpoint, authorize each tool call and tenant-scoped data access, and avoid exposing shared state across requests. Operators must restrict endpoint exposure and assess SDK updates. |
| **SQL and persistence:** untrusted values alter a query, attacker-controlled identifiers change query structure, or weak transaction/durability assumptions lose or corrupt data. | Repository values are parameterized and schema identifiers are validated on covered paths. [Database guide](db.md), the [dialect guide](../src/db/dialects/README.md), and [production support](production-support.md) record SQLite behavior and engine qualifications. Evidence includes `test/DB/find-many.test.ts` and file-backed SQLite transaction/contention tests. | Raw SQL and every driver/path are not covered by those checks. PostgreSQL, MySQL, and MariaDB adapters are not runtime-qualified; repository transactions do not provide nested savepoints. SQLite WAL permits one writer and must use a suitable local filesystem. Application owners keep identifiers in trusted schemas, bind values, and review raw SQL. Operators choose durability, backups, filesystem, access control, and engine-specific validation. |
| **Static files:** path traversal, symlinks, an overly broad mount, or a private file in a public root exposes source or user data. | Static serving confines resolved paths to the configured root, including symlink resolution, and supports scoped roots and extension policy. See [guards](guards.md#static-file-mounts), [feature reference](features.md#static-files), and [security boundaries](security-boundaries.md). Evidence includes `test/Request & Payload/static-files.test.ts` and `test/Static/static-scoping.test.ts`. | The framework cannot determine which files are sensitive or whether a chosen root is appropriate. Mount order can allow a static handler to run before an auth guard. Application owners place only public files under public roots, scope each mount, and order guards deliberately; deployment owners restrict filesystem permissions and avoid secrets/build artifacts in served directories. |

## Cross-cutting boundaries

- **CORS and CSRF:** CORS controls browser response access and is not
  authentication. CSRF policy must match the application's cookie model;
  double-submit tokens are not bound cryptographically to a session. See the
  [CORS guide](cors-policy.md) and [CSRF guard guide](guards.md#csrf-modes-and-token-issuance).
- **Rate limits and peer identity:** the in-memory fixed-window limiter is
  process-local, has a 100,000-key cap, and does not coordinate workers or
  restarts. Live server identity comes from Bun's socket peer; there is no
  trusted-proxy configuration. See [rate limits](rate-limits.md),
  [proxy identity](proxy-and-security-headers.md), and
  [production support](production-support.md).
- **Limits are conditional:** parser defaults, opt-in body caps, request
  admission caps, Bun transport settings, and WebSocket limits have distinct
  scopes. The [resource bounds guide](resource-bounds.md) records defaults and
  cache/disconnect boundaries. Configure what the application requires.
- **Security headers:** only the documented baseline headers are on by default
  when the `security()` guard is mounted. CSP and HSTS are opt-in and depend on
  application and deployment policy; see [proxy and security headers](proxy-and-security-headers.md).

## Maintenance

The maintainer reviews this model when a security-sensitive public behavior,
default, trust boundary, supported runtime, or dependency changes, and during
each security audit. Update the affected surface's scenario, evidence, residual
risk, and owner action together; keep links pointed at package-shipped docs and
record test names as scoped repository evidence. Recheck package smoke and
documentation links when changing the package file list. This review date
records the current assessment; it is not a promise of continuous monitoring.
