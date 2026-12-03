# Rossa v0.2.0 HTTP benchmarks

The v0.2.0 benchmark exercises the JavaScript exported by a package built from the release candidate. Rossa registers three public, unguarded controllers and serves them through `Rossa.serve()` with identity encoding. The workloads are a two-byte plain text response, serialization of a fixed JSON object on each request, and JSON serialization with a captured route parameter. The server and load generator run on the same Mac over loopback with HTTP keep-alive and concurrency 8.

The fixed JSON comparison uses separate server and generator processes, two quiet-host sessions, five trials per variant per session, and 100,000 measured requests per trial. Each trial warms up for at least 3,000 requests and one second. It uses two equivalent raw `Bun.serve()` fetch controls to show normal run variation. The client verifies status, body, media type, and sampled connection reuse. Reported CPU is measured server CPU per completed request. Peak RSS is the highest server RSS observed inside each measurement window and includes the shared fixture code loaded by the server. The tables report medians across trials.

The broader matrix uses one Bun load client across raw Bun, Rossa, Elysia, Hono, and a production Next.js App Router fixture on Node. It checks the status and body for three routes in five rotated rounds with 3,000 warm-up and 12,000 measured requests per route per round. Those shorter runs describe the local stacks and have their own latency variance. All latency values are observed at fixed concurrency, where offered request rate can vary by framework.

## Fixed JSON on Bun

Both sessions ran on an Apple M1 Pro Mac with eight logical CPUs and Bun 1.4.5. Elysia was 1.4.32 and Hono was 4.13.23. All 50 measured trials passed response checks and verified connection reuse. They completed 5,000,000 requests with zero errors, drops, or unfinished requests. Each trial lasted at least 2.49 seconds.

| Server | Session 1 RPS | Session 2 RPS | Median RPS across 10 trials | p50 ms | p95 ms | p99 ms | Server CPU µs/request | Peak server RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Raw Bun.serve fetch A | 35,060 | 39,277 | 36,745 | 0.197 | 0.321 | 0.369 | 22.23 | 34.95 |
| Raw Bun.serve fetch B | 34,903 | 39,365 | 37,048 | 0.195 | 0.316 | 0.366 | 22.19 | 34.56 |
| **Rossa 0.2.0** | **35,059** | **38,395** | **36,391** | **0.214** | **0.305** | **0.364** | **25.62** | **44.91** |
| Elysia | 35,308 | 39,320 | 37,153 | 0.195 | 0.314 | 0.360 | 22.47 | 41.96 |
| Hono | 35,272 | 39,641 | 37,314 | 0.199 | 0.311 | 0.356 | 23.38 | 39.56 |

Rossa was within 3.2% of the fastest median in each session and used more server CPU per request than the controls and Bun peers. Every stack ran faster in the second session. Within each session, RPS varied by at most 1.8% and p99 by at most 6.8% as measured by coefficient of variation. The between-session shift and close peer results make the session ranges more useful than a single speed ranking.

## Three workloads with a shared client

The table includes Next.js 16.5.0 running on Node.js 24.22.3. All 90 trials finished with zero warm-up or measured request errors across 270,000 warm-up and 1,080,000 measured requests.

| Server | Plain text RPS | Fixed JSON RPS | Dynamic JSON RPS | Fixed JSON p95 ms | Fixed JSON p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Raw Bun.serve fetch | 35,952 | 36,705 | 36,775 | 0.297 | 0.337 |
| Raw Bun.serve native routes | 36,585 | 36,054 | 35,456 | 0.303 | 0.364 |
| **Rossa 0.2.0** | **35,854** | **35,266** | **35,212** | **0.295** | **0.369** |
| Elysia | 36,424 | 36,448 | 36,204 | 0.299 | 0.352 |
| Hono | 36,558 | 36,315 | 36,322 | 0.299 | 0.350 |
| Next.js App Router on Node | 4,029 | 4,507 | 4,155 | 2.421 | 4.665 |

This matrix took about 0.32–3.03 seconds per measured trial. Hono’s p99 varied beyond the 15% threshold on plain text and fixed JSON. Use these results as descriptive measurements of the given local stacks. Next.js includes its App Router and Node runtime in the measured path. Production capacity depends on the application, traffic, and deployment.

The [per-trial measurements](benchmarks-v0.2.0.json) include the runtime hash, host samples, and variability for each group. The runtime hash identifies the JavaScript measured here. The tarball hash identifies the archive used during the run, which was built before the results were added to the documentation.

## Reproduce

From the repository checkout, use the versions pinned in the benchmark lockfiles and build the Next.js fixture before collecting results. The benchmark creates a fresh isolated package. Before each session it takes three samples, 30 seconds apart, with one-minute load at most half the logical CPU count, CPU idle at least 70%, and Time Machine inactive.

```sh
bun install --frozen-lockfile
bun install --cwd=test/load/bench-deps/bun --frozen-lockfile --ignore-scripts
bun install --cwd=test/load/bench-deps/next --frozen-lockfile --ignore-scripts
(cd test/load/bench-deps/next && NEXT_TELEMETRY_DISABLED=1 bun run build)
bash scripts/bench/run-v020-http.sh test/load/results/v0.2.0-final/rerun
bun scripts/bench/summarize-v020-http.ts test/load/results/v0.2.0-final/rerun /tmp/rossa-v020-http.json
```
