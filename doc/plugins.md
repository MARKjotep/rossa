# Plugins

Plugins are registered on one `Rossa` instance and initialized by `await app.start(...)`. Applications without plugins can keep using synchronous `app.serve(...)`; calling `serve()` after registering a plugin throws before a listener is bound.

```ts
import {
  createServiceToken,
  Methods,
  Rossa,
  createGuard,
  route,
} from "rossa";
import type { ctx } from "rossa";

interface Logger { info(message: string): void }
const logger = createServiceToken<Logger>("logger");

@route("/health")
class HealthController extends Methods {
  get({ res }: ctx): Response { return res.text("ok"); }
}

const auditGuard = createGuard(async (_ctx, next) => next())();
const app = new Rossa()
  .registerPlugin({
    id: "logging",
    initialize(context) {
      context.provide(logger, { info: (message) => console.info(message) });
      return () => console.info("logging plugin stopped");
    },
  })
  .registerPlugin({
    id: "health",
    dependencies: ["logging"],
    initialize(context) {
      context.require(logger).info("registering health endpoint");
      context.useGuard(auditGuard);
      context.registerController(HealthController);
    },
  });

const server = await app.start({ hostname: "127.0.0.1", port: 3000 });
console.info(`Listening on ${server.url}`);
// On application shutdown, await app.lifecycle.shutdown().
```

Plugin IDs are unique non-empty strings. The complete dependency graph is checked before any initializer runs. Initializers run sequentially in dependency order; registration order breaks ties between ready plugins. Service tokens are matched by identity and their registry belongs to the app, so reusing a plugin definition across two apps does not share services. Plugins should keep mutable state in services or closures created during initialization, not in shared module globals.

The context exposes only controller, guard, MCP controller and typed service contributions. It does not expose the `Rossa` instance or private router state. A plugin initializer that rejects before returning a disposer must undo any partial side effects itself. If a later initializer or server startup fails, completed plugins are disposed in reverse order and `start()` rejects with `PluginStartupError`; its `cause` is the startup error and `cleanupErrors` lists disposal failures.

After a successful start, `app.lifecycle.shutdown()` drains accepted requests and sockets, stops the listener, then invokes all disposers in reverse initialization order. Calls share one shutdown promise. If cleanup fails, shutdown still attempts every disposer and rejects with `PluginCleanupError`, whose `errors` array preserves each failure. A plugin-backed app can be started only once, including after a failed attempt or shutdown; create a new `Rossa` instance to retry.

The package exposes these APIs from the root entry point only. There are no plugin-specific package subpaths. Plugin service tokens are explicit and app-scoped; Rossa does not add a general dependency-injection container with transient/request scopes. Applications also own background scheduling and job durability; Rossa does not include a queue subsystem.
