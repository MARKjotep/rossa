# Request paths and routing policy

Rossa keeps the parsed request path, route identity, and filesystem lookup as
separate boundaries:

- `ctx.req.path` remains `ctx.req.url.pathname`. It is the parsed pathname with
  its original trailing slashes and no query string.
- `ctx.req.routePath` is a read-only identity captured when the request context
  is created, before global guards run. Use it when global policy needs to make
  a decision that must agree with route dispatch.
- Static mounts keep using their own path decoding, prefix checks, and file
  containment rules. Do not use `routePath` to resolve files.

`routePath` removes at most one trailing slash from a non-root path. The route
matcher retains its existing optional trailing slash, so a registered path
accepts its exact spelling plus one or two trailing slashes. The root accepts
`/`, `//`, and `///`; `////` stays outside the alias boundary. Matching remains
case-sensitive and does not decode percent escapes, fold Unicode, or collapse
internal slashes. Captured parameters remain raw URL path text. Query values
remain available through `ctx.req.query`.

The route grammar treats static text literally, including `*`. A `:name`
segment captures one or more non-slash characters; parameter names contain
letters, digits, and underscores. There is no wildcard or regular-expression
route syntax. HTTP and WSS registrations may use the same path because their
route namespaces are separate. Duplicate HTTP paths and duplicate WSS paths are
rejected. Registering an HTTP route where an MCP handler already owns the path
is rejected. Re-registering a programmatic MCP path replaces its previous
handler and guard policy. Existing registration order and HTTP method fallback
continue to select the first eligible HTTP match.

Route definitions are checked when controllers or programmatic handlers are
registered. The path must be a non-empty string without query or fragment
delimiters, whitespace, control characters, or backslashes. A parameter must
occupy an entire path segment (`:name`), and each parameter name may appear
only once in a route. Static percent-encoded text and literal `*` remain valid.
For compatibility, a missing leading slash is added, repeated slashes in the
definition are collapsed, and a trailing slash is removed. Registration errors
identify the route kind, controller, methods, and normalized path when
available; a failed batch registration does not reserve part of the batch.

## Registration and request work

`bun run test/load/route-indexing-benchmark.ts` compares successful static and
parameterized dispatch in Rossa against `Bun.serve({ routes })` at route-table
sizes 1, 10, 100, and 500. It exercises early, middle, late, and missing paths,
checks status, response body, and dynamic parameter values, alternates mode
order, and warms each path before each of at least three samples. The 1-route
case is necessarily one dynamic route; larger tables contain both route forms.
Configuration can be bounded further with `BENCH_ROUTE_SAMPLES`,
`BENCH_ROUTE_REQUESTS`, `BENCH_ROUTE_WARMUP`, and
`BENCH_ROUTE_CONCURRENCY`. Raw JSON is written to
`.ai/logs/T080/route-indexing.json` (or `BENCH_ROUTE_OUTPUT`). The installed
runtime and type documentation are Bun 1.4.5 (`@types/bun` 1.4.5).

Registration work in Rossa includes reading class route/guard metadata,
constructing each controller once, binding method handlers and merged guards,
normalizing and validating paths, compiling each route's `RegExp`, collecting
parameter names, and appending route configurations. These operations occur in
`RouterManager.register`; reflection and regex compilation are not performed
by the request matcher. Bun's route table is assembled before `Bun.serve`,
while Bun's native route registration cost is included in the `Bun.serve`
startup measurement because that API does not expose a separate registration
phase.

For each HTTP request, Rossa checks for a query delimiter, scans registered
HTTP routes in order, executes `.match()` against each candidate regex until a
route and method match, then builds the parameter object for the selected
route. It slices only when the direct matcher input includes `?`; normal
request dispatch passes `URL.pathname` without query text. A miss scans the
full route list. This preserves the existing registration-order and
method-fallback behavior. The native table uses Bun's static and `:param`
handlers; these generated paths do not overlap, so native
static/parameter/wildcard precedence does not affect this comparison.

