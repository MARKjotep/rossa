# HTTP rate limits

Use the `rateLimit` guard to apply a fixed-window request limit:

```ts
import { rateLimit } from "rossa";

app.use(rateLimit({ max: 100, windowMs: 60_000 }));
```

The default is 100 requests per 60,000 ms. The guard counts requests by client
IP, HTTP method, and URL pathname; query parameters do not create separate
counters. The first request starts the window. Once the limit is reached,
further requests are rejected until that window expires. This is a fixed
window, so traffic can make a burst across the boundary between two windows.

By default, the counter store is an in-memory `Map` local to each process. It
does not coordinate limits across workers, machines, or restarts. Expired
entries are swept periodically, and the store has a hard
limit of 100,000 keys. When full, a new key evicts the oldest stored key, which
can let that evicted identity start a fresh window. This bound trades strict
accounting for bounded memory during bursts of unique identities.

To share counters through Redis, create a connection, pass its atomic store to
the guard, and close the connection during shutdown:

```ts
import { createRedisClient, createRedisRateLimitStore, rateLimit } from "rossa";

const redis = await createRedisClient(process.env.REDIS_URL);
const sharedRateLimitStore = createRedisRateLimitStore(redis.client, "api-v1");
app.use(rateLimit({ max: 100, windowMs: 60_000, store: sharedRateLimitStore }));

// In the application's shutdown hook:
redis.close();
```

A custom backend can implement the same contract. Select a shared backend and
namespace explicitly; all instances that should share a limit must use the
same backend, namespace, limit, and window. Separate namespaces isolate limits.
The backend operation must atomically increment the key, establish expiration
on the first request, and return its decision and absolute reset time in Unix
milliseconds. For example, given an application-owned backend with that atomic
operation:

```ts
import { rateLimit, type AtomicRateLimitStore } from "rossa";

const namespace = "api-v1";
const store: AtomicRateLimitStore = {
  async consume(key, limit, windowMs) {
    // Implement as one atomic transaction or script in your shared backend.
    return backend.consumeFixedWindow(`${namespace}:${key}`, limit, windowMs);
    // Returns { allowed: boolean, remaining: number, resetAtMs: number }.
  },
};
app.use(rateLimit({ max: 100, windowMs: 60_000, store }));
```

The key contains the effective client identity, method, and pathname (not the
query). A configured store error propagates before downstream handlers run;
there is no fallback to the local map. Handle backend availability as part of
operating the service. The in-process two-listener test uses a shared map fixture
for contract checks only; separate processes require a real shared backend.
The Redis release gate runs adapter and guard checks against a disposable Redis
service with independent clients; its separate process tests cover other shared
state capabilities. It does not demonstrate rate-limited HTTP listeners in
separate processes.

The effective identity is `req.ip.address`: by default the socket peer. An
explicit `trustProxy` policy can resolve a validated forwarded chain, starting
at a trusted peer and stopping at the first untrusted hop or the configured hop
limit. Trust only proxies controlled by your deployment. Malformed chains are
ignored. When no peer is available, identity is empty; socketless tests should
supply an explicit peer. See [proxy identity](proxy-and-security-headers.md#request-peer-identity) for details.

By default, responses include `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Denials return 429 with a
`Retry-After` value in seconds. Set `expose: false` to omit these headers.
Options are `max`, `windowMs`, `expose`, and optional `store`; the guard's error
status and message can also be customized through the standard second factory
argument.
