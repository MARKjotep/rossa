# Session manager

`SessionAuthInterface<TData>` handles cookie signing and exposes session data;
your application provides a required `SessionStore<TData>` for durable data.
The store contract uses versioned records and atomic commits so a request that
loaded an old session cannot write over a later update, rotation, or revocation.
The exported store types and `SessionAuthInterface` constructor are part of the
package API.

## Configure a store

Implement `load(sid)` and `commit(command)` in an application-owned adapter.
`load` returns a detached, live record or `undefined`; it must treat
`expiresAtMs <= now` as expired. `commit` must atomically apply a create,
version-checked update, rotate, or revoke and return `"conflict"` without
changing rows when the expected version is missing, expired, or stale. Reject
the promise for backend failures or ambiguous outcomes. The complete Bun SQL
reference adapter lives in the repository at
`examples/login/sqlite-session-store.ts`; copy or adapt it into your application
and use package exports for the types.

```ts
import { SessionAuthInterface, session } from "rossa";
import type { AuthConfig, SessionStore } from "rossa";
import { createSessionStore } from "./session-store"; // Your adapter factory

interface AccountSession extends Record<string, any> {
  userId?: string;
}

const config: AuthConfig = {
  COOKIE_SECURE: true,
  COOKIE_HTTPONLY: true,
  COOKIE_SAMESITE: "Lax",
  SESSION_LIFETIME: 31,
  COOKIE_LIFETIME: 31,
};
const store: SessionStore<AccountSession> = createSessionStore(db);
const sessions = new SessionAuthInterface<AccountSession>(
  config,
  process.env.SESSION_SECRET!,
  store,
);

await sessions.init();
app.use(session(sessions));
```

For opt-in shared sessions across Bun processes, pass the Redis store explicitly
to the same constructor. The application creates and closes the Redis connection:

```ts
import { createRedisClient, createRedisSessionStore } from "rossa";

const redis = await createRedisClient(process.env.REDIS_URL);
const store = createRedisSessionStore<AccountSession>(redis.client, "auth-v2");
const sessions = new SessionAuthInterface(config, process.env.SESSION_SECRET!, store);
app.use(session(sessions));
// During shutdown, stop serving requests before calling redis.close().
```

