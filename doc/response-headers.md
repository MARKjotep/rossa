# Response headers

A response helper takes a snapshot of the response builder's status, headers,
and cookies when it creates a `Response`. Later builder calls affect only a
response built afterward; they do not edit an already-created response.
Repeated builder cookies remain separate `Set-Cookie` fields.

```ts
const first = res.header({ "X-Mode": "first" }).text("first");
res.header({ "X-Mode": "later" });
const second = res.text("second");
// first keeps X-Mode: first; second has X-Mode: later.
```

An around-handler guard can edit the returned response's mutable
`response.headers` after `await next()` and before it returns that response to
Rossa:

```ts
const addHeader = createGuard(async (_ctx, next) => {
  const response = await next();
  response.headers.set("X-Guard", "present");
  return response;
})();
```

This example edits the `Response` directly. Calling `ctx.res.header(...)` edits
the builder for later responses and does not change the `Response` returned by
`next()`. A `Response`'s status is read-only; a guard that needs a different
status must construct a replacement response and preserve its body and headers.

For a live stream, headers become final when the response starts on the wire.
Builder changes after the first frame is delivered cannot change the headers
the client received, though the stream can continue delivering frames. Make
headers, status, and cookies on the builder before creating the streaming
response. If a wrapper edits `response.headers`, do so before returning it to
Rossa and before the response is committed.

These guarantees concern Rossa's builder snapshots and the mutable Fetch
`Response.headers` object before wire commitment. They do not promise that
headers can be changed after a server has sent them.
