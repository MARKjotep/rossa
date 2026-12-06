# WebSocket client contract

This guide describes the server behavior a custom client framework needs to
support. Rossa provides WebSocket transport, route matching, guards, lifecycle
hooks, and an in-process topic manager. It does **not** define one universal
application message protocol: each `Websocket` controller chooses its own
commands and reply objects.

## Connection and route

Declare a controller with `@wss(path)` and register it with `app.registerWSS()`:

```ts
@wss("/chat")
class ChatSocket extends Websocket {
  override open() {
    this.send = JSON.stringify({ type: "ready" });
  }

  override message({ json }: wssMessage) {
    // Handle this application's command format.
  }
}

app.registerWSS(ChatSocket);
app.serve({ hostname: "0.0.0.0", port: 3000 });
```

The client connects to the server's WebSocket URL and the registered path, for
example `wss://api.example.com/chat`. A configured `basePath` is prepended to
the route. Named path segments such as `/users/:id` are supported. Use `wss:`
when the HTTP server uses TLS and `ws:` only for local or otherwise plain HTTP.
The client must perform the standard HTTP WebSocket upgrade; after a successful
upgrade, the controller's `open()` runs.

## Authentication

Global guards and controller/method guards run before the upgrade. A denied
handshake returns the guard's HTTP error response, so the client may receive a
handshake failure instead of a WebSocket `close` event. On success, values the
guards put in `ctx.data` are carried to `controller.contextData` before `open()`.
`capacityTopics(ctx)` can inspect the full Rossa context before the upgrade.
Later connection hooks do not retain the whole request/response context; copy
any required `ctx.session` or `ctx.jwtData` into `ctx.data` in a guard.

Browser WebSocket APIs do not allow arbitrary request headers. Browser clients
usually authenticate with an appropriate session cookie or obtain a short-lived
connection ticket from an HTTP endpoint. Native clients may send headers through
their WebSocket library. Do not put a long-lived secret in the URL query string.
The application must still authorize the user for each private room and
operation; a successful connection does not grant access to every topic.

## Lifecycle exposed to the client

The server controller has these hooks:

| Server hook | Meaning to the client |
| --- | --- |
| `open()` | The server accepted the connection. It may immediately send a welcome/ready message or subscribe to a room. |
| `message({ text, json, topic })` | The server received a client frame. The client should send text frames; JSON is the normal application format. |
| `drain()` | Bun drained buffered outbound data. This is server-side backpressure handling; it is not a client event. |
| `onClose(code, reason)` | The connection is closing or closed. Runs before `manager.cleanup()`. The client should surface the code/reason and reconnect only according to application policy. |
| `capacityTopics(ctx)` | Before the upgrade, the controller declares the topics it will join so Rossa can enforce `maxClients`. Not a client event. |

`onClose()` is a notification hook; it is not how the server closes a socket.
Server-side close is `this.terminate(code, reason)` (or `this.ws.close(...)`),
after which Bun reports the close and `onClose()` runs. The former
`close(code, reason)` hook is deprecated: it still runs when a subclass
overrides it (and `onClose()` is not overridden), but new code should implement
`onClose()`.

If the controller declares topics through `capacityTopics(ctx)` and one is
already full, the upgrade is answered with HTTP `503 Service Unavailable` before
the WebSocket handshake. The client sees a failed connection attempt, not a
socket that opens and cannot subscribe; it should treat `503` as "room full"
(for example, retry later or choose another room) rather than a protocol error.
Topics not declared there keep the later `subscribe()` throw and the
application's own close policy.

The client runtime receives the standard WebSocket events: open, message,
error, and close. Rossa does not send a mandatory welcome frame or
application-level heartbeat; Bun's separate protocol-level ping/pong keepalive
is described below. Reconnection, replay, offline delivery, and message
acknowledgements also belong to the application protocol.

## Idle connections and reconnects

