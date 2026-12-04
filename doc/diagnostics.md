# Application diagnostics

`Rossa.getDiagnostics()` returns a read-only, app-local snapshot for a CLI or
other trusted local tooling. It does not start a listener or expose an HTTP
endpoint. Each call creates an isolated JSON-safe snapshot with schema version
`1`.

The snapshot includes registered HTTP and WebSocket route templates, transport, methods,
explicitly named guards, and registered plugin IDs, dependencies, and lifecycle
states. Global guards are listed in request execution order. Route entries keep
registration order because that order can affect dispatch. Guard identifiers
are included only when they are explicit, bounded identifiers using letters,
digits, `.`, `_`, `:`, or `-`.

```ts
const diagnostics = app.getDiagnostics();
const json = JSON.stringify(diagnostics, null, 2);
```

The stable shape is:

```json
{
  "schemaVersion": 1,
  "routes": [
    {
      "transport": "http",
      "path": "/users/:id",
      "methods": ["GET", "HEAD", "OPTIONS"],
      "guards": { "GET": ["auth"] }
    }
  ],
  "guards": { "global": ["request-id"] },
  "plugins": [
    { "id": "database", "dependencies": [], "state": "ready" }
  ]
}
```

Plugin states are `registered`, `starting`, `ready`, `failed`, and `disposed`.
The snapshot excludes handler and initializer functions, plugin options,
services, guard configuration, tokens, exception messages, and request data.
Treat route templates and explicitly assigned identifiers as application
metadata when choosing who may access the snapshot.
