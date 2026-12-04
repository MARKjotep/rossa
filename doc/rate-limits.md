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

The store receives the same peer, method, and pathname key and returns the
allowance, remaining count, and reset time used for the response. A configured
store failure rejects the request before downstream handlers run; the guard
does not silently switch to local counters.

When running under Bun, identity comes from the socket peer address. A
forwarding header does not override that address. In socketless contexts such
as `Rossa.test()`, the first `X-Forwarded-For` value is used, falling back to
`127.0.0.1`; only use that mode with trusted test inputs because callers can
set the header themselves. The peer selection is handled by Rossa's `getIP` utility.

By default, responses include `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Denials return 429 with a
`Retry-After` value in seconds. Set `expose: false` to omit these headers.
Options are `max`, `windowMs`, `expose`, and optional `store`; the guard's error
status and message can also be customized through the standard second factory
argument.
