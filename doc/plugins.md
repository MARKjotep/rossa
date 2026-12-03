# Plugins

Plugins add application setup, such as registering routes and guards or opening app-scoped services. Register them on one `Rossa` instance with `app.usePlugin(...plugins)`. It checks the whole batch for invalid definitions or duplicate IDs before adding it, then returns the app. `await app.start(...)` initializes registered plugins and then binds the listener. Applications without plugins can keep using synchronous `app.serve(...)`; calling `serve()` after registering a plugin throws before a listener is bound.

```ts
import {
  createPlugin,
  healthPlugin,
  requestLoggingPlugin,
  Rossa,
} from "rossa";

const startupMessage = createPlugin<{ appName: string }>(
  (_context, { appName }) => {
    console.info(`Starting ${appName}`);
    return () => console.info(`Stopped ${appName}`);
  },
  { id: "startup-message" },
);

const app = new Rossa().usePlugin(
  healthPlugin({ path: "/live" }),
  requestLoggingPlugin("example"),
  startupMessage({ appName: "Example API" }),
);
const server = await app.start({ hostname: "127.0.0.1", port: 3000 });
console.info(`Listening on ${server.url}`);
// On application shutdown, await app.lifecycle.shutdown().
```

Use `createPlugin(initializer, { id, dependencies? })` to make a reusable factory. Calling the factory captures its options and returns a plugin definition. Setup occurs during `start()`, when the initializer receives the app's plugin context and the supplied options. A plugin object with `id` and `initialize(context)` remains supported for one-off setup.

Rossa includes two opt-in plugins:

| Factory | What it adds |
| --- | --- |
| `healthPlugin({ path?: string })` | A plain text liveness endpoint returning `200 ok`. The default path is `/health`. App guards still apply, and the endpoint performs no dependency or readiness checks. |
| `requestLoggingPlugin(label?)` | Rossa's existing request logger as an app guard, with an optional label. |

Each app chooses its plugins explicitly. For a reusable setup, export a function that returns a list of plugin definitions and call `app.usePlugin(...yourPlugins())`. The source example at `examples/plugins/basic.ts` also shows a typed service and a dependency between two plugins.

Endpoint methods can use plugin services by capturing them in their controller.
Resolve a service with `context.require(token)` during initialization, define a
controller that uses that value in its methods, and register the controller.
See `examples/plugins/sqlite.ts` in the source checkout for GET and POST methods
that share an app-scoped SQLite connection.

The source examples also cover a guard and controller sharing counters in
`examples/plugins/metrics.ts`, and a dependent plugin consuming a Redis connection
to build a route-local guard in `examples/plugins/redis-rate-limit.ts`.

Plugin IDs are unique non-empty strings. The complete dependency graph is checked before any initializer runs. Initializers run sequentially in dependency order; registration order breaks ties between ready plugins. Service tokens are matched by identity and their registry belongs to the app, so reusing a plugin definition across two apps does not share services. Plugins should keep mutable state in services or closures created during initialization, not in shared module globals.

The context exposes only controller, guard, MCP controller and typed service contributions. It does not expose the `Rossa` instance or private router state. A plugin initializer that rejects before returning a disposer must undo any partial side effects itself. If a later initializer or server startup fails, completed plugins are disposed in reverse order and `start()` rejects with `PluginStartupError`; its `cause` is the startup error and `cleanupErrors` lists disposal failures.

After a successful start, `app.lifecycle.shutdown()` drains accepted requests and sockets, stops the listener, then invokes all disposers in reverse initialization order. Calls share one shutdown promise. If cleanup fails, shutdown still attempts every disposer and rejects with `PluginCleanupError`, whose `errors` array preserves each failure. A plugin-backed app can be started only once, including after a failed attempt or shutdown; create a new `Rossa` instance to retry.

The package exposes these APIs from the root entry point only. There are no plugin-specific package subpaths. Plugin service tokens are explicit and app-scoped; Rossa does not add a general dependency-injection container with transient/request scopes. Applications also own background scheduling and job durability; Rossa does not include a queue subsystem.