The second argument to `app.serve(serverOptions, websocketOptions)` passes
Bun's WebSocket transport options through to `Bun.serve()`. Bun's
[WebSocket documentation](https://bun.com/docs/runtime/http/websockets) and
the pinned Bun 1.4.5 types specify that `idleTimeout` defaults to 120 seconds and
`sendPings` defaults to `true`. `idleTimeout` is measured in seconds; `0`
disables both the idle timeout and Bun's automatic pings, while values from 1
through 7 are rounded up to 8. Configure these options when starting the
server:

```ts
app.serve(
  { port: 3000 },
  {
    idleTimeout: 60,
    sendPings: true,
  },
);
```

With `sendPings` enabled, Bun sends WebSocket protocol ping control frames
shortly before the idle timeout. A responding client sends a protocol pong,
which keeps an otherwise idle connection open. Bun also replies to client
protocol pings with pongs. These control frames are transport keepalive; they
are not application messages and do not implement an application heartbeat.
If the application needs a heartbeat visible to controller logic, define
ordinary text or JSON heartbeat messages and handle them in its
`message()` protocol. Such messages are subject to the application's own
validation and message-rate policy.

When Bun closes a socket for idleness, or a connection otherwise closes,
Rossa invokes the controller's `onClose(code, reason)` hook. Rossa does not
reconnect clients. The client owns reconnect timing, authentication, and
restoring application state such as room subscriptions. A reconnect creates a
new connection; it does not replay missed frames. Neither the transport nor
Rossa promises exactly-once delivery, durable delivery, or acknowledgements.
Applications that need recovery should define message IDs, acknowledgements,
and a persistence/replay policy in their own protocol.

## Frame encoding

Send a UTF-8 text frame containing either JSON or plain text. Rossa attempts to
parse each incoming frame as JSON:

- For valid JSON, `json` contains the parsed object and `text` is an empty
  string.
- For non-JSON text, `text` contains the original frame and `json` is `{}`.
- If the top-level JSON object has a string `topic` property, Rossa exposes it
  separately as `topic` and removes that property from `json` before calling
  the controller. This does not automatically subscribe, route, or broadcast
  the message. Avoid using a top-level `topic` field for an application command
  unless the controller intentionally wants this behavior.

The server's `this.send = value` sends a string or byte buffer to the current
client. `this.manager.broadcast(topics, value)` JSON-stringifies non-string
values and publishes them to subscribers; by default the publishing socket is
excluded, as with Bun's `publish()`. Pass `{ includeSelf: true }` to deliver one
copy to the sender as well. There is no framework-level envelope, so the custom
client should treat message shape as endpoint-specific.

Example controller contract:

```json
{"type":"message","text":"Hello"}
```

The controller may reply with any JSON shape, for example:

```json
{"type":"reply","text":"Hi there"}
```

## Group chat example protocol

The included group chat controller at `examples/wss/group-chat.ts` uses
`/chat` and JSON commands. It is a sample protocol, not a built-in Rossa
standard.

Join a conversation:

```json
{"type":"join","conversationId":"conversation-123"}
```

On success, the sender receives:

```json
{"type":"joined","conversationId":"conversation-123"}
```

Send a message after joining:

```json
{"type":"send","conversationId":"conversation-123","body":"Hello"}
```

Other subscribed clients receive the persisted record in a broadcast:

```json
{"type":"message","message":{"id":"message-id","conversationId":"conversation-123","senderId":"user-id","body":"Hello","createdAt":"2026-01-01T00:00:00.000Z"}}
```

The sender receives an acknowledgement:

```json
{"type":"sent","messageId":"message-id"}
```

Known sample errors include `invalid_message`, `missing_room`, `forbidden`,
`room_full`, `join_required`, `message_too_long`, and `persistence_failed`.
Render these as application errors rather than transport failures. The sample
persists before broadcasting, checks membership before joining and sending,
and does not deliver to offline clients; load history through a separate HTTP
endpoint.

## Limits and room semantics

`subManager` supports subscribe/unsubscribe, membership queries, room capacity,
admin flags, broadcast, and cleanup. It is a server-side process-local manager;
clients do not send manager methods directly. The default maximum topic payload
is 65,536 bytes and the default client cap is unlimited. A controller can set
per-topic `maxPayloadSize` and `maxClients` before subscribing members.

The second `app.serve()` argument also accepts process-wide `maxTopics` and
`maxPendingHistorySaves` limits for Rossa's singleton topic manager. `maxTopics`
counts configured and active topic state; when a declared `capacityTopics()`
topic cannot fit, the handshake gets HTTP 503. A late subscription or topic
configuration fails with a capacity error. `maxPendingHistorySaves` limits
queued/running saves per topic. When full, live broadcasts continue and only
the history copy is skipped. Both settings are opt-in and validated as
positive safe integers. Each `serve()` call replaces the process-wide settings;
omitted values clear their respective caps. Configure both if the aggregate
pending history queue must have a finite bound.

A full topic is normally detected when `subscribe()` throws. To reject the
handshake instead, declare the topic in `capacityTopics(ctx)`: the upgrade then
answers `503` before any socket opens. The declaration runs after guards, so
`ctx.data` carries auth and room selection, but `this.ws` and `this.manager` do
not exist yet.

`broadcast()` and `broadcastToTopics()` return one result for each unique
topic, in the order each topic first appeared in the input. Duplicate topic
names are published once. Each result describes that topic's Bun `publish()`
call:

- `sent`: Bun returned a positive status. This reports transport-side
  acceptance by Bun; it does not confirm that a client received, read, or
  processed the frame.
- `dropped`: Bun returned `0`, which means the message was dropped for a
  subscriber or the topic had no subscribers. This is not an application
  acknowledgment; see [Bun's `ServerWebSocket.publish()` result](https://bun.com/reference/bun/ServerWebSocket/publish).
- `backpressured`: Bun returned `-1`. Bun reports backpressure for the publish;
  the frame may be buffered while the peer drains. This is a Bun transport
  status, not evidence that a client consumed the frame. Application code
  cannot reliably force this status with in-process peers.
- `oversize`: Rossa rejected the payload before calling `publish()` because
  its UTF-8 byte size exceeds that topic's configured `maxPayloadSize`.

With `{ includeSelf: true }`, Rossa attempts one direct `send()` to the
publisher before publishing to the topics, provided at least one unique topic
accepts the payload size and the socket is open (or has no exposed ready
state). The direct send's return value is ignored and is not represented in
the results. If every topic is oversize, the publisher receives no copy. The
publisher remains excluded from each Bun `publish()` call.

Within one call, Rossa processes unique topics synchronously in first-seen
order; with `includeSelf`, the direct sender attempt comes first. This defines
the manager's call and result order only. It does not promise ordering across
different topics, concurrent broadcasts, or delivery/consumption order at
clients under transport backpressure. There is no durable delivery or client
acknowledgment built into this API. Applications that need confirmation,
replay, or stronger ordering need an application-level protocol.

The second argument to `app.serve(serverOptions, websocketOptions)` accepts
Bun WebSocket settings, including incoming `maxPayloadLength` and outbound
`backpressureLimit` / `closeOnBackpressureLimit`. Rossa passes these transport
options to `Bun.serve()`; its own lifecycle handlers replace matching Bun
handlers, while the transport limits remain in effect. With the pinned Bun
1.4.5 types/runtime, `maxPayloadLength` defaults to 16 MiB and applies to each
received message after decompression. Larger input closes with code `1009`;
`0` permits only empty messages. This is separate from `maxPayloadSize`, which
Rossa checks on a broadcast per topic against the UTF-8 byte length before
calling `publish()`; its default is 65,536 bytes and it does not limit direct
`this.send()` calls.

For example, set an inbound listener cap independently of topic publishing:

```ts
app.serve({ port: 3000 }, { maxPayloadLength: 64 * 1024 });
// Separately, in a controller with a topic manager:
this.manager.setTopicConfig("chat", { maxPayloadSize: 8 * 1024 });
```

`maxPayloadLength` counts bytes for both text and binary messages, including
the UTF-8 encoding of text. A message at the limit is accepted; one above it
closes the connection with code `1009` before the controller receives it. The
close reason is runtime-defined. Omitting the option leaves Bun's listener
default in place. A topic publish returning `oversize` instead rejects that
publish and leaves the connection open.

For outbound data, Bun's `backpressureLimit` defaults to 16 MiB per connection.
It limits bytes buffered by Bun for that connection; it is not an aggregate
process memory limit, and it does not bound work an application has queued
before calling `send()` or `broadcast()`. Bun checks the limit before enqueueing,
so a message can take the buffer past the configured threshold. Once the
buffer is already over the threshold, a direct `send()` can return `0` and
drop that send. `closeOnBackpressureLimit` defaults to `false`; set it to
`true` if Bun should close a connection when its limit is reached. Setting
`backpressureLimit: 0` disables this buffer limit, so configure a positive
value for a finite per-connection bound.

When Bun reports backpressure and later drains a connection, Rossa forwards
Bun's `drain` callback to the controller's `drain()` hook. This callback is a
signal that buffered output has drained enough for Bun to accept more data; it
does not identify which send drained or acknowledge client receipt. Rossa does
not keep an outbound application queue, retry dropped sends, or make broadcasts
durable. If a controller queues work before sending, bound that queue itself
and choose an explicit overflow policy, such as dropping/coalescing stale
updates or closing an overloaded connection. A controller may use `drain()` to
resume bounded queued work while checking the send result, but must keep the
queue finite.

The contract test can verify that Rossa forwards `drain()`, but it cannot force
a real slow network peer or establish a real peer's queue growth, drain timing,
or fairness. Bun's documented limit and statuses define this behavior; they
are not a measured slow-consumer performance guarantee. Topic publish results
of `backpressured` likewise describe Bun's publish status, not delivery. Rossa's
optional `messageRateLimit: { max, windowMs }` separately closes a connection
that exceeds its fixed incoming-message window with close code `1008`. It is
disabled by default. The client should handle that close as a policy/rate-limit
outcome, not loop reconnecting immediately.

Topic membership, connection limits, and rate-limit counters are process-local.
They do not synchronize across workers or hosts. Multi-instance applications
need shared pub/sub and application-owned authorization and persistence.

Two opt-in topic features add server-originated frames. With `presence` enabled,
clients receive ordinary text frames shaped
`{ "type": "join" | "leave", "topic": "…", "member": { … }, "members": [ … ] }`
as members come and go. With `history` configured, a joining socket receives the
topic's stored frames, oldest → newest, before later live traffic; Rossa sends
each entry exactly as the application's store returned it and adds no `replay`
marker. Both are off by default, and presence/replayed frames are never
persisted. Clients should treat any unknown top-level `type` as
application-defined and ignore it safely.

History adapter failures are contained so a failed save does not reject a live
broadcast and a failed replay does not become an unhandled rejection. Rossa
logs a fixed warning marker without the adapter's exception text. A failed save
omits that history copy. If `recent()` fails, no stored frames are sent for that
join; an unserializable returned frame is skipped and later frames continue.

### History storage and isolation boundaries

`TopicHistoryStore` is an adapter boundary, not framework-managed storage. Its
`save(topic, frame)` method receives the topic string and the original frame
passed to `broadcast()` after that topic's payload-size check and optional
`persist(frame)` filter. Rossa calls `save()` in broadcast order for each
eligible topic. The adapter decides whether and where to persist the frame and
how long to retain it. Rossa does not expire, evict, or otherwise cap records
inside the adapter.

On a join with history replay enabled, Rossa calls
`recent(topic, limit)`. The default replay count is 50; `WssHistoryConfig.limit`
sets another positive safe-integer count (invalid values fall back to 50).
`recent()` should return at most that many frames in oldest-to-newest order;
Rossa sends the returned frames in that order and does not sort, trim, or add a
replay marker. This count limits one replay response, not the adapter's stored
history. `replay: false` skips reads while leaving saves enabled, and
`persist(frame)` can omit selected frames.

The adapter must map the supplied topic to the correct history partition. If
topics represent tenants or authorization scopes, the application must define
and authorize that mapping; Rossa does not derive tenant identity from topic
names or add an identity key to the store calls. A `recent()` implementation
that ignores its topic argument can return another topic's frames. The
framework's topic argument alone is not a tenant-isolation guarantee.

There is no cursor, offset, or page token in this interface: `recent()` accepts
only a topic and a count. Applications needing multi-page history must design
that contract in their adapter/application layer; no cursor pagination or
cross-request consistency is provided by Rossa. Separately,
`maxPendingHistorySaves` can cap queued or running save calls per topic when
configured through the second `app.serve()` argument. That queue cap is
disabled by default; at capacity, Rossa keeps the live broadcast and skips its
history copy. It bounds pending adapter work only, not retained records or
memory used inside an adapter.

## Minimal browser client shape

This small client wrapper demonstrates the transport surface a framework
adapter can expose. Feature-specific command helpers should be layered on top
of `sendJson` and the message subscription:

```ts
type SocketMessage = Record<string, unknown>;

export function connectSocket(url: string) {
  const socket = new WebSocket(url);
  const listeners = new Set<(message: SocketMessage | string) => void>();

  socket.addEventListener("message", (event) => {
    const raw = String(event.data);
    let message: SocketMessage | string;
    try {
      message = JSON.parse(raw) as SocketMessage;
    } catch {
      message = raw;
    }
    for (const listener of listeners) listener(message);
  });

  return {
    socket,
    sendJson(command: Record<string, unknown>) {
      if (socket.readyState !== WebSocket.OPEN) {
        throw new Error("WebSocket is not open");
      }
      socket.send(JSON.stringify(command));
    },
    onMessage(listener: (message: SocketMessage | string) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      socket.close();
    },
  };
}
```

Keep transport state (`connecting`, `open`, `closing`, `closed`) separate from
application state (joined conversations, pending commands, current user).
Handle malformed messages and server error envelopes without assuming that
every message is a reply to the last command.

## Explicit shared WSS state

Shared state is opt-in through `wss.sharedState` when the server starts. Supply
`PresenceStore` and `BroadcastTransport` adapters; for Redis, use separate
command, publisher and dedicated subscriber clients. The app owns and closes
those caller-provided clients after server shutdown. Tenant IDs come from
server-side authorization, never client frame data.

Inside a controller, use `manager.setSharedTopicConfig(tenantId, topic, config)`,
`await manager.subscribeShared(tenantId, topic)`,
`await manager.unsubscribeShared(tenantId, topic)`,
`await manager.membersShared(tenantId, topic)`, or
`await manager.broadcastShared(tenantId, topics, frame)`. Existing
`subscribe`/`unsubscribe`/`members`/`broadcast` continue to operate only within
the current process. Shared methods encode tenant and logical topic into a
separate internal Bun channel.

Shared broadcast returns Redis transport acceptance and local Bun publish
statuses. It does not claim client delivery. A Redis publish failure rejects
before local fan-out. Subscriptions share one transport listener per tenant in
a process. The default lease is 30 seconds with renewal every 10 seconds;
renewal must be shorter than the lease and the lease cannot exceed the store's
reaper tolerance. Setup and renewal errors fail closed. Presence listings are
authoritative and backend errors propagate. Rossa caps leases at 59 seconds
and renewal intervals at 30 seconds. Remote profile fields are not
stored. Redis Pub/Sub is best-effort, may lose messages on disconnect, and
provides no durability, total order or high availability guarantee.

For shared topics with `presence` enabled, join and clean leave frames keep the
`{ type, topic, member, members }` shape, publish through Redis, and include an
authoritative roster after the change. A process crash does not emit a leave;
its lease expires. Supply optional `sharedState.onError(error)` to receive a
sanitized `SharedWssBackendError` when a shared operation or renewal fails. The
awaited operation also rejects with that sanitized error; raw backend text,
URLs and credentials are omitted. The server lifecycle awaits shared removal
through `manager.cleanupShared()`. Existing synchronous `cleanup()` and
`unregister()` keep their local cleanup behavior.

### On-demand membership snapshots

Set `presence: { snapshot: true }` on a topic to allow subscribed clients to
send `{ "type": "rossa:members:request", "topic": "room" }`. The requester
alone receives `{ "type": "rossa:members:snapshot", "topic": "room", "members": [...] }`.
For a shared topic, include `tenantId` in the request; it is echoed in the
response. The requesting socket must currently belong to that tenant and topic.
Shared member identities use the same mapping as shared presence frames. No
snapshot is sent automatically on join. The switch defaults to false, including
when `presence` is `true`; disabled requests continue to the application handler.
Set `join: false` and `leave: false` if only snapshots are wanted. A snapshot
is a direct send, so the topic publish payload limit does not apply. Its size
grows with the roster and member identity data; applications should bound room
membership and identity sizes and account for WebSocket backpressure when
enabling snapshots. A send is an attempt, not a delivery acknowledgment.
