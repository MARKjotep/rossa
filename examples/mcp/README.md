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

The endpoint is served at `http://localhost:3000/mcp` (or the configured
`PORT`). Notes are stored in `examples/mcp/data/notes.sqlite`, which is created
on first run.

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

## MCP Inspector

```sh
npx @modelcontextprotocol/inspector
```

Choose the Streamable HTTP transport and connect to `http://localhost:3000/mcp`.

## One-shot `tools/list` with curl

```sh
curl -s http://localhost:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'MCP-Method: tools/list' \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list",
    "params": {
      "_meta": {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientCapabilities": {}
      }
    }
  }'
```

The response is a JSON-RPC result listing `add-note`, `list-notes`, and
`search-notes`.
