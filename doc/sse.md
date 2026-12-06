# Server-Sent Events (SSE)

Rossa exposes SSE helpers through `res.event`. SSE is one-way: the server sends
events over an open HTTP response. The response uses `Content-Type:
text/event-stream`, defaults to `Cache-Control: no-cache` and
`Connection: keep-alive` and `X-Accel-Buffering: no`, omits `Content-Encoding`, and disables Bun's request
timeout for that request. These defaults are in `Res._eventHeaders()` and the
`res.event` helpers in `src/http/res/res.http.ts`; `test/Methods/sse-encoding.test.ts`
checks the media type and uncompressed response bytes.

## Choose a producer

- `res.event.asyncStream(generator)` serializes each yielded object as JSON and
  other values with `String()`, then writes `data: <value>\n\n`. It closes
  when the generator finishes. On stream cancellation it calls the iterator's
  `return()` when available.
- `res.event.eStream(push, options)` calls `push` on an interval. Its interval
  defaults to 2,000 ms and is clamped to at least 1,000 ms. Each returned event
  is framed in this order: `retry`, `id`, `event`, then `data`, followed by a
  blank line. `data` objects are JSON encoded; other values are stringified.
  `retry` values below 2,000 are raised to 2,000 ms. An event with `end: true`
  closes the stream before emitting its other fields. The optional `fn()` result
  is passed as the argument to the next `push` call. On cancellation, the
  interval is cleared and `onCancel` runs.
- `res.event.readableStream(producer, onCancel)` exposes the stream controller.
  The application must write valid SSE framing and close or error the
  controller. `onCancel` runs on cancellation.

`eStream` currently emits `id` and `retry` only when their values are truthy,
so values such as numeric ID `0` and retry `0` are omitted. If these edge values
matter, write the frame with `readableStream` or choose nonzero values. The
existing framing and encoding checks are in `test/Methods/events.test.ts` and
`test/Methods/sse-encoding.test.ts`; `test/Methods/sse-contract.test.ts` pins
metadata ordering and the retry clamp.

The automatic `X-Accel-Buffering` hint can be omitted per response with
`{ accelBuffering: false }`: pass it as the second argument to `asyncStream`,
in the `eStream` options, or as the third argument to `readableStream` (after
`onCancel`, which may be `undefined`). An explicitly set header is preserved
even when this option is false. The hint only works when the proxy recognizes
and honors it; effective buffering depends on the proxy configuration.

## Reconnection, replay, and heartbeats

Rossa does not automatically read `Last-Event-ID`, retain events, or replay
missed events. An application can inspect the request header in its route and
implement its own authorization, cursor validation, retention, and replay
policy. The browser's EventSource reconnection behavior does not create server
replay by itself. `retry` is a client reconnection hint, not a replay guarantee.

There is no automatic heartbeat. `eStream` emits application payloads on its
interval; `asyncStream` emits only yielded values; and `readableStream` is fully
manual. If an idle connection needs a keepalive comment, the application can
write an SSE comment frame such as `: keepalive\n\n` using `readableStream`, or
choose an application event with `eStream`.

## Disconnects and deployment

On client disconnect, the SSE response stream is cancelled. Rossa calls the
producer cleanup supported by the selected helper: the async iterator's
`return()`, `eStream` interval cleanup and optional `onCancel`, or the manual
stream's optional `onCancel`. Live-listener cancellation is exercised by
`test/Methods/realtime-release.test.ts`. This cleanup applies to work exposed
through the stream; it does not cancel unrelated handler promises or other
application tasks. See [request and shutdown lifecycle](request-lifecycle.md#cancellation-boundaries)
for those boundaries.

The production guidance requires SSE pass-through and asks operators to
validate long-lived stream timeouts at the actual proxy or load balancer
(`doc/production-support.md`). This repository does not qualify a particular
proxy's buffering behavior or prescribe a vendor-specific setting. Configure
the deployment to preserve streaming, and verify that events arrive promptly
through the actual hosting path.
