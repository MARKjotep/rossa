# MCP notes example

A small Rossa MCP server backed by SQLite. It exposes three tools:

| Tool           | Input             | Behavior                                            |
| -------------- | ----------------- | --------------------------------------------------- |
| `add-note`     | `{ text: string }`| Persists a note and confirms the new id.            |
| `list-notes`   | none              | Returns up to 20 recent notes as `#id: text` lines. |
| `search-notes` | `{ query: string }` | Returns notes whose text contains the query.      |

## Run

```sh
bun run examples/mcp/server.ts
# or
PORT=4000 bun run examples/mcp/server.ts
```

The MCP endpoint is served at `http://localhost:3000/mcp` by default. If you
start it with a custom `PORT`, use that port in the Inspector and curl URLs
below. The same application exposes an ordinary `GET /health` endpoint that
returns `{"status":"ok"}`. Notes are stored in `examples/mcp/data/notes.sqlite`,
which is created on first run.

Set `MCP_TENANT_ALPHA_TOKEN` and/or `MCP_TENANT_BETA_TOKEN` to grant bearer
access; with neither set, all MCP requests are unauthorized. Alpha can add,
list and search notes; beta can list and search only.

The example uses a decorated `McpController` class registered with
`app.registerMCP(NotesMcpController)`. `registerMCP` can take multiple decorated
controller classes in one call. Configure an Origin allowlist on each
controller's `@mcp(path, { origin })` decorator, and use class-level `@use(...)`
guards when the endpoint requires authentication.

Each HTTP exchange creates a fresh controller and `McpServer`, then calls
`build(server, ctx)`. The request context includes values populated by global
and class-level guards, so tool callbacks can use the authenticated principal
or tenant while serving that exchange. Capture only request-specific values in
the callbacks; keep intentionally shared services such as database adapters at
module or application scope.

The example opts into the per-app observability sink and wraps each registered
tool callback with `observeMcpTool`. It prints only the six-field sanitized
outcome event, which the packed smoke checks alongside HTTP health and
independent-client tenant permissions.

## MCP Inspector

```sh
npx @modelcontextprotocol/inspector
```

Choose the Streamable HTTP transport and connect to
`http://localhost:<PORT>/mcp` (`3000` by default).

Run the packed-candidate smoke with `bun run scripts/release/smoke-mcp-example.ts`
to verify `/health`, authenticated MCP calls, observed outcome event shape,
and tenant permissions using an isolated package consumer and the pinned
official MCP client 2.4.0. The run covers initialize, tools/list, tools/call,
and tenant isolation; it does not exercise session resumption or GET SSE.

## One-shot `tools/list` with curl

```sh
PORT=${PORT:-3000}
curl -s "http://localhost:${PORT}/mcp" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-06-18' \
  -H "Authorization: Bearer $MCP_TENANT_ALPHA_TOKEN" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list",
    "params": {}
  }'
```

The response is an SSE-framed JSON-RPC result listing `add-note`, `list-notes`,
and `search-notes`. This example uses the SDK's stateless JSON-RPC request
path.
