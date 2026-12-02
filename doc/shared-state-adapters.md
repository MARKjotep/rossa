# Shared-state adapter contracts

Rossa keeps its existing in-memory rate counters, WSS membership and topic state as the default for a single process. The types in `src/adapters` define opt-in integration ports; they do not add a backend or change those defaults. A multi-process deployment must explicitly configure a shared implementation for each required capability. An unavailable configured backend must never silently fall back to process-local state.

Use `createRedisClient()` from the package root for a first-party connection
setup path. It wraps Bun's native Redis client, verifies the connection with
`PING`, and returns the native client for composing capability adapters. See
the [Redis connection guide](db.md#redis-connection). Rossa does not create a
Redis server or silently connect Redis-backed stores; the application provides
the endpoint and owns shutdown.

The core exports capability-specific interfaces rather than a generic key/value store. `SessionStore<T>` remains the existing versioned contract in the session API; this guide does not redefine it. These contracts alone do not qualify any distributed implementation. Do not infer production support, cross-region linearizability, high availability, capacity, or deployment-wide durability from their presence.

## Backend errors

Adapters report an unavailable configured backend with `AdapterBackendUnavailableError`, including the affected capability (`rate-limit`, `session`, `presence`, or `broadcast`) and the original cause when available. Preserve the distinction between an unavailable backend and a normal capability result such as a rate decision or a session version conflict.

Failure behavior follows the capability:

- Configured rate enforcement fails closed when the atomic decision cannot be made.
- Session authentication fails closed on a store error. A compare-and-commit conflict remains the existing `"conflict"` result and is not a backend failure.
- Presence reports unavailable on a backend error. It must not return an empty authoritative membership list to hide an outage.
- Broadcast publish failures reach the caller or an observability hook. A failed distributed publish must not be replaced by a local-only echo.

## Rate-limit store

Implement `AtomicRateLimitStore.consume(key, limit, windowMs)` as one atomic fixed-window operation. It accounts for this request, creates or advances the counter, establishes server-side expiration, and returns `{ allowed, remaining, resetAtMs }` from the same operation. `resetAtMs` is an absolute Unix-millisecond timestamp based on backend time. Do not split increment and expiry into separate calls or extend the caller's window during retries.

The caller owns key construction and should include the intended tenant, principal or other policy scope. The backend validates positive safe-integer limits and window durations. A backend outage throws `AdapterBackendUnavailableError` for `rate-limit`; configured enforcement does not use the current process-local guard map as a fallback. The existing `rateLimit` guard remains in-memory unless an explicit runtime integration is added in a separate task.

The first optional backend is `createRedisRateLimitStore(client, namespace?)`, exported from the package root. Pass it a connected Bun `RedisClient` (for example, `const { client } = await createRedisClient(url)`) and close the owning connection during application shutdown. Each `consume` uses one Redis Lua operation, Redis server time, and an expiry created atomically with the first count. The optional namespace and caller key are encoded as UTF-16 code units, so delimiters and otherwise unusual JavaScript strings cannot collide. Keys must be non-empty and at most 1,024 UTF-16 code units; namespaces must be non-empty and at most 256 code units. Limits and window durations must be positive safe integers. This adapter does not wire itself into the request guard.

## Session store

Use the existing `SessionStore<TData>` contract exported by Rossa. A `load(sid)` result is a detached snapshot with its opaque version and expiry. `commit(command)` atomically applies `create`, `update`, `rotate` or `revoke`; update, rotate and revoke compare against the supplied expected version. TTL is part of the same atomic mutation. Return `"conflict"` only when the expected version no longer matches; surface backend failure separately with the session capability error.

Strictly decode bounded, versioned JSON records. Reject malformed or unknown record versions. A store must not silently use an independent local session map when the configured backend fails. See [session authentication](session-auth.md) for the framework contract and migration behavior.

The optional `createRedisSessionStore(client, namespace?)` uses Bun's native
`RedisClient` from Bun 1.4.5 and has been exercised with Redis 8.12.0. It stores
strict version-1 JSON records under a namespace-isolated, injectively encoded
SID key. SIDs are limited to 1,024 UTF-16 code units, namespaces to 256 code
units, and each serialized record to 65,536 UTF-8 bytes. TTLs are positive
safe-integer milliseconds that leave room for a safe absolute expiry timestamp;
the default 31-day session lifetime is within that range. Redis enforces expiry
on the key. Create, update, rotation and revocation run as one Lua operation;
updates, rotation and revocation are fenced by the stored opaque record version.
Loads return detached data and an expiry derived from Redis server time. The
opaque compare-and-commit version binds the generated record version to the
exact loaded bytes. Malformed, duplicate-key, unknown-version, over-deep and
oversized data are rejected on load and mutation. Redis command failures surface
as `AdapterBackendUnavailableError("session")`; the adapter has no local
fallback. The application owns the client and its reconnect/availability
policy. A reconnecting client cannot make a failed or ambiguous mutation safe
to retry automatically. Redis replication, high availability and cross-region
consistency are not implied.

## Presence leases

Key each membership by the full tuple `(tenantId, roomId, memberId, instanceId)`. `instanceId` identifies one process lifetime, so a reconnecting process gets a new identity. Renew an expiring lease with `renewLease`; the backend returns its expiry timestamp using backend time. Disconnect cleanup calls `removeInstanceMembership` with the exact tuple, so it cannot delete another process instance's membership for that member.

`listRoomMembers(tenantId, roomId)` returns memberships that the backend considers live. Expiration cleanup may lag only up to the declared `reaperToleranceMs` after the lease expires. Keep the lease TTL and tolerance explicit and finite. If the backend fails, presence is unavailable; do not report an empty list as authoritative.

## Broadcast transport

`BroadcastTransport` provides tenant-scoped live best-effort fan-out. A version-1 envelope has exactly `version`, `messageId`, `sourceInstanceId`, `tenantId`, and `payload`. `validateBroadcastEnvelope` rejects unknown versions, extra fields, malformed identifiers, non-JSON or prototype-bearing values, and envelopes beyond the configured UTF-8 byte limit. Defaults are 65,536 bytes per serialized envelope and 256 bytes per ID field. Do not serialize executable values, custom class instances, accessors, cycles, or prototype-bearing records.

Each transport declares `maxEnvelopeBytes`, `duplicateWindowMs`, and `maxRememberedMessageIds`. Duplicate suppression is bounded by both its time window and retained-ID count; it is not durable deduplication. Delivery is live and best effort: disconnects can lose messages, and no durable replay or total ordering is promised. `sourceInstanceId` supports origin handling, but adapters must not emit a local-only substitute when publish fails. Preserve tenant scope when publishing and subscribing.

## Persistence and qualification limits

Persisted adapter records use bounded, versioned JSON and strict decoding. Reject unknown versions, malformed fields, oversize values and unsupported serialization types as errors. Apply TTL using backend time where the backend supports it, and never extend a requested TTL. Atomicity is per capability operation/key only; these ports do not define a transaction across rate limits, sessions, presence and broadcast.

The Redis rate-limit, presence and broadcast adapters are opt-in capability implementations. Their tests do not establish WSS runtime integration or full multi-process qualification for R14. Qualify each capability and its framework integration separately, record the exact server and client versions exercised, and keep the native Bun Redis client dependency-free.

## Redis presence and broadcast adapters

`createRedisPresenceStore(client, namespace?)` takes an already connected Bun
`RedisClient`; the application owns and closes it. Membership key parts are
encoded as UTF-16 code units, so separators and unusual JavaScript strings do
not collide. A room index is capped at 10,000 current memberships; an attempt
to exceed that cap is reported as a presence backend error. Lease TTLs are
positive integers up to 59 seconds. The room-index expiry adds a one-second
safety grace after the latest lease expiry; together, the lease ceiling and
grace stay within the declared `reaperToleranceMs` of 60 seconds.
Renewal, expiry assignment and index update run in one Redis script using
Redis server time. Listing removes expired or orphaned index rows and strictly
decodes version-1 records. The room index expires one second after the latest
member lease expiry. Renewal, removal and listing prune expired rows before
recalculating that expiry, so even when a short lease shares an idle room
index with a longer lease, the stale row cannot remain past its own expiry
plus 60 seconds, while the index does not expire before the final lease key.

`createRedisBroadcastTransport(publisher, subscriber, options?)` takes two
distinct connected Bun clients. The publisher handles `PUBLISH`; the dedicated
subscriber client handles Pub/Sub subscriptions because Bun places it in
subscriber mode. The adapter neither duplicates nor closes either caller-owned
connection. Options configure maximum serialized envelope bytes (default
65,536), ID bytes (default 256), duplicate window (default 30 seconds),
remembered IDs per subscription (default 4,096), and simultaneous subscriptions
(default 1,024). These limits are finite and checked. Channels encode the full
tenant ID as UTF-16 code units after applying the same UTF-8 byte limit used by
envelope validation. Outgoing envelopes are validated before publish
and incoming messages are size checked, parsed and validated before delivery;
malformed messages are discarded. Duplicate suppression is local to each
subscription and bounded by both time and retained-ID count.

Redis Pub/Sub is best-effort live fan-out: disconnects can lose messages, and
the adapter offers no durable replay or total ordering. Publish and subscribe
backend failures surface as `AdapterBackendUnavailableError("broadcast")`;
there is no process-local echo or fallback. These adapters do not wire
themselves into WSS lifecycle/runtime; see the WSS integration guide below for
the explicit runtime API. These adapters do not, by themselves, qualify
multi-process R14 behavior.

## Shared WSS runtime

Pass `sharedState` to `app.serve(server, wssOptions)` with a `PresenceStore` and
`BroadcastTransport`. Use separate connected Redis command, publisher and
dedicated subscriber clients; the application owns and closes all clients
after server shutdown. Rossa creates one process-lifetime `instanceId` when
omitted. Tenant IDs must come from server-side authorization and must never be
accepted from a client frame.

```ts
const presenceStore = createRedisPresenceStore(commandClient);
const broadcastTransport = createRedisBroadcastTransport(publisher, subscriber);
app.serve({ port: 3000 }, { sharedState: { presenceStore, broadcastTransport } });
```

Controllers opt in per tenant and logical topic with `manager.subscribeShared`
and `manager.unsubscribeShared`; `membersShared` is an authoritative backend
read and propagates errors. `broadcastShared` publishes before local fan-out
and rejects without local echo if Redis rejects the publish. Its result reports
transport acceptance and local Bun publish statuses, not client delivery.
When a shared topic config enables `presence`, join and clean leave frames use
the same `{ type, topic, member, members }` shape and are published through the
tenant transport with a post-change authoritative roster. A process crash does
not fabricate a leave event; its membership disappears through lease expiry.
Existing `subscribe`, `unsubscribe`, `members` and `broadcast` stay
process-local. Shared physical channel names encode both tenant and topic so
same-named topics cannot cross tenant boundaries.

An optional `sharedState.onError(error)` callback receives a
`SharedWssBackendError` with an operation name and a fixed sanitized message.
The corresponding awaited shared operation rejects with the same sanitized
error. Raw backend messages, connection URLs and credentials are not copied to
the callback or rejection. The WSS close lifecycle awaits shared removals with
`manager.cleanupShared()`; the existing synchronous `cleanup()` and
`unregister()` methods retain their local cleanup behavior.

The default lease TTL is 30 seconds and renewal interval is one third of the
TTL. Both are configurable; renewal must be positive and shorter than the TTL,
and the TTL cannot exceed the store's `reaperToleranceMs`. Rossa caps leases
at 59 seconds and renewal intervals at 30 seconds. Setup and renewal failures
do not create local-only shared presence; affected sockets close with
a generic server error on renewal failure. Presence records include connection
and process instance IDs, but remote nickname/profile fields are unavailable.
Clean close removes only the exact process-instance lease; process death is
observed through lease expiry within the store's declared reaper tolerance.

Redis Pub/Sub is best-effort: duplicates are suppressed only within the
adapter's bounded window, disconnects can lose frames, and no durability,
total ordering or high availability is promised.
