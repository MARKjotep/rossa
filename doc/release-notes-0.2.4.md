# Rossa 0.2.4 patch notes

Rossa 0.2.4 adds a Cloudflare Workers module host and portable HTTP package
surface while preserving the existing Bun package entry point.

## Cloudflare Workers

- Import portable route controllers, decorators, guards, and plugins from
  `rossa/core` and Worker integration from `rossa/cloudflare`.
- `createWorker()` builds a module Worker handler. Its `WorkerContext` exposes
  each invocation's bindings and execution context; use Wrangler-generated
  `Env` types for editor support on D1, R2, KV, and other native bindings.
- Added Worker Static Assets integration, Fetch-native SSE response support,
  and Durable Object WebSocket rooms through `WorkerRoom` and
  `registerWebSocket()`.
- The Bun entry point remains the default. Worker applications should import
  from the portable and Cloudflare entry points so Bun-specific server APIs do
  not enter the Worker bundle.

## Compatibility evidence

The candidate passed the full Bun suite, strict source typecheck, contract
checks, OpenAPI lint, package build, and installed packed-consumer smoke. The
packed Worker fixture passed generated Wrangler type checks, strict Worker
typecheck, a Wrangler dry-run, and four local workerd tests covering routes,
guards, plugins, fallback, method handling, cookies, SSE, assets, WebSocket
admission, broadcast, and hibernation. A separate portfolio deployment also
passed hosted page and two-client chat smoke checks.

These results cover the recorded toolchain and fixtures, not every Cloudflare
binding or deployment setup. The local Workers Static Assets binding returned
a full 200 response for the tested Range request; deployed Range behavior is
not qualified. Listener-side SSE cancellation and general hosted edge
behavior remain unqualified. D1 and R2 are exposed as native platform bindings;
their service operations were not tested by this release.

See the [Cloudflare Workers guide](cloudflare-workers.md) and
[production-support matrix](production-support.md) for setup and platform
responsibilities.