This adapter uses Bun 1.4.5's native client and was qualified with Redis 8.12.0.
Each version check and mutation is atomic in Redis, and Redis enforces the
requested TTL. A store error makes session middleware fail closed; there is no
per-process fallback. The adapter validates versioned records up to 65,536
UTF-8 bytes, rejects duplicate JSON object keys, limits JSON nesting to 64
levels and SIDs to 1,024 UTF-16 code units. TTLs must leave room for a safe
absolute expiry timestamp. Its Redis use does not promise high availability or
cross-region consistency; see the [shared-state
limits](shared-state-adapters.md#session-store).

`createSessionStore` above is application code implementing the documented
port; the constructor rejects a missing or malformed store and an empty
signing secret with a migration error. Check the environment value at startup
instead of relying on the TypeScript non-null assertion. Use a high-entropy
secret held in the deployment secret manager. `SESSION_LIFETIME` and
`COOKIE_LIFETIME` are separate durations in days, retain fractional-day
precision, and default to 31 days. The store owns authoritative row expiry;
the cookie lifetime controls the browser cookie. Adapters should clean up
expired rows that are never looked up again.

## Migrate existing adapters and rows

Replace subclasses that override `fetchData`, `saveSession`, and
`deleteSession` with a `SessionStore` implementation and pass it as the third
constructor argument. The framework verifies a cookie signature before it
calls `load`; a submitted SID is never used as an insert target. The store
must make each mutation atomic with respect to other operations on that same
logical store, issue a fresh nonempty version for each new generation, and
never turn an update into an insert.

Fence every legacy writer before serving requests through the versioned
adapter. A legacy writer that can update the same rows without checking the
version can bypass the stale-writer fence. The included SQLite reference uses
a separate `sessions_v2` table; that clean namespace does not copy old rows,
so deploying it requires users to authenticate again. It does not demonstrate
an existing-row migration. If preserving sessions is required, plan and
validate a one-time migration of verified SID, data, and expiry into the new
namespace, assigning a fresh version to each live row, while legacy writes
remain fenced.

For rollback to legacy code, first fence versioned writers, switch to a clean
legacy namespace, and invalidate versioned cookies; users authenticate again.
Do not restore an old session snapshot as a rollback shortcut: it can restore
credentials that were revoked after that snapshot. Keep signing-key changes
and store changes coordinated.

## Requiring and clearing a session

`session(service)` loads or creates a session; it does not require
authentication. Compose `requireSession()` after it on protected routes:

```ts
import { requireSession, session } from "rossa";

app.use(session(sessions));

@use(session(sessions), requireSession())
class AccountController {}
```

Missing, invalid, unknown, or expired credentials resolve as a fresh anonymous
session. `requireSession()` returns `401 Authentication required` unless a
stored session is present. An optional validator can check an application
identity field. Do not use a cookie-presence check as authentication.

Deleting the final key with `clear()` or deleting all data causes the guard to
revoke the loaded row and expire the cookie after a successful response.
Readonly mounts discard writes and never persist or revoke:

```ts
app.use(session({ auth: sessions, readonly: true }));
```

## Rotation, reset, and response timing

Call `rotate()` after successful authentication to stage a fresh signed SID.
Call `reset(data)` to stage a rotation and replace all prior data:

```ts
@route("/login")
class Login extends Methods {
  async post({ session, res }: ctx) {
    const user = await authenticate();
    await session!.reset({ userId: user.id });
    return res.success(200, { userId: user.id });
  }
}
```

**Behavior change:** `rotate()` and `reset()` now stage their work; they do
not delete the old row or commit an intermediate record when called. After
the downstream handler and guards return a 2xx or 3xx response, the session
guard prepares the final cookie and response, then commits one operation
using the original loaded SID and version. Repeated rotations keep only the
last candidate SID. A loaded session keeps its authentication state during
that request; rotating an anonymous session does not make it authenticated
for `requireSession()`. `reset({})` ends by revoking the original row and
expiring the cookie.

An exception, a 4xx or 5xx response, or an abort observed before commit
discards the staged change. **Handler side effects are not rolled back:**
database writes, emails, or other effects performed before a failed response
may already have happened. A retry must use fresh session state and account
for those effects. After the handler returns, the guard can only preserve the
response's status, status text, body stream, buffering marker, and headers
while adding the session cookie; it cannot reorder or undo handler effects.
Concurrent responses may also arrive at the browser out of order. Version
checks prevent a stale response from restoring a removed row, but an old
cookie may still arrive later.

Preflight serialization or response preparation failures return the guard's
generic `500` response (legacy guard error overrides may customize local
preparation failures). A store conflict returns a fixed generic `409`; a
store error or ambiguous outcome returns a fixed generic `503`. These failure
responses do not include the staged session cookie. Load errors return a
generic `503` before downstream authentication or application work. If the
client disconnects during commit, the mutation may have applied despite no
response reaching it; investigate ambiguous commits through the adapter.
Conflicts and backend failures are not retried automatically.

The guard reserves the configured session cookie name when wrapping a
response. It preserves unrelated repeated `Set-Cookie` headers and does not
read or buffer the body to add a cookie. Cookie serialization and headers are
prepared before storage commit; the wrapped response is returned only if the
commit succeeds. Oversized or otherwise unbuildable cookies therefore fail
before a write. Use `MAX_COOKIE_SIZE` and validate session payload size
appropriately.

WebSocket handshake mounts load session identity readonly, even when the
mount was configured writable. Bun upgrades inside downstream handling, so
a handshake cannot safely commit a changed session or deliver its cookie.
Perform session mutations on ordinary HTTP responses before opening a socket.

## SQLite evidence and deployment scope

The reference adapter uses Bun SQL `BEGIN IMMEDIATE` transactions and the
`sessions_v2` namespace. Its qualification is limited to the tested on-disk
fixture accessed through two separate SQL connections, including a stale
version conflict. This does not establish behavior across independently
running processes, machines, or a shared service. Broader backend and
cross-process claims are reserved for the project's R14 shared-state work;
this guide makes no such qualification.
Choose and validate your database's transaction, expiry, backup, and
availability behavior for your deployment.

For typed session data, parameterize `SessionAuthInterface<TData>` and use
`SessionContext<TData>` in handlers. See the [API reference](features.md#authentication)
for related authentication helpers.

The `TData` parameter is a TypeScript contract, not a runtime schema. The
included SQLite adapter parses `row.data` and asserts it as `Partial<TData>`;
it assumes the database contains application-owned values written by this
adapter. If data can be modified outside the trusted application, validate its
shape before relying on it. Malformed stored JSON also causes the adapter's
load operation to fail rather than being repaired or treated as valid data.

## 0.1.7 migration and rollback rehearsal

The 0.1.7 session API used a subclass with `fetchData`, `saveSession`, and
`deleteSession` hooks and allowed an omitted signing salt. The new constructor
requires `(config, secret, store)`. The documented legacy fallback `salty` is
public and must not be retained to avoid cookie invalidation. Existing cookies
signed with that value do not authenticate under a newly configured secret.

The repository's T478 fixture uses a temporary on-disk SQLite database. It
checks rejection of a legacy-signed cookie by the new service, successful
authentication after writing a new-secret session, rejection after revoking
that session, an empty rollback namespace, preserved application data, and
`PRAGMA integrity_check = ok`. Reproduce with:

```sh
bun test test/fixtures/release-migration/rollback-rehearsal.test.ts
```

This fixture demonstrates library-level namespace and integrity behavior; it
does not execute the old 0.1.7 runtime, simulate deployment writer fencing, or
qualify an application backup/restore system. A deployment must fence writers
as described above and rehearse its own database recovery. Exact final-artifact
qualification remains a release checklist gate.

## Revocable session-bound CSRF tokens

The legacy `csrf()` guard and synchronous `csrf.issue()` use stateless
double-submit comparison. Issuing a new cookie does not revoke a previously
issued matching pair. Applications needing revocation can create a paired guard
and asynchronous issuer with `csrf.session()`:

```ts
const sessionCsrf = csrf.session({
  store: csrfStore, // application-provided durable shared store
  scope: (ctx) => authenticatedSessionId(ctx),
  ttlMs: 30 * 60 * 1000,
  // mode: "double-submit", bodyField: "csrf_token",
  // cookieName: "csrf_token", headerName: "x-csrf-token",
});
// Protect unsafe routes with sessionCsrf.guard().
// In an authenticated token endpoint:
const { token } = await sessionCsrf.issue(ctx);
```

`scope` must derive a stable, nonempty identifier exclusively from the trusted,
authenticated server-side session, never from an unverified client value. The
application's `CsrfTokenStore` must implement `rotate(scope, record)` as an
atomic, durable replacement of the one current record for that scope and
`get(scope)` as a consistent read of that record across all instances. A
record contains a SHA-256 `digest` and `expiresAt` in Unix milliseconds; no
raw token needs to be stored. Expired records may be deleted. Configure
`ttlMs` as a positive integer no greater than 86,400,000 (24 hours).
Concurrent rotations leave only the last durable record valid; a response that
arrives later can therefore carry an already superseded token, so the client
may need to request another. Session revocation should also remove its CSRF
record, and scopes must not be reused across authenticated sessions.

The guard checks the same cookie and header or body rules as the paired issuer's
configuration and returns the normal CSRF 403 response when scope or current
state is missing, expired, mismatched, or a scope/store lookup fails. Body mode
retains the configured body-size limit and 413 response. Issuance rejects its
promise if scope resolution or storage fails and writes no token cookie in
that case; the application should handle that failure with an appropriate
error response. Both issuer and guard must use the same configuration and
shared store. The store must provide the consistency and atomicity described
above; an in-process map does not provide cross-instance revocation.