The benchmark records throughput, p50/p95/p99 request latency, registration or
startup timing, and process CPU/RSS around measured request groups. The client
and server share one process, so CPU and RSS are process-wide and cannot be
attributed to the server alone. The request samples include loopback networking,
fetch, response reading, and handler work; they are comparative host/runtime
measurements, not an isolated router microbenchmark. Source inspection implies
per-request regex-match work, plus a params object and route result object on a
successful match. It does not establish byte-accurate allocation counts or
prove that every source-level temporary survives runtime optimization;
throughput alone is not used to claim allocations. T082 removed the avoidable
query-split array while preserving compatibility for direct matcher calls.

### Route-indexing measurements

The workspace-local raw record at `.ai/logs/T080/route-indexing.json` contains
the run's Bun version, host, settings, per-sample route-position results, and
errors. It is stored under the gitignored `.ai/` evidence tree, so it is not
included in normal source control. The results are scoped to that record and
should not be treated as server-only CPU/RSS or general framework rankings.

On the recorded Apple M1 Pro / Bun 1.4.5 run, each mode/count had three samples
of 100 measured requests per path at concurrency 4, after 15 warmups per path.
The table shows median requests/second across those three samples; at count 1,
early/middle/late refer to the same sole dynamic path.

| Routes | Mode | Early | Middle | Late | Missing |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | Bun native | 26,585 | — | — | 27,807 |
| 1 | Rossa | 18,979 | — | — | 22,022 |
| 10 | Bun native | 28,645 | 28,368 | 26,874 | 28,739 |
| 10 | Rossa | 20,803 | 13,844 | 19,917 | 25,612 |
| 100 | Bun native | 27,169 | 28,125 | 27,250 | 28,360 |
| 100 | Rossa | 23,897 | 21,947 | 22,405 | 23,534 |
| 500 | Bun native | 27,893 | 28,436 | 27,877 | 28,270 |
| 500 | Rossa | 24,284 | 20,550 | 18,611 | 20,959 |

All measured paths returned the expected status/body/parameter (or 404 for the
miss); the raw record has zero errors. Native routes had higher median throughput in these samples, but the 10-route
Rossa middle-path sample includes a high-latency outlier and the measurements do
not establish a stable percentage gap or a route-count scaling curve. The 100-request path samples are intentionally
bounded evidence, and loopback/client overhead contributes to every result.

## Global policy

Use `routePath` for route-based checks and enforce path-segment boundaries:

```ts
import { createGuard } from "rossa";

const requireAdminArea = createGuard(async (ctx, next) => {
  const path = ctx.req.routePath;
  const inAdminArea = path === "/admin" || path.startsWith("/admin/");

  if (inAdminArea && !ctx.data.isAdmin) {
    return ctx.res.error(403, "Forbidden");
  }
  return next();
})();

app.use(requireAdminArea);
```

`ctx.req.path` and `ctx.req.url` remain available for compatibility and request
inspection. A custom global guard that currently uses `req.path` as a route key
should migrate that comparison to `req.routePath`. Mutating `req.url.pathname`
after request construction does not rewrite dispatch: the stable identity was
already captured. Route rewriting should use explicit application routing
logic rather than changing the request URL object.

## Static guard ordering

Static file mounts retain their separate decoded filesystem boundary. A scoped
mount checks its prefix on a decoded path and the file server still applies its
traversal and realpath containment checks. Authentication must run before a
protected static mount in the global guard order. Since each later `app.use`
registration runs earlier, register the authentication guard after the mount it
protects:

```ts
app.use(staticFiles({ prefix: "/files", root: "./private-files" }));
app.use(authGuard); // runs first
```

A public mount can be registered after the authentication guard when it should
run first. A global `staticFiles()` mount without a prefix can answer before
route dispatch, so it should not be used where later route authorization must
protect the same file-like path.
