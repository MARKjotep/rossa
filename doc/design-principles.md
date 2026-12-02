# Design principles

## Names and explicit application behavior

Use PascalCase for controller classes, lower-case HTTP method names (`get`,
`post`, `put`, `patch`, `delete`, `options`, `head`, and `event`), and
lower-camel case for public values and functions. Declare one class-level
`@route(path)` or `@wss(path)` per controller. Add guards at the application,
controller, or method boundary where they apply; avoid repeating the same
policy at multiple levels unless the narrower scope changes behavior.

Keep application composition visible in code. Register controllers, MCP
controllers, guards, plugins, and shared-state adapters explicitly. Rossa reads
route metadata at registration time, while plugin services are scoped to one
application instance. File discovery and process-global service resolution are
not implicit behavior.

The same principle applies to services: plugin service tokens are explicit and
app-scoped. Applications own request-specific and transient object lifetimes.
Rossa does not currently provide a general dependency-injection container or a
background job queue; the roadmap records the reviewed rationale.
