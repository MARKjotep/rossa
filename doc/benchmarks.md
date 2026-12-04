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

The T476 reduced smoke is not a scored run. T482/T483 package-bound behavior
smokes verified parity, request accounting and event delivery; the subsequent
full practical and telemetry timings are scored below under the predeclared
T016 rules. Next.js results remain descriptive because that server/runtime path
differs. Persistently noisy peer/workload rows stay unscored. Do not combine
the clean 0.1.7 source archive, dirty T016 WSS records, and T464 package SHA
into one baseline.

## Current package-bound qualification

The final HTTP qualification ran on 2026-12-04 against source revision
`8c2dab19e7fc62261ecd2178584c225883afc47f`, archive SHA-256
`f0a53ef7c44c7025f32290214841b5e2744a97299ba2e2cc2ddb2a487236d7f5`, and
runtime JavaScript SHA-256
`9ab64c4be4cdccf6374147a1c88fcc49edde4ecb108a7f87c707765bf170f768`.
It used Bun 1.4.5 and Node 24.22.3 on an Apple M1 Pro with 8 logical CPUs.
The full per-trial summary records both 100,000-request fixed-JSON sessions,
all 90 shared-client rows, lock hashes, and host identity in
[`benchmarks-v0.2.0-qualification.json`](benchmarks-v0.2.0-qualification.json).

All 50 fixed-JSON trials passed response, body, keep-alive, timing-window and
request-accounting checks with zero errors. Rossa measured 39,004 RPS in
session 1 and 39,174 RPS in session 2, with p95 latency of 0.288 and 0.289 ms.
The raw Bun controls were 39,731–39,988 RPS in session 1 and 39,839–39,960 RPS
in session 2. Elysia was 39,867–40,084 RPS and Hono was 39,693–40,024 RPS.
Rossa's fixed-JSON throughput was about 1.9% below the paired raw Bun controls.
Rossa's own per-session RPS, p95 and p99 CVs stayed below 1.5%; all fixed rows
remain below the 15% latency and 10% throughput qualification limits.

The shared-client matrix completed five rounds per framework and workload,
with zero request errors. Its median throughput and latency were:

| Server | Plain text RPS | Fixed JSON RPS | Dynamic JSON RPS | Fixed JSON p95 ms |
| --- | ---: | ---: | ---: | ---: |
| Raw Bun fetch | 37,254 | 36,903 | 36,804 | 0.295 |
| Raw Bun native routes | 37,046 | 37,149 | 36,728 | 0.295 |
| **Rossa 0.2.0** | **36,310** | **36,389** | **36,271** | **0.288** |
| Elysia | 36,911 | — | 36,927 | — |
| Hono | 36,999 | 37,035 | 36,779 | 0.290 |
| Next.js App Router on Node | 4,166 | 4,616 | 4,289 | 2.274 |

These are local measurements of the stated stacks, not production capacity
promises. The Elysia fixed-JSON row remains unscored because its p99 CV was
53.09%, above the 15% qualification limit; its other two workload rows and
fixed-JSON session results qualify. All other shared rows meet the predeclared
RPS, p95, and p99 variability limits. Next.js uses a different server/runtime
path, so its row is descriptive rather than a like-for-like framework
comparison.

The matched guarded JSON and SQLite notes fixture completed three serial
50,000-request samples per implementation with zero failures and verified
keep-alive reuse. The runner alternated which implementation started first.
Median RPS was 20,138 for Rossa and 32,746 for Hono; median p95 was 0.842 ms
and 0.334 ms respectively. Both rows' RPS, p95, and p99 CV values stayed below
the T016 thresholds and are scored. This workload shows a material Rossa
performance gap for the matched SQLite application; it remains visible in the
release evidence and is not a production capacity claim.

The final-candidate SQLite repository run used WAL, `synchronous=NORMAL`, a
250 ms busy timeout, foreign keys, and four operations per cycle. Six samples
per peer completed with zero errors. The repository median was 8,004.92
cycles/s; parameterized raw SQL was 8,031.24 cycles/s. After the required extra
three samples, repository RPS CV was 5.56%, p95 CV 17.31%, and p99 CV 32.38%;
raw SQL RPS CV was 19.66%, p95 CV 18.04%, and p99 CV 49.60%. Both rows remain
unscored under T016. The full rows and exact candidate/runner/config/lock
hashes are in `sqlite.latestCandidateRun`. The earlier `6d09317a…` SQLite
archive remains in the JSON as prior data; its raw medians are 8,417.29 and
8,739.93 cycles/s, correcting the stale T497 narrative.

The final-candidate realtime run delivered every expected SSE and WSS event
with zero errors across six samples per peer. SSE rows meet the variability
limits, with delivery medians of 4.97 events/s for Rossa and 4.98 for raw Bun.
WSS delivery-rate medians were 46.60/s (Rossa) and 46.915/s (raw Bun) for echo,
and 882.625/s (Rossa) and 882.605/s (raw Bun) for sender-excluding broadcast.
The full WSS echo rows for both peers and raw-Bun broadcast remain unscored:
their p95/p99 CVs still exceed 15% after the additional samples. Rossa WSS
broadcast meets the variability limits. These controlled local workloads are
not connection-capacity claims. Exact archive, runtime, runner, config and lock
hashes plus all 36 rows are in `realtime.latestCandidateRun`.

The independently recalculated six-sample population CVs make the WSS
disposition explicit:

| WSS workload | Peer | Delivery-rate CV | p95 CV | p99 CV | Score |
| --- | --- | ---: | ---: | ---: | --- |
| Echo | Raw Bun | 0.423% | 18.996% | 39.755% | Unscored |
| Echo | Rossa | 0.625% | 29.279% | 30.827% | Unscored |
| Sender-excluding broadcast | Raw Bun | 0.936% | 24.522% | 27.713% | Unscored |
| Sender-excluding broadcast | Rossa | 0.442% | 10.142% | 11.205% | Scored |

The results agree with the retained `realtime.latestCandidateRun` scoring
groups and an independent recalculation of its retained rows.

The final-candidate MCP workload completed six samples per peer with zero
warm-up or measured errors. Median throughput was 1,391 req/s for Rossa and
1,359 req/s for raw Bun. Both peers remain unscored because p99 CV was still
above 15% after the one additional sample set (Rossa 29.20%, raw Bun 16.79%).
This compares raw Bun routing with a Rossa route/context wrapper and a
handcrafted client; it is not an independent MCP-client or production result.
Rows and exact input hashes are in `mcp.latestCandidateRun`.

The practical guarded JSON and SQLite notes comparison was repeated on the
final archive with three 50,000-request samples per peer in alternating order.
All six runs passed with zero failures/drops/unfinished work and verified
keep-alive reuse. Rossa measured 20,316.55 RPS (p95 0.816 ms); Hono measured
32,775.16 RPS (p95 0.333 ms). Both rows meet the T016 variability limits. The
Rossa/Hono difference is a material workload-specific gap and remains visible;
it is not a production capacity claim. Runner, fixture, configuration, archive
and dependency hashes are retained in `latestPracticalRun`.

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
