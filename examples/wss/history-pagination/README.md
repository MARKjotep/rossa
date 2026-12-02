# Persistent paged conversation history

This standalone Bun reference server exposes an application-owned `GET /history`
endpoint backed by SQLite. Start it from the repository root:

```sh
HISTORY_CURSOR_SECRET='replace-with-a-random-secret-of-32-or-more-characters' bun run examples/wss/history-pagination/server.ts
```

The local demo accepts `x-demo-user: demo-user` and authorizes only
`demo-conversation`. This header and hard-coded membership are for local
demonstration only. Production applications must replace the `HistoryAccess`
implementation in `server.ts` with real session or token authentication and a
membership lookup that derives tenant and topic from trusted application data.
The handler authenticates first, authorizes the requested conversation next,
and only then reads the page store. Neither tenant nor topic is accepted from
the request, and a cursor never grants access.

On first startup, the demo seeds three sample messages for this conversation
if the partition is empty. Later starts preserve the existing history.

Example first request:

```sh
curl -H 'x-demo-user: demo-user' \
  'http://127.0.0.1:3002/history?conversationId=demo-conversation&limit=2'
```

Response:

```json
{
  "items": [{ "type": "message", "id": "m2" }, { "type": "message", "id": "m3" }],
  "nextCursor": "opaque.signed-value"
}
```

Use the returned cursor to ask for records strictly older than the prior page:

```text
GET /history?conversationId=demo-conversation&limit=2&cursor=opaque.signed-value
```

Pages are returned oldest to newest. The default page size is 50; the hard
maximum is 100. Limits outside 1–100 receive `400 {"error":"invalid_limit"}`.
Malformed, expired, tampered, and scope-mismatched cursors receive the stable
`400 {"error":"invalid_cursor"}` response. Cursors are HMAC-SHA256 signed,
bound to the authorized tenant and topic, and expire after one hour by default.
Set `HISTORY_CURSOR_SECRET` to a stable random secret and keep it private; a
secret rotation invalidates outstanding cursors.

`SqliteHistoryPages.append(scope, frame)` is an application-facing persistence
adapter method; the demo has no message writer, so seed or append records from
your application's message persistence path. SQLite uses an immutable
`INTEGER PRIMARY KEY AUTOINCREMENT` position. Each tenant/topic partition keeps
at most 10,000 newest rows, and each serialized frame is limited to 64 KiB.
Retention pruning may remove a cursor's anchor row: its signed position remains
a valid strict boundary. Retention does not provide a snapshot, so rows pruned
between requests may disappear from later pages; new appends do not enter an
older page.

This HTTP page store is separate from WebSocket join replay. Rossa's existing
`TopicHistoryStore.save(topic, frame)` / `recent(topic, limit)` path remains a
bounded replay for a newly joined live socket; it is unchanged and is not this
paginated HTTP API.
