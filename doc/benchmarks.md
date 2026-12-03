# Rossa v0.2.0 HTTP benchmarks

## Candidate identity and release qualification

The first figures below are T464 historical measurements, bound to the
resolved JavaScript SHA recorded in [`benchmarks-v0.2.0.json`](benchmarks-v0.2.0.json).
They do not become measurements of a later candidate merely because the package
version is unchanged. T476 adds a package-bound runner and a pre-timing
`run-manifest.json` containing the archive digest, resolved JS and declarations,
lockfile hashes, Git base, and host/tool identity. The final draft-candidate run
and its per-trial summary are recorded in
[`benchmarks-v0.2.0-final.json`](benchmarks-v0.2.0-final.json). Run the reduced
packaged smoke with
`BENCH_SMOKE_ONLY=1 bash scripts/bench/run-v020-http.sh /private/tmp/<run>/smoke`
for the 512-request, five-peer wire/accounting and keep-alive check. Full
qualification commands are listed under [Reproduce](#reproduce). Score a
workload only with at least three baseline samples. If throughput CV exceeds
10%, or p95/p99 CV exceeds 15%, add three samples. Keep the workload unscored
if it remains noisy. For a qualified row, investigate regressions beyond
`max(10%, 2 × matching baseline CV)`.

The T476 smoke is not a scored run. T482 and T483 now pass package-bound
behavior smokes against QA archive v3 for guarded/validated HTTP, the matched
SQLite notes app, and telemetry disabled/enabled. These checks verify parity,
request accounting and event delivery only; no practical or telemetry timing
score is claimed. The Next.js plain-text row is descriptive; fixed and dynamic
JSON peer rows need more trials where the matching raw baseline exceeds the
predeclared variance limit. Do not combine the clean 0.1.7 source archive,
dirty T016 WSS records, and T464 package SHA into one baseline.

## Current package-bound qualification

The latest full qualification ran on 2026-12-03 against source revision
`f38f6a77d99169cb3b807cfb6eeea9ae1e252ff9`, archive SHA-256
`6d09317a9a9db51c8fc3e547f5d87f4474dae589af454e7f4f06689b3a0bc839`, and
runtime JavaScript SHA-256
`9ab64c4be4cdccf6374147a1c88fcc49edde4ecb108a7f87c707765bf170f768`.
It used Bun 1.4.5 on an Apple M1 Pro with 8 logical CPUs. Full per-trial
measurements, workload and lock hashes, host checks, and exact commands are in
[`benchmarks-v0.2.0-qualification.json`](benchmarks-v0.2.0-qualification.json).

The fixed-JSON run completed two sessions with five 100,000-request trials per
peer in each session. All trials passed response, body, and connection checks
with zero errors. Rossa measured 39,143 RPS in session 1 and 38,550 RPS in
session 2 (p95 0.288 and 0.296 ms). Raw Bun fetch measured 39,910–40,047 RPS;
Elysia measured 39,053–40,018 RPS; Hono measured 39,909–40,048 RPS. Rossa's
per-session RPS CV stayed below 1%. The separate five-round shared-client
matrix also had zero request errors and low Rossa variance:

| Server | Plain text RPS | Fixed JSON RPS | Dynamic JSON RPS | Fixed JSON p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Raw Bun fetch | 37,323 | 37,340 | 37,404 | 0.292 |
| Raw Bun native routes | 37,670 | 37,417 | 37,365 | 0.292 |
| **Rossa 0.2.0** | **36,582** | **36,409** | **36,595** | **0.285** |
| Elysia | 37,647 | 37,337 | 37,372 | 0.290 |
| Hono | 37,767 | 37,335 | 37,353 | 0.287 |
| Next.js App Router on Node | 4,169 | 4,644 | 4,322 | 2.273 |

These values are local measurements of the stated stacks, not production
capacity promises. Rossa's throughput is close to Bun, Elysia, and Hono for
these simple routes, while the fixed-JSON server CPU cost remains higher. One
Elysia fixed-JSON p99 row exceeded the 15% CV limit and needs more samples
before that peer tail value is scored.

The matched guarded JSON and SQLite notes fixture completed three serial
50,000-request samples per implementation with zero failures and verified
keep-alive reuse. The runner alternated which implementation started first.
Median RPS was 20,138 for Rossa and 32,746 for Hono; median p95 was 0.842 ms
and 0.334 ms respectively. Both rows' RPS, p95, and p99 CV values stayed below
the T016 thresholds. The harness retains `scored: false`, so these remain
local diagnostics until the release scoring review.

The SQLite repository benchmark used WAL, `synchronous=NORMAL`, a 250 ms busy
timeout, foreign keys, and four operations per cycle. Across three samples,
repository median throughput was 8,495 cycles/s (range 7,837–8,561) versus
8,523 cycles/s (8,497–8,615) for parameterized Bun SQL, with zero errors. The
repository first-sample cold-start variance is retained in the linked data.

The realtime run delivered every expected SSE and WSS event with zero errors
across three samples. With five SSE clients, observed delivery was 4.96–4.97
events/s for both peers. With 20 WSS clients at a 50-message/s target, echo
delivery medians were 44.92/s for Rossa and 44.96/s for raw Bun; sender-excluding
broadcast medians were 851.69/s and 852.18/s. These are controlled local
workloads, not connection-capacity claims. MCP's three 1,000-request samples
also had zero warm-up or measured errors: median throughput was 1,109 req/s
for Rossa and 1,080 req/s for raw Bun.

The telemetry pair completed three 100,000-request trials per mode at
concurrency 64, with matching response hashes, zero request errors, 64 reused
sockets, and no dropped events. Median throughput was 39,485 RPS with
telemetry disabled and 38,096 RPS enabled (3.5% lower); enabled mode accepted
all 105,000 events including warm-up. This delta is within the predeclared 10%
threshold. Process CPU/RSS combined server and generator in this harness, so
those values are not isolated server resource measurements.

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

## Final draft candidate on the same host

The earlier measured local archive has SHA-256
`400daa7f47f404ba5e2cffa88d1f513af9abf7fc6e8269d0bf8da78b550ab74f` and
resolved runtime SHA-256
`eb17f238bcd15ecb8e5fe1e0e2a894eb44af2a129e8e682f18fa49de2a0581ab`.
The source base was `ca1b3a19dc2c6d15f00028e87ba4875513c54918`; the worktree
had release-candidate edits. Bun 1.4.5, Node 24.22.3, Apple M1 Pro, macOS
27.3.0. The runner built the staged source, compared executable bundle bytes
after normalizing Bun's generated dependency-path comment, and matched the
declaration bytes to the archive. The package entrypoint resolved from the
extracted tarball.

Two fixed-JSON sessions each completed 25 trials, five per variant, at 100,000
requests and concurrency 8. Every trial verified response bytes and keep-alive
reuse, and completed without failures, drops, or unfinished requests. The
table gives the median across ten trials; each peer also had separate session
medians to expose host drift.

| Server | Session 1 RPS | Session 2 RPS | Median RPS | p50 ms | p95 ms | p99 ms | Server CPU µs/request | Peak RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Raw Bun fetch A | 40,140 | 39,489 | 39,829 | 0.184 | 0.298 | 0.344 | 20.39 | 35.02 |
| Raw Bun fetch B | 39,856 | 38,595 | 39,429 | 0.188 | 0.299 | 0.348 | 20.55 | 34.45 |
| **Rossa 0.2.0** | **38,699** | **37,354** | **38,450** | **0.204** | **0.293** | **0.346** | **23.72** | **45.32** |
| Elysia | 39,937 | 38,753 | 39,410 | 0.188 | 0.298 | 0.343 | 20.75 | 43.34 |
| Hono | 39,892 | 38,237 | 39,416 | 0.191 | 0.295 | 0.338 | 21.51 | 39.60 |

The session baselines moved down about 1–3% between sessions, while Rossa's
fixed-JSON median was 3.5% below the two raw Bun controls combined. The ten
trial RPS CV for Rossa was 1.95%; p95 CV was 3.18% and p99 CV 10.95%. Those
values meet the T476 variance rule. Rossa used about 16% more server CPU per
request than the raw Bun controls in this fixture. The result supports a
bounded local comparison, not a production capacity claim.

The shared-client matrix completed five rounds for six peers and three
workloads: 90 rows, 1,080,000 measured requests and 270,000 warm-up requests,
all without request errors. Each row used 12,000 requests at concurrency 8.
Values are median RPS; fixed-JSON p95/p99 are included as latency context.

| Server | Plain text RPS | Fixed JSON RPS | Dynamic JSON RPS | Fixed JSON p95 ms | Fixed JSON p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Raw Bun fetch | 36,275 | 36,446 | 34,253 | 0.298 | 0.354 |
| Raw Bun native routes | 36,490 | 36,632 | 36,770 | 0.299 | 0.345 |
| **Rossa 0.2.0** | **35,654** | **35,860** | **35,246** | **0.291** | **0.356** |
| Elysia | 36,325 | 36,172 | 34,772 | 0.303 | 0.355 |
| Hono | 36,385 | 36,076 | 35,954 | 0.300 | 0.359 |
| Next.js App Router on Node | 4,039 | 4,425 | 4,147 | 2.506 | 4.900 |

These short rows are not all scored. Fixed-JSON Rossa p99 CV is 27.1%, and the
raw-fetch control p99 CV is 23.8%, so the predeclared rule calls for three
additional samples; fixed-JSON peer and Next comparisons remain unscored until
that qualification is done. The raw-fetch dynamic-JSON p99 CV is 20.9%, so
that control row is also unscored. The plain-text Next.js row has five complete
samples and low variance, but reflects this local App Router/Node setup only.
The full per-trial data and CV values are in the linked JSON artifact.

The [per-trial measurements](benchmarks-v0.2.0.json) include the runtime hash, host samples, and variability for each group. The runtime hash identifies the JavaScript measured here. The tarball hash identifies the archive used during the run, which was built before the results were added to the documentation.

The later QA archive v3 has SHA-256
`5ddce0fa25df71123c29c94ebda840e20cb0371c488ae87b5bb9d208d742e6cd` and the
same runtime JavaScript SHA-256
`eb17f238bcd15ecb8e5fe1e0e2a894eb44af2a129e8e682f18fa49de2a0581ab`. Its
fixed-JSON timing continuation was stopped at the owner's request during
session 2; those partial rows are excluded. No v3 RPS, latency, CPU, or
telemetry-overhead result is scored. Repeat the required timing matrix only
after the other release gates are closed; the v3 archive is still a QA build,
not a frozen source candidate.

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
