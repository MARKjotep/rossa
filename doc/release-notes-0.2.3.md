# Rossa 0.2.3 patch notes

This patch builds on published Rossa 0.2.2.

## HTTP and deployment

- Rossa prefers Brotli by default when the client accepts it and the response
  qualifies for compression. Set `Encoding: "none"` for uncompressed responses.
  `smartCache` can cache responses that vary only on `Accept-Encoding`. It
  keeps encoded and identity variants separate and checks client compatibility.
- The default client identity is the socket peer. Configure `trustProxy` to
  use a validated forwarding chain. For detached tests that exercise IP guards,
  pass a simulated peer to `app.test()`. See [proxy identity](proxy-and-security-headers.md#request-peer-identity)
  and [shared rate limits](rate-limits.md).
- Recognized missing static assets return an empty 404 with
  `Cache-Control: no-store`. See [static mounts](guards.md) for extension options.
- A request abort observed before response selection can produce an empty
  499 and a cancellation outcome. The `timeout(ms)` guard selects its
  configured response, 408 by default, when its timer wins. The handler may
  continue after that deadline. See [request lifecycle](request-lifecycle.md).

## WebSockets and SSE

- Graceful shutdown starts a WebSocket close with code `1001` and keeps the
  shutdown deadline for peers or cleanup that take too long.
- Bun's `maxPayloadLength` controls the inbound listener limit.
  `maxPayloadSize` controls topic publication size. Opted-in members can
  request their room's full membership snapshot. See [WebSockets](websockets.md).
- SSE helpers send `X-Accel-Buffering: no` by default. They support opting out
  per response and preserve explicitly supplied headers. See [SSE](sse.md).

## Sessions and SQLite

- Applications can opt into session-bound CSRF rotation with a shared store
  that atomically replaces the active token for the authenticated session.
  See [session authentication](session-auth.md).
- Opted-in SQLite immediate transactions can wait asynchronously for a write
  reservation. Use `busyTimeoutMs: 0` on the writer and `sqliteBusyRetry` on
  the transaction. The configured deadline covers admission, and the
  transaction callback runs at most once. See [SQLite and repositories](db.md).
