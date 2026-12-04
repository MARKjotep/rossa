# Rossa 0.2.0 release notes (planned)

**Draft: release qualification and publication are pending.** This page
describes the staged 0.2.0 candidate. It is not evidence that a final artifact
has passed the release gates. See the [release checklist](release-checklist.md)
and [qualified support matrix](production-support.md).

## Compatibility comparison with 0.1.7

## Fixes in the staged candidate

- Route parameters named `__proto__` are preserved as enumerable own
  properties for HTTP and WebSocket routes. The capture value remains raw.
  Existing parameter names and route selection retain their behavior.

The published `rossa@0.1.7` archive was fetched from npm. Its registry integrity
is `sha512-tAqqmxQq8ZWj3M90VsvJA8ioDe+t0x76blUU0w+cXntJVHTGTIcTe8PtcEtSkNVv6Ni7HO6qqaOtkZxaNkrbNQ==`
and its SHA-256 is
`7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`. A
repeatable declaration comparison against an isolated staged package found 184
baseline named root exports, 282 candidate named root exports, zero removed
root export names, and 98 additions. This is a root declaration comparison;
it does not compare private subpaths or prove behavior. The candidate archive
was built by the T478 isolated packed-consumer smoke from the current workspace.
Its digest and the comparison output are retained in the T478 report. Re-run
against the exact final tarball before release and retain that output in the
release evidence record; the final artifact identity belongs in that evidence
record, not in this packaged document.

The important intentional compatibility changes are:

- **Sessions:** `SessionAuthInterface` now requires a non-empty explicit
  signing secret and a `SessionStore` with atomic versioned `load`/`commit`.
  Subclasses implementing `fetchData`, `saveSession`, and `deleteSession` must
  migrate. The clean `sessions_v2` reference store does not copy old rows;
  users authenticate again. See the [session migration guide](session-auth.md).
- **Session writes:** `rotate()` and `reset()` stage one final change for the
  session guard to commit after a successful 2xx/3xx response. Failed responses
  discard staged writes, but cannot undo handler side effects. Conflicts return
  409; store failures return 503.
- **Compression:** response compression is opt-in; configure `Encoding` to
  retain compressed responses. The default is identity encoding.
- **Credentialed CORS:** wildcard origin reflection is no longer accepted
  with credentials. Configure an explicit origin or allowlist.
- **Routes and schemas:** malformed/repeated route parameter segments are
  rejected; built-in schema issues carry stable codes. `DbRepository` rejects
  unknown `where` columns before query construction.
- **MCP:** the class-only `registerMCP` contract and `@mcp(path, { origin })`
  options were already introduced in 0.1.7; they are part of the baseline, not
  new 0.2.0 breaks. Broader MCP protocol behavior remains limited; consult the
  support matrix.

## Migration examples

### Replace a legacy session subclass

Implement the versioned store port in application-owned code, use a strong
secret from the deployment secret manager, and explicitly choose the storage
namespace. The repository's SQLite adapter is a reference, not a package API.

```ts
import { SessionAuthInterface, session } from "rossa";
import type { AuthConfig, SessionStore } from "rossa";
import { createSessionStore } from "./session-store";

const secret = process.env.SESSION_SECRET;
if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 bytes");
}
const config: AuthConfig = { COOKIE_SECURE: true, COOKIE_HTTPONLY: true, COOKIE_SAMESITE: "Lax" };
const store: SessionStore<{ userId?: string }> = createSessionStore(database);
const sessions = new SessionAuthInterface(config, secret, store);
await sessions.init();
app.use(session(sessions));
```

Fence legacy writers before enabling the versioned store. The current SQLite
reference uses a clean `sessions_v2` table and requires reauthentication. If
session continuity is a requirement, write and validate a one-time copy of
verified live SIDs/data/expiry with fresh versions while all legacy writers
are stopped; no such migration is supplied by the framework.

### Restore compressed responses

```ts
const app = new Rossa({ Encoding: "br" });
```

Verify response headers and payload behavior in the application's own clients.
Do not assume the former default compression behavior.

## Upgrade and rollback

Retain the exact prior package artifact and backup application data according
to the application's database procedure. Fence legacy writers before
migration. On rollback, fence versioned writers, select an empty legacy session
namespace, and invalidate versioned cookies so users authenticate again. Do
not restore a stale session snapshot: a snapshot may contain credentials
revoked since capture. Keep the new signing secret out of old code and do not
restore the public `salty` fallback as a compatibility workaround.

The repository rehearsal exercises clean-namespace migration, old-cookie
rejection, successful new-secret authentication, revocation, empty-namespace
rollback, application-row preservation, and SQLite `integrity_check`. It is a
disposable one-process fixture, not a production deployment or old-version
runtime certification. Exact-candidate rollback evidence remains pending.

## Security and support boundaries

No release security certification is implied. Sessions require application
authorization and strong externally managed keys; JWT claim policy and refresh
storage are application responsibilities. Adapter data is trusted application
data unless the application validates it. Forwarded client-IP headers are not
trusted by Rossa. CLI generation rejects traversal, symlink escapes, existing
files, and uses exclusive creation, but generated output paths remain
application filesystem writes and should be run with appropriate OS privileges.
Diagnostics and telemetry are opt-in and redact values by construction, but
applications must still protect access to snapshots and sinks.

Current support is Bun 1.4.5 with TypeScript 5.9.3 for source/declaration
checks. The required hosted Ubuntu 24.04 x64 and macOS 15 arm64 checks,
same-candidate secret/dependency scans, exact artifact rollback, and final
review are pending. SQLite is the only runtime-qualified database engine;
Redis capabilities have their own same-candidate gates. See the
[support matrix](production-support.md) for capability-specific limits.
