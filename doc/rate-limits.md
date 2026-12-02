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

The counter store is an in-memory `Map` local to each process. It does not
coordinate limits across workers, machines,
or restarts. Expired entries are swept periodically, and the store has a hard
limit of 100,000 keys. When full, a new key evicts the oldest stored key, which
can let that evicted identity start a fresh window. This bound trades strict
accounting for bounded memory during bursts of unique identities.

When running under Bun, identity comes from the socket peer address. A
forwarding header does not override that address. In socketless contexts such
as `Rossa.test()`, the first `X-Forwarded-For` value is used, falling back to
`127.0.0.1`; only use that mode with trusted test inputs because callers can
set the header themselves. The peer selection is handled by Rossa's `getIP` utility.

By default, responses include `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Denials return 429 with a
`Retry-After` value in seconds. Set `expose: false` to omit these headers.
Options are `max`, `windowMs`, and `expose`; the guard's error status and
message can also be customized through the standard second factory argument.
