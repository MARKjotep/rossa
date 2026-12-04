# Starter examples

Choose an example by the part of an application you want to explore. These are
learning examples and reference components; the index does not imply that each
category is a separately packaged application.

| Category | Start here | What it demonstrates |
| --- | --- | --- |
| REST | [Guards playground](guards/README.md) | A runnable HTTP server with routes, request validation, auth, rate limits, and other guards. Run with `bun run examples/guards/server.ts`. For layered request paths, see [Guard layers](guard-layers/README.md) (`bun run examples/guard-layers/server.ts`). |
| Authentication | [Login backend examples](login/README.md) | Runnable session or JWT login servers, with SQLite user records and password hashing. Set `AUTH_SECRET` as described there, then run `bun run examples/login/session-login.ts` or `bun run examples/login/jwt-login.ts`. See the [session authentication guide](../doc/session-auth.md). |
| SQLite | [Database guide](../doc/db.md) and [bounded read retry](sqlite-retry/read.ts) | Runnable application-owned SQLite read retry with a structured busy error, bounded attempts and time budget, cancellation, and explicit connection cleanup. Existing SQLite-backed examples include the [login backends](login/README.md), [direct messages](ws-direct-message/README.md), [group chat](ws-group-chat/README.md), and [MCP notes server](mcp/README.md). The login SQLite session store is a [reference adapter](login/sqlite-session-store.ts), not a standalone server. |
| Real-time | [WebSocket direct messages](ws-direct-message/README.md) and [group chat](ws-group-chat/README.md) | Runnable browser-and-server examples with SQLite message history. Start with `bun examples/ws-direct-message/server.ts` or `bun examples/ws-group-chat/server.ts`; each README documents its default port and optional `PORT`. The [WSS controllers](wss/README.md) are backend reference components that require an application-provided store for chat persistence. See the [WebSocket guide](../doc/websockets.md). |
| MCP | [MCP notes server](mcp/README.md) | A runnable SQLite-backed MCP server with bearer-protected note tools. Run with `bun run examples/mcp/server.ts`; see its README for token setup and MCP Inspector instructions. See [MCP feature documentation](../doc/features.md#mcp-model-context-protocol). |
| Plugins | [Plugin examples](plugins/README.md) | Built-in plugins, SQLite-backed endpoints, request metrics, and Redis-backed rate limits. |
| Stack comparison | [Equivalent notes applications](stack-comparison/README.md) | A matched SQLite-backed HTTP app using Rossa and a pinned Hono/Zod stack, with setup and operational counts. |

## Focused example checks

The repository has focused checks for the [guard-layers example](../test/Examples/guard-layers-smoke.test.ts), [login input validation](../test/Examples/login-input-validation.test.ts), and [MCP qualification](../test/MCP/mcp-qualification.test.ts). Database behavior is covered under [`test/DB`](../test/DB/), and realtime controller behavior under [`test/WSS Security`](../test/WSS%20Security/). These tests exercise the named code paths; they do not establish deployment qualification for an example application.

The package defines `bun test` as its test command. Run an individual test file with Bun, for example `bun test test/Examples/guard-layers-smoke.test.ts`.
