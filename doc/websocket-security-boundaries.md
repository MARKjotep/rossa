# WebSocket security boundaries

Rossa runs WebSocket route guards before the HTTP upgrade, but it does not
impose a universal WebSocket Origin policy. Applications must mount a guard
that fits their authentication model. Cookie-authenticated browser sockets
should check an explicit Origin allowlist to reduce cross-site WebSocket
hijacking risk. Token or ticket deployments should still authenticate the
handshake and authorize each protected action. Origin is a browser policy
signal, not a user identity: non-browser clients can choose their own header.
See the [WebSocket guide](websockets.md) for handshake and connection details.

## What the tests establish

| Boundary | Evidence | Qualified behavior |
| --- | --- | --- |
| Origin before upgrade | `test/Security/websocket-origin-contract.test.ts` | An app-mounted global guard returns HTTP 403 for a hostile or absent Origin before `open()` and before topic membership; the configured trusted Origin reaches the route. |
| Handshake identity | `test/WSS Security/ws-identity.test.ts` (`typed WebSocket identity`), `test/WSS Security/websocket-security.test.ts` (`WebSocket authorization and abuse limits`) | Guard-populated identity is carried into `Websocket.user`; the bearer guard test rejects an unauthenticated handshake and accepts a valid token. Authentication is app-configured. |
| Subscription and message authorization | `test/WSS Security/group-chat.test.ts` (`group chat controller integration`), `test/Methods/realtime-release.test.ts` (`realtime release qualification`) | The group-chat test checks persistent membership before joining and checks again before sending; the release test denies an unauthorized room-subscribe command. A successful handshake does not confer room or command permissions. Rossa does not infer those policies. |
| Incoming frame controls | `test/WSS Security/websocket-security.test.ts` | Bun's configured `maxPayloadLength` closes an oversized connection with code 1009. Rossa's optional per-socket `messageRateLimit` closes after the configured burst with code 1008 and skips the excess handler call. |
| Topic capacity | `test/WSS Security/upgrade-capacity.test.ts` (`pre-handshake WebSocket topic capacity`), `test/WSS Security/wss-cleanup-contract.test.ts` (`WSS open and close cleanup`), `test/WSS Security/group-chat.test.ts` (`group chat controller integration`), `test/WSS Security/wss-concurrent-membership.test.ts` | `capacityTopics()` lets the application declare topics before upgrade; a declared full topic returns HTTP 503 before `open()`. A topic known only later is checked by `subscribe()` and throws `TopicCapacityError`; the application handles that result in its action flow. If `open()` races into a late capacity error, the socket is closed with code 1008 after manager cleanup. Concurrent subscription admits one contender and releases its slot after cleanup. |
| Disconnect and failure cleanup | `test/WSS Security/wss-cleanup-contract.test.ts` (`WSS open and close cleanup`), `test/WSS Security/websocket-security.test.ts` (`cleans topic membership across repeated connection cycles`), `test/WSS Security/wss-state-churn.test.ts` (`releases connection, membership, admin, and settled history state`) | An exception from `open()` cleans up any prior subscription; disconnect invokes `onClose` before manager cleanup, and cleanup still runs if the hook throws. Repeated cycles and state-churn tests verify process-local manager state is released. Cleanup is idempotent if Bun reports a later close after an `open()` failure. |
| Broadcast size and publish outcomes | `test/WSS Security/websocket-security.test.ts` (`WSS manager capacity and publish limits`) | The manager skips payloads exceeding `maxPayloadSize` (default 65,536 bytes) and maps publish results to sent, dropped, oversized, or backpressured. The backpressured outcome is synthetic; it does not qualify real slow-peer behavior. |

For capacity preflight, only topics returned by `capacityTopics()` can be checked
before upgrade. Its default implementation returns no topics; if an application
overrides it, it must return every topic it can determine at handshake time.
Topics selected later by a message/action are subject to `subscribe()`'s
capacity check after the socket has opened. Configure topic limits before the
handshake. The application remains responsible for deciding whether to expose
or recover from a late subscription failure.

The broader evidence is recorded in `.ai/reports/T010-threat-model.md` and
`.ai/reports/T013.md`. Those repository reports and the test files are not
included in the published package; test names above are evidence references,
not links in the packaged documentation.

## Ownership and limits

**Rossa guarantees covered here:** registered WSS routes use the normal global
guard pipeline before route handling; a guard response ends the handshake
request before Bun's upgrade call. The process-local topic manager enforces its
configured membership and payload limits. During close handling, the
`onClose(code, reason)` hook runs while membership state is still visible, and
manager cleanup runs in a `finally` block afterwards even when the hook throws.
If `open()` throws after a subscription, cleanup runs before the error is
re-thrown; late capacity errors are cleaned and close the socket with code 1008.
The single-process identity, subscription and cleanup evidence above is captured in
[`websockets.md`](websockets.md).

**Application-owned policy:** mount the Origin guard and handshake
authentication that match the deployment. Copy the authenticated identity into
guard context for connection hooks. Check authorization before every private
room join and protected message/action. A successful handshake grants no
automatic access to topics or commands. CORS configuration does not install a
WebSocket Origin guard.

**Bun behavior:** Bun performs the HTTP upgrade and owns frame buffering and
the configured `maxPayloadLength` enforcement. Rossa passes WebSocket options
to Bun and applies its own optional message-rate check in the message handler.
Rejected guard handshakes return an HTTP response; browser WebSocket APIs
normally expose a failed connection attempt rather than the response body or
status directly. The live contract test uses a raw local HTTP upgrade request
to observe the 403 status.

**Untested guarantees:** topic state and fan-out are process-local. No
cross-process delivery, ordering, durability, or distributed authorization is
qualified. The manager maps Bun's publish return values, but the tests do not
force real network backpressure, bound Bun's internal outbound buffer, or
establish slow-consumer delivery guarantees. See the
[`production-support.md` support matrix](production-support.md) for the wider
deployment limits.
