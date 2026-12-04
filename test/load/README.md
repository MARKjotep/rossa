# Load and microbenchmark evidence

The [v0.2.0 HTTP benchmark report](../../doc/benchmarks.md) describes the packaged
candidate comparison, the recorded metrics and how to rerun it. The studies
below retain measurements collected during earlier development and qualification.

This directory contains the benchmark harnesses and the retained R06-01 measurements. Historical T016/T077/T080 source records remain under `.ai/logs/`. T127's clean-checkout outputs were captured in its temporary archive results directory and are summarized in [the T127 report](../../.ai/reports/T127.md); the staged JSON records preserve those outputs with the metadata additions described below.

## Release qualification matrix (T476)

The release scoring rules are fixed before any new candidate timing: use at least
three baseline samples; add three samples when baseline RPS CV exceeds 10% or
p95/p99 CV exceeds 15%; leave persistently noisy comparisons unscored. Flag a
qualified delta only when it exceeds `max(10%, 2 × matching baseline CV)` (T016
rule). Existing experiment-specific stricter gates remain in force. A candidate
comparison must pair the same workload, runtime group, payload, concurrency,
connection policy, guard/validation path, storage engine and durability mode.
Record errors, drops and unfinished work; any nonzero count prevents a clean
parity result. Record server and generator CPU/RSS separately where the harness
supports it. The policy source is
[ROSSA-V0.2-RELEASE-CLOSURE.md §17](../../.ai/archive/rossa-v0.2-roadmap/final-release/plans/ROSSA-V0.2-RELEASE-CLOSURE.md).

| Track | Paired workload and controls | Current evidence | Qualification status |
|---|---|---|---|
| Core HTTP | Bun raw fetch and Rossa, plain text and fixed JSON; keep-alive; matching request count/concurrency; sampled reuse | T464 package benchmark; rerunnable with `scripts/bench/run-v020-http.sh` | Historical JS hash retained; new candidate sessions pending |
| Core guard/validation | Bun peers together, exact route/body assertions, same guard count and payload | Existing R06 policy harnesses; no candidate package-bound matched run | Open |
| Practical HTTP | T474 file-backed SQLite notes app; same API, validation, SQLite file and persistence behavior | T474 working-tree smoke only | T477 must verify packed candidate before scoring |
| SQLite repository | Repository versus parameterized Bun SQL; WAL, `synchronous=NORMAL`, 250 ms busy timeout, foreign keys on; fresh isolated DB each sample | `sql-equivalence-benchmark.ts` | Rerunnable; not evidence for another durability setting |
| SQLite durability | Repository workload at fixed `NORMAL` versus `FULL` | `sqlite-durability-benchmark.ts` | Diagnostic only; compare within each setting, never pool the settings |
| SSE/WSS | Existing raw Bun/Rossa SSE, WSS echo and broadcast equivalence runner | Historical T127 clean-source evidence; T016 has dirty-source WSS data | Repeat relevant runner before candidate claim; protocol rows remain workload-specific |
| MCP | Raw Bun SDK versus Rossa MCP route, pinned protocol/tool payload | Historical T127 clean-source evidence | Repeat with pinned client/dependencies for candidate qualification |
| Telemetry | Disabled and enabled app metrics as distinct modes; same route, payload and peer controls | T472 supplies bounded metrics and opt-in contract; no quantitative packaged pair yet | Required row remains unscored/open |
| Next.js / Node | Separate Node 24 production App Router group; do not rank against Bun runtimes | T452 correctness smoke; host gate prevented scored run | Separate execution required |

### Reproducible command set

Use a serialized, quiet-host window for full measurements. The commands below
write generated data under `/private/tmp/rossa-v020-qualification`; retain that
directory with the run manifest and raw outputs. Do not edit source between
qualification sessions. First create the production Next.js fixture and run the
packaged reduced smoke; then run each measured group separately:

```sh
BENCH_SMOKE_ONLY=1 bash scripts/bench/run-v020-http.sh /private/tmp/rossa-v020-qualification/smoke
ROSSA_CANDIDATE_TARBALL=/private/tmp/rossa-v020-qualification/rossa-0.2.0.tgz bash scripts/bench/run-v020-http.sh /private/tmp/rossa-v020-qualification/http
BENCH_SQL_WARMUP_CYCLES=100 BENCH_SQL_CYCLES=1000 BENCH_SQL_SAMPLES=3 bun run test/load/sql-equivalence-benchmark.ts > /private/tmp/rossa-v020-qualification/sql.json
BENCH_REALTIME_SSE_CLIENTS=5 BENCH_REALTIME_SSE_INTERVAL_MS=1000 BENCH_REALTIME_SSE_EVENTS_PER_CLIENT=2 BENCH_REALTIME_SSE_WARMUP_EVENTS=1 BENCH_REALTIME_WSS_CLIENTS=20 BENCH_REALTIME_WSS_DURATION_SECONDS=2 BENCH_REALTIME_WSS_MESSAGES_PER_SECOND=50 BENCH_REALTIME_SAMPLES=3 bun run test/load/realtime-equivalence-benchmark.ts > /private/tmp/rossa-v020-qualification/realtime.json
BENCH_MCP_WARMUP_REQUESTS=100 BENCH_MCP_SAMPLE_REQUESTS=1000 BENCH_MCP_CONCURRENCY=8 BENCH_MCP_SAMPLES=3 bun run test/load/mcp-equivalence-benchmark.ts > /private/tmp/rossa-v020-qualification/mcp.json
BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 node test/load/next-framework-benchmark.mjs > /private/tmp/rossa-v020-qualification/next-node.json
```

The runner's two fixed JSON session configs use at least 3,000 warm-up requests
plus 1 second warm-up, 100,000 requests at concurrency 8, keep-alive, five
trials and reversed peer order. With `ROSSA_CANDIDATE_TARBALL` set, the runner
consumes that exact archive instead of rebuilding or repacking; the digest in
the run manifest identifies it. Do not use those configs for guard/validation
workloads; keep those in a separate named group with matching raw Bun and Rossa
settings. The script writes `run-manifest.json` before timing, binding the package, resolved
`dist/index.js`, declarations, root and fixture lockfiles, Git base and host/tool
identity. `BENCH_SMOKE_ONLY=1` exits after the reduced 128-request, one-trial,
five-peer wire/body/accounting smoke and writes results outside the checkout.

The R06 inventory remains grounded in its source state: clean 0.1.7 HTTP,
SQLite, SSE and MCP artifacts bind to the `3a1cbb0` archive; T127's WSS rows
share that source archive, while old T016 WSS rows have no commit identity.
T464's v0.2 package results bind to their recorded JavaScript SHA in
[`benchmarks-v0.2.0.json`](../../doc/benchmarks-v0.2.0.json). These are separate
historical baselines and must not be combined. Required candidate telemetry,
guarded HTTP, practical SQLite app, and Next.js/Node scored rows remain open
until their exact packaged commands complete with wire/data parity and clean
accounting.

## Recorded runtime and checkout context

The T016 host record reports Bun 1.4.5, Rossa package version 0.1.7, macOS 27.3.0 (`darwin-arm64`), Apple M1 Pro, and 8 logical CPUs. The repository has `bun.lock`; the package version is from `package.json`. These results are specific to that host/runtime and to the then-current benchmark source and dependency resolution.

The R06-01 runs span at least the revisions recorded in the raw evidence: the T016 HTTP, SQLite, SSE, and MCP records identify `44b2a3cf079ece1ec5607c5694a61c6138c1505c`, while T080 route-index data identifies `3a1cbb037d894096a19624f034a5bf38589ed285`. The T016 WSS logs contain no commit metadata, so their source revision is unknown. T016 records that its benchmark worktree was dirty; the source state of those runs cannot be recovered from a commit identifier alone.

## Clean-checkout reproduction

T127 reran the core HTTP, SQLite, SSE, MCP, and WSS workloads from a clean source archive of `3a1cbb037d894096a19624f034a5bf38589ed285`. The archive includes the committed benchmark harnesses and package version `0.1.7`; its `bun.lock` SHA-256 is `4361c95280d9a6feb2e40d50a705142bcbfdd8b6190cc514eabfbf9ecee1ffeb`. Bun was `1.4.5`; the lock resolves `@xyrah/u` to `0.0.2` and MCP server to `2.4.0`. The remaining relevant installed tool versions were TypeScript `5.9.3` and `@types/bun` `1.4.5`. The existing dependency tree was reused read-only; no packages were installed.

The clean result copies add the exact archive revision and lockfile hash because `git archive` intentionally omits `.git`. HTTP, SQLite, SSE, and MCP copies also add framework-version metadata; WSS copies add the captured host/runtime metadata object. Any hostname value is redacted. Numerical measurements and workload configuration fields otherwise match the captured benchmark output. All clean-checkout HTTP, SQLite, SSE, and MCP samples reported zero errors; all SSE events and WSS deliveries arrived. WSS has three separate two-second samples, without a within-process warmup phase.

| Workload | Reproduction command/configuration | Clean-checkout output |
| --- | --- | --- |
| HTTP | `BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 bun run test/load/http-benchmark.ts` | [HTTP](results/2026-12-01/clean-3a1c-http.json) |
| SQLite | `BENCH_SQL_WARMUP_CYCLES=100 BENCH_SQL_CYCLES=1000 BENCH_SQL_SAMPLES=3 bun run test/load/sql-benchmark.ts` | [SQLite](results/2026-12-01/clean-3a1c-sqlite.json) |
| SSE | `BENCH_SSE_CLIENTS=5 BENCH_SSE_INTERVAL_MS=1000 BENCH_SSE_EVENTS_PER_CLIENT=2 BENCH_SSE_WARMUP_EVENTS=1 BENCH_SSE_SAMPLES=3 bun run test/load/sse-benchmark.ts` | [SSE](results/2026-12-01/clean-3a1c-sse.json) |
| MCP | `BENCH_MCP_WARMUP_REQUESTS=100 BENCH_MCP_SAMPLE_REQUESTS=1000 BENCH_MCP_SAMPLES=3 BENCH_MCP_CONCURRENCY=8 bun run test/load/mcp-benchmark.ts` | [MCP](results/2026-12-01/clean-3a1c-mcp.json) |
| WSS | Three invocations of `BENCH_CLIENTS=5 BENCH_DURATION_SECONDS=2 BENCH_MESSAGES_PER_SECOND=20 BENCH_DELIVERY_TIMEOUT_MS=3000 bun run test/load/benchmark.ts` | [Sample 1](results/2026-12-01/clean-3a1c-wss-1.json), [sample 2](results/2026-12-01/clean-3a1c-wss-2.json), [sample 3](results/2026-12-01/clean-3a1c-wss-3.json) |

The historical T016 runs remain useful observations but are not clean-source measurements: their benchmark worktree was dirty, the original `44b2a3c` lockfile used a local `@xyrah/u` link whose target version was not captured, and the exact dirty source delta is unavailable. Do not combine those samples with the clean `3a1cbb0` series when computing a baseline. Within R06-01 no peer-framework comparison or candidate regression score was established; the R06-02 comparison follows below. T016's network measurements used same-process localhost clients and servers, so their CPU and RSS include both sides. Later harnesses have different process placement as documented with each result.

## R06-02 HTTP framework comparisons

The harnesses below use the same three paths and exact response bodies as the T016 raw Bun/Rossa HTTP workload: plain text, fixed JSON, and dynamic JSON. Each framework starts a fresh local server for each of three samples, warms with 1,000 requests, then records 5,000 requests at concurrency 8. Both require HTTP 200 and the exact expected body for every response. Throughput and p50/p95/p99 are shown as medians of the three measured samples; raw per-sample CPU/RSS, startup time, errors and configuration remain in the linked JSON. These short same-process localhost runs include the load generator in process CPU/RSS and do not establish general performance or regression thresholds.

Pinned versions are kept in separate benchmark-only manifests and lockfiles; the root package manifest and lockfile are unchanged. The Bun-runtime group uses Bun 1.4.5, [Elysia 1.4.32](https://github.com/elysiajs/elysia/releases/tag/1.4.32) and [Hono 4.13.23](https://github.com/honojs/hono/releases/tag/v4.13.23); benchmark lock SHA-256: `b36d2a94d197988638bb0c9252cc8865a8f873863d9b4161167141b51d17c77d`. Elysia and Hono handle requests through Bun's `Bun.serve` fetch handler; raw Bun uses direct routing, and Rossa uses `app.serve`. All ran on the host/runtime described above.

At execution, Git HEAD was `3a1cbb037d894096a19624f034a5bf38589ed285`, but `src/` contained uncommitted changes and both comparison harnesses were untracked. The result `commit` field is the Git base only; it does not identify the complete measured source. [The source manifest](results/2026-12-01/r06-02-source-manifest.json) fingerprints the 114 source, harness and dependency-context files; its SHA-256 is `d2ea2a9d75be6cf9b458bb0436bc5f6cd159d2453c699daecb1b91eba432b8a5` and canonical source-tree SHA-256 is `776d5c71d89f4f4976005cf221c2d1a320c2453d3c5f3daa9008ef0b4c11d5c4`. Both result records embed the manifest path and hash. This fingerprint was refreshed after the reruns from the unchanged measured source files; reproducing the measurements requires the matching dirty source and pinned dependencies. The commit alone is insufficient.

| Framework | Workload | Median req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| raw Bun | Plain text | 35,946 | 0.202 | 0.349 | 0.427 |
| Rossa | Plain text | 31,883 | 0.237 | 0.380 | 0.472 |
| Elysia | Plain text | 37,030 | 0.200 | 0.335 | 0.411 |
| Hono | Plain text | 36,363 | 0.203 | 0.345 | 0.408 |
| raw Bun | Fixed JSON | 34,651 | 0.212 | 0.368 | 0.458 |
| Rossa | Fixed JSON | 31,480 | 0.237 | 0.387 | 0.484 |
| Elysia | Fixed JSON | 36,592 | 0.201 | 0.342 | 0.408 |
| Hono | Fixed JSON | 35,841 | 0.207 | 0.349 | 0.412 |
| raw Bun | Dynamic JSON | 26,456 | 0.220 | 0.421 | 0.866 |
| Rossa | Dynamic JSON | 31,755 | 0.237 | 0.377 | 0.459 |
| Elysia | Dynamic JSON | 35,099 | 0.208 | 0.357 | 0.434 |
| Hono | Dynamic JSON | 34,853 | 0.213 | 0.358 | 0.436 |

[Raw Bun-runtime results](results/2026-12-01/r06-02-bun-frameworks.json) contain 12 framework/workload records, 3 samples (36 measured samples total) per record group, with 1,000 warm-ups and zero warm-up/measured errors. This retained run used Bun fetch's runtime-default connection behavior; reuse was not explicitly controlled. The current harness sets `Connection: close`; its sensitivity results appear under R06-06 below.

The Node-runtime group ran separately under Node `v24.22.3` on the same host. It compares [Fastify 5.12.8](https://github.com/fastify/fastify/releases/tag/v5.12.8) with NestJS 12.6.3 on its default Express 5.3.0 adapter. NestJS core/common/platform-express, Express, RxJS and reflect-metadata are pinned in `test/load/bench-deps/node/package.json`; the Node benchmark lock SHA-256 is `fb85609045f441f7c067cd323b715f7ac74ebab3137bc94e193e319532887370`. Node measurements are not compared numerically to the Bun table because the runtime and HTTP stacks differ.

| Framework | Workload | Median req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Fastify | Plain text | 10,479 | 0.682 | 1.152 | 1.753 |
| NestJS / Express | Plain text | 10,264 | 0.683 | 1.052 | 3.267 |
| Fastify | Fixed JSON | 12,002 | 0.596 | 0.935 | 1.587 |
| NestJS / Express | Fixed JSON | 10,355 | 0.692 | 1.003 | 2.672 |
| Fastify | Dynamic JSON | 10,980 | 0.606 | 0.961 | 3.165 |
| NestJS / Express | Dynamic JSON | 10,333 | 0.683 | 0.992 | 1.874 |

[Raw Node-runtime results](results/2026-12-01/r06-02-node-frameworks.json) contain 6 framework/workload records, 3 samples (18 measured samples total) per record group, with 1,000 warm-ups and zero warm-up/measured errors. This retained run used Node fetch's runtime-default connection behavior; reuse was not explicitly controlled. The current harness sets `Connection: close`; its sensitivity results appear under R06-06 below. These runs meet R06-02's explicitly separate runtime comparison criterion only. They do not claim that the Bun and Node groups are cross-runtime equivalent, nor close the later R06-03 through R06-08 workload, metrics, variability, profiling or threshold requirements.

Reproduce the pinned installs with `bun install --cwd=test/load/bench-deps/bun --ignore-scripts` and `bun install --cwd=test/load/bench-deps/node --ignore-scripts`. Run the Bun group with `BENCH_DEPS_DIR=test/load/bench-deps/bun BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 bun run test/load/bun-framework-benchmark.ts`; run the Node group separately with `BENCH_DEPS_DIR=test/load/bench-deps/node BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 node test/load/node-framework-benchmark.mjs`.

### Next.js Node group (T452)

The [T452 report](../../.ai/archive/rossa-v0.2-roadmap/final-release/reports/T452.md) added a third, separate group: a Next.js 16.5.0 App Router fixture with pinned React 19.3.1 and React DOM 19.3.1 in `test/load/bench-deps/next/` (its own lockfile, SHA-256 `1dcc05666d28c59cbc73902b60ed4ed9da18d4ddf4e9806e78777fce9d9d7f72`). It runs on Node.js with the same three routes, warm-up, sample and `Connection: close` settings as the Node group, starting a production `next start` server per sample. The fixture must be built first:

```sh
bun install --cwd=test/load/bench-deps/next --ignore-scripts
cd test/load/bench-deps/next && NEXT_TELEMETRY_DISABLED=1 ./node_modules/.bin/next build
```

Run it separately with `BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 node test/load/next-framework-benchmark.mjs`; it writes `test/load/results/2026-12-03/next-framework.json` and prints a summary. No scored Next.js artifact was produced for T452 because the host load gate failed (`mds_stores` and Time Machine `backupd` active, 1-minute load above 2.0); only the correctness smoke ran. Node-runtime Next.js numbers remain separate from the Bun-runtime table and are not a cross-runtime ranking.

## R06-03 expanded HTTP workload comparisons

These runs use the same pinned runtime groups and sampling settings as R06-02: 1,000 warmups, 5,000 requests × 3 samples, concurrency 8, with a fresh server per sample. Every request must return its exact expected status, body and content type. Workloads cover a five-step no-op guard chain, deterministic query and JSON payload validation, a thrown error handled by each framework's configured error boundary, and a cached in-memory 4 KiB asset. The five no-op middleware/hook steps are installed globally and therefore execute on every route in each harness. The asset run does not measure disk I/O or qualify framework static-file APIs.

Repeat the Bun group with `BENCH_DEPS_DIR=test/load/bench-deps/bun BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 bun run test/load/bun-http-policy-benchmark.ts`; run Node separately with `BENCH_DEPS_DIR=test/load/bench-deps/node BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 node test/load/node-http-policy-benchmark.mjs`.

At execution Git HEAD was `3a1cbb037d894096a19624f034a5bf38589ed285`; the source tree was dirty. [The source manifest](results/2026-12-01/r06-03-source-manifest.json) lists 117 source, harness and dependency-context files, records their SHA-256 values, and defines the canonical source-tree hash as SHA-256 of the sorted manifest file array JSON. Source-tree SHA-256: `757a0d1ff98dd02b30c8dcfe8615c4e1e1e5066259175f5fdf887dd2e8714368`; manifest SHA-256: `758bf9051f4cb17ba01fb29823b0c76a019492ba3bfa0aa8d4a2c9c51a268ee1`. The measured source remains locally available and is not represented by the Git base alone. Host names are redacted in retained results. The benchmark-only Bun lock SHA-256 is `b36d2a94d197988638bb0c9252cc8865a8f873863d9b4161167141b51d17c77d`; the Node lock SHA-256 is `fb85609045f441f7c067cd323b715f7ac74ebab3137bc94e193e319532887370`.

The Bun group uses Bun 1.4.5, Rossa 0.1.7, Elysia 1.4.32 and Hono 4.13.23. Values below are medians of the three measured samples; the linked raw file retains individual latency, CPU/RSS, startup, configuration and error records.

| Framework | Workload | Median req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Raw Bun.serve | Five no-op guards | 35,001.51 | 0.210 | 0.371 | 0.455 |
| Raw Bun.serve | Query/payload validation | 30,169.67 | 0.236 | 0.416 | 0.546 |
| Raw Bun.serve | Controlled error 500 | 33,829.77 | 0.215 | 0.369 | 0.452 |
| Raw Bun.serve | Cached 4 KiB asset | 32,867.61 | 0.220 | 0.373 | 0.536 |
| Rossa | Five no-op guards | 26,606.71 | 0.278 | 0.435 | 0.565 |
| Rossa | Query/payload validation | 25,337.09 | 0.296 | 0.454 | 0.568 |
| Rossa | Controlled error 500 | 25,081.20 | 0.298 | 0.459 | 0.636 |
| Rossa | Cached 4 KiB asset | 25,234.67 | 0.294 | 0.460 | 0.949 |
| Elysia | Five no-op guards | 34,865.98 | 0.202 | 0.350 | 0.450 |
| Elysia | Query/payload validation | 32,449.30 | 0.229 | 0.373 | 0.440 |
| Elysia | Controlled error 500 | 32,250.55 | 0.227 | 0.388 | 0.489 |
| Elysia | Cached 4 KiB asset | 33,140.84 | 0.222 | 0.370 | 0.504 |
| Hono | Five no-op guards | 31,388.81 | 0.221 | 0.412 | 0.649 |
| Hono | Query/payload validation | 30,270.38 | 0.245 | 0.395 | 0.506 |
| Hono | Controlled error 500 | 33,782.71 | 0.218 | 0.358 | 0.450 |
| Hono | Cached 4 KiB asset | 32,250.68 | 0.227 | 0.376 | 0.517 |

The separate Node group uses Node v24.22.3, Fastify 5.12.8, and NestJS 12.6.3 with Express 5.3.0. It is not numerically compared with the Bun group because the runtime and HTTP stacks differ.

| Framework | Workload | Median req/s | p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Fastify | Five no-op guards | 11,513.31 | 0.635 | 0.886 | 1.513 |
| Fastify | Query/payload validation | 8,589.52 | 0.827 | 1.305 | 3.658 |
| Fastify | Controlled error 500 | 6,506.15 | 0.824 | 2.910 | 6.275 |
| Fastify | Cached 4 KiB asset | 7,678.09 | 0.764 | 2.265 | 4.448 |
| NestJS / Express | Five no-op guards | 10,239.97 | 0.697 | 1.005 | 3.582 |
| NestJS / Express | Query/payload validation | 7,411.40 | 0.949 | 1.477 | 4.459 |
| NestJS / Express | Controlled error 500 | 9,195.43 | 0.769 | 1.214 | 3.629 |
| NestJS / Express | Cached 4 KiB asset | 8,957.89 | 0.766 | 1.319 | 3.645 |

[Raw Bun-runtime results](results/2026-12-01/r06-03-bun-http-policy.json) contain 16 framework/workload records and 48 measured samples; [raw Node-runtime results](results/2026-12-01/r06-03-node-http-policy.json) contain 8 records and 24 measured samples. Both retained runs have zero warmup and measured request errors. These are short same-process localhost observations; CPU and RSS include the load generator and server. They do not establish general performance, regression thresholds, disk/static-file behavior, or cross-runtime equivalence. The retained artifacts use runtime-default connection behavior; the current harnesses set `Connection: close`, with separate sensitivity artifacts linked below.

## R06-04 equivalent SQL and protocol workloads

The SQLite CRUD, SSE/WSS realtime, and MCP equivalence runners accept
`ROSSA_CANDIDATE_TARBALL=/path/to/rossa-0.2.0.tgz`. They install that local
archive into an isolated temporary package directory and use its `dist/index.js`
for every Rossa peer. Output metadata then includes
`benchmarkTarballSha256`, `benchmarkRuntimePath`, and
`benchmarkRuntimeSha256`. The temporary install is removed when the runner
exits, including failed setup. With the variable unset, each runner keeps using
the checked-out `src/index` as before.

These comparisons pair Rossa with raw Bun paths in the same runtime while preserving operation and delivery semantics. They are independent workload observations, not cross-protocol scores. Source was dirty at run time. The original SQL result retains the [120-file source manifest](results/2026-12-01/r06-04-source-manifest.json) captured for that run (source-tree SHA-256 `94952eb58d9b56eb7277b976be47771627a39dbe9f9d1424cfb8951d23b90690`; manifest SHA-256 `87bfaf0b5237ef7537aff22122c664eb8662d9d0ae8caff1f2a57a48b7c07439`). The refreshed MCP/realtime runs use a separate [120-file rerun source manifest](results/2026-12-01/r06-04-rerun-source-manifest.json) (source-tree SHA-256 `8d758ccfb64228737a535cc31525206bb201eeead760357f292c751598d8426e`; manifest SHA-256 `145370d86c8c3747fef369ffaf454b41720993d4344cf6a97f07cdbad59694a6`), which both result records reference. Git HEAD `3a1cbb037d894096a19624f034a5bf38589ed285` is only the base revision. The shared root `bun.lock` SHA-256 is `4361c95280d9a6feb2e40d50a705142bcbfdd8b6190cc514eabfbf9ecee1ffeb`. Result hostnames are redacted.

### SQLite CRUD

Raw SQL and `DbRepository` each execute sequential insert/find/update/delete cycles against a fresh SQLite file and one connection per sample. Both use Bun's bundled SQLite driver, WAL, synchronous NORMAL, 250 ms busy timeout and foreign keys enabled. Each mode has 100 warmup cycles and 1,000 measured cycles × 3 samples; run order alternates. One cycle is four SQL operations. The direct peer uses parameterized Bun SQL templates and validates the same IDs/values as the repository calls.

| Mode | Median cycles/s | Cycle p50 ms | Cycle p95 ms | Cycle p99 ms |
| --- | ---: | ---: | ---: | ---: |
| Raw Bun SQL | 8,201.07 | 0.102 | 0.129 | 0.229 |
| Rossa `DbRepository` | 7,180.01 | 0.108 | 0.155 | 0.461 |

### SSE and WebSocket

Raw Bun and Rossa use the same event bytes, stream interval, client count and counts. Five SSE clients receive one warm-up event and two measured events each at a 1,000 ms interval, across three fresh-server samples. Warm-up and measurement use separate stream connections; expected/received warm-up events and rejected streams are retained per sample. The reported SSE interval percentiles are measured between consecutive event arrivals; they are not server-to-client latency. WSS uses 20 clients and three fresh-server samples per workload. Echo sends each JSON payload to its sender; broadcast sends to the other 19 clients and excludes the publisher. Both send 100 measured messages/sample at a target 50/s over two seconds, after 50 warm-up messages. WSS warm-up deliveries/errors are retained separately and excluded from measured counters and resource samples.

| Workload | Server | Median events/deliveries per second | p50 ms | p95 ms | p99 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| SSE events | Raw Bun | 4.98 | 1,000.391 | 1,000.459 | 1,000.459 |
| SSE events | Rossa | 4.98 | 998.814 | 998.911 | 998.911 |
| WSS echo deliveries | Raw Bun | 46.27 | 0.624 | 1.250 | 3.580 |
| WSS echo deliveries | Rossa | 46.81 | 0.513 | 0.798 | 1.232 |
| WSS broadcast deliveries | Raw Bun | 884.76 | 1.828 | 3.464 | 4.415 |
| WSS broadcast deliveries | Rossa | 888.28 | 2.019 | 3.488 | 4.655 |

### MCP Streamable HTTP

Both modes use the same `@modelcontextprotocol/server` 2.4.0 SDK handler, echo tool schema and implementation, protocol version `2025-06-18`, and handcrafted HTTP/JSON-RPC request. Every response must be HTTP 200 with `text/event-stream`, an `event: message` frame, JSON-RPC version `2.0`, the matching request ID, and a first content item whose text is `benchmark`. The six samples comprise three fresh servers for raw Bun routing and three for the Rossa-mounted SDK route; each uses 100 warmup and 1,000 measured calls at concurrency 8. This compares routing/context wrapper cost only; it is not an independent-client or different-server implementation comparison.

| Mode | Median requests/s | p50 ms | p95 ms | p99 ms |
| --- | ---: | ---: | ---: | ---: |
| Raw Bun + SDK | 7,742.09 | 0.626 | 1.931 | 2.996 |
| Rossa route + same SDK | 7,778.85 | 0.651 | 1.942 | 2.927 |

[SQL results](results/2026-12-01/r06-04-sql-equivalence.json) contain six mode/sample rows; [SSE/WSS results](results/2026-12-01/r06-04-realtime-equivalence.json) contain 18 rows across three workloads, two server modes and three samples; [MCP results](results/2026-12-01/r06-04-mcp-equivalence.json) contain six rows with separate server and load-generator child processes. All retained warm-up and measured errors are zero. SSE records 15/15 warm-up events per peer; WSS echo records 150/150 and broadcast records 2,850/2,850 warm-up deliveries per peer. Raw files preserve configuration, startup, CPU/RSS and per-sample timing. Realtime CPU/RSS are same-process localhost observations; MCP CPU/RSS cover server processes only. No result establishes a general performance ranking or production concurrency profile.

Reproduce from the repository root with `bun run test/load/sql-equivalence-benchmark.ts`, `BENCH_REALTIME_MODE=both BENCH_REALTIME_SSE_CLIENTS=5 BENCH_REALTIME_SSE_INTERVAL_MS=1000 BENCH_REALTIME_SSE_EVENTS_PER_CLIENT=2 BENCH_REALTIME_SSE_WARMUP_EVENTS=1 BENCH_REALTIME_WSS_CLIENTS=20 BENCH_REALTIME_WSS_DURATION_SECONDS=2 BENCH_REALTIME_WSS_MESSAGES_PER_SECOND=50 BENCH_REALTIME_DELIVERY_TIMEOUT_MS=15000 BENCH_REALTIME_SAMPLES=3 bun run test/load/realtime-equivalence-benchmark.ts`, and `BENCH_MCP_WARMUP_REQUESTS=100 BENCH_MCP_SAMPLE_REQUESTS=1000 BENCH_MCP_SAMPLES=3 BENCH_MCP_CONCURRENCY=8 bun run test/load/mcp-equivalence-benchmark.ts`.

## R06-05 retained metrics and sustained HTTP harness

The [derived metric summary](r06-metric-summary.md) reports median throughput and p50/p95/p99, total errors and normalized error rates, median process CPU, RSS before/after, and startup values where retained for 52 R06-02/03/04 workload-peer rows. It preserves separate Bun and Node groups and workload-specific units. Historical HTTP artifacts retain only `startupMsMean`, so a per-sample startup median cannot be reconstructed. R06-04 SSE percentiles are inter-event intervals, SQL throughput is cycles/s, and WSS throughput is deliveries/s. The original realtime artifact has same-process CPU/RSS; the isolated-client schema-v2 rerun reports generator and server metrics separately. The R06-05 six-row summary reports the retained sustained run separately.

The [isolated realtime client profile](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) retains the original 5-client SSE and 20-client WSS settings, with a new schema-version-2 split: each sample's server stays in the parent and its clients run in a child process. Generator CPU/RSS describe the child; server CPU/RSS describe the parent. The [source manifest](results/2026-12-02/r06-04-realtime-isolated-source-manifest.json) binds the output to the dirty source and dependency context. All 18 rows have exact warm-up/measured counts and zero errors. This short localhost profile isolates process accounting; it is not a production capacity profile.

The [sustained HTTP harness](sustained-http-benchmark.ts) compares raw Bun and Rossa on `GET /plain`, with a separate load-generator process and server process. Defaults are a 5-second warmup, 30 seconds per measured sample, concurrency 8, three samples per peer, 10-second client metric windows, and 5-second server CPU/RSS telemetry. It records per-window requests/s, p50/p95/p99, errors and server-only CPU/RSS time series. The retained runtime-default artifact predates T177; the current harness sends `Connection: close` and its separate no-reuse sensitivity result is linked below. Neither profile claims a production traffic mix or a memory bound from RSS samples.

The approved R06-05 run completed successfully with six peer/sample records. All six warm-up records retain request attempts and report zero errors; all 18 measured windows also report zero errors. Each record has three complete 10-second windows; the metric summary reports the medians of each window's throughput and latency percentiles across the three trials for that peer. p50/p95/p99 are median per-trial window percentiles, not percentiles recomputed from pooled requests. Startup is the median of three per-peer startup values. The harness ran the server and load generator as separate child processes and captured server-only CPU/RSS telemetry. Observed CPU and RSS ranges, warm-up attempts, and each window's errors/attempts are in the [metric summary](r06-metric-summary.md).

The [raw result](results/2026-12-01/r06-05-sustained-http.json) records Bun 1.4.5, macOS 27.3.0 (`darwin-arm64`), Apple M1 Pro, 8 logical CPUs, a redacted hostname, and the 5-second warm-up, 30-second measured trial, concurrency 8, three samples per peer, 10-second windows, and 5-second telemetry configuration. The artifact SHA-256 is `9f7bac0135415fce54a39331ed386ef936c57b164d698dd6de6b5f74c437cb37`. The [source manifest](results/2026-12-01/r06-05-source-manifest.json) covers 101 files; its SHA-256 is `44f5a91377d7f10816789115397644e92779623515d0555454c7e9fcc9d73490`, source-tree SHA-256 is `32ccb4c788bac913d84bc70f08130fc352427a1033ad58999e330de65bbed836`, and root lockfile SHA-256 is `4361c95280d9a6feb2e40d50a705142bcbfdd8b6190cc514eabfbf9ecee1ffeb`. The result embeds its manifest path/hash and source-tree hash. It is a bounded local `GET /plain` workload requiring HTTP 200 and body `ok`; it does not model production traffic, establish a memory bound, or establish soak behavior beyond these 30-second trials.

Reproduce with `bun run test/load/sustained-http-benchmark.ts`; it writes JSON to stdout. The current command uses `Connection: close` as documented under R06-06. The retained runtime-default result predates this policy and does not represent production traffic.

## R06-06 explicit connection-close sensitivity profile

To make short-lived HTTP connection behavior reproducible, the HTTP framework, HTTP policy, MCP and sustained HTTP clients now send `Connection: close`. The harness output records this setting. It disables connection reuse for these requests and measures a connection-close sensitivity profile; it is not a production profile. The existing runtime-default artifacts remain at their original paths and retain their prior source manifests. The paired fixed-request harness samples every 64th measured request for socket identity, adding one request/response header only to sampled requests and keeping warm-up and measured samples separate.

The refreshed no-reuse artifacts use the same payloads, concurrency, warm-up, trial and duration settings as their runtime-default counterparts:

| Workload family | No-reuse records | Validation | Raw artifacts / source manifest |
| --- | --- | --- | --- |
| R06-02 framework HTTP | 18 framework/workload records, 54 samples; concurrency 8, 1,000 warmups and 3×5,000 requests | All warm-up and measured errors are zero; exact response checks remain enabled | [Bun](results/2026-12-01/r06-02-bun-frameworks-no-reuse.json), [Node](results/2026-12-01/r06-02-node-frameworks-no-reuse.json), [114-file manifest](results/2026-12-01/r06-02-no-reuse-source-manifest.json) |
| R06-03 extended HTTP | 24 framework/workload records, 72 samples; concurrency 8, 1,000 warmups and 3×5,000 requests | All warm-up and measured errors are zero; exact status/body/content-type checks remain enabled | [Bun](results/2026-12-01/r06-03-bun-http-policy-no-reuse.json), [Node](results/2026-12-01/r06-03-node-http-policy-no-reuse.json), [117-file manifest](results/2026-12-01/r06-03-no-reuse-source-manifest.json) |
| R06-04 MCP | 6 peer/sample records; concurrency 8, 100 warmups and 3×1,000 requests | All warm-up and measured errors are zero; separate server and generator processes retained | [MCP](results/2026-12-01/r06-04-mcp-equivalence-no-reuse.json), [120-file manifest](results/2026-12-01/r06-04-no-reuse-source-manifest.json) |
| R06-05 sustained HTTP | 6 peer/sample records, 18 measured windows; concurrency 8, 5-second warmup and 3×30-second samples | All warm-up and measured-window errors are zero; server-only CPU/RSS telemetry retained | [Sustained HTTP](results/2026-12-01/r06-05-sustained-http-no-reuse.json), [101-file manifest](results/2026-12-01/r06-05-no-reuse-source-manifest.json) |

These runs standardize request-side connection closure for the short-lived fetch clients. They do not alter the long-lived SSE/WSS connection model or the direct SQLite workload. HTTP server and generator process placement remains as qualified in each workload section. The no-reuse results are local measurements on the recorded host/runtime and do not qualify realistic production concurrency, production connection reuse, or an application-wide traffic profile. A representative production profile still requires owner-provided HTTP concurrency/request mix, SSE/WSS connection counts, payload sizes, duration/ramp and keep-alive targets.

### Exploratory reference profile when production targets are unavailable

There is no universal industry-standard concurrency number. Following the workload-derived approach in [Grafana k6's load-profile guidance](https://grafana.com/docs/learning-hub/k6-performance-testing/03-establishing-a-baseline/17-designing-load-profile/) and progressive-load recommendations in the [Microsoft Well-Architected performance-testing guidance](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/performance-test), use this explicitly exploratory HTTP sensitivity profile until owner traffic data exists:

| Dimension | Reference setting | Meaning and limitation |
| --- | --- | --- |
| HTTP concurrency | 4, 8, and 16 concurrent workers, run as separate profiles | Half/base/double bracket around the repository's existing 8-worker setting. These are experiment points, not industry-standard or production values. |
| Phase shape | 30 s ramp-up, 60 s steady plateau, 30 s ramp-down | Chosen reference timings within published practitioner guidance; not a universal prescribed duration. The timed harness must report ramp and plateau metrics separately. |
| Warm-up | Existing 5 s warm-up, recorded separately | Retained for comparable short local runtime measurements. It does not establish production cache/JIT convergence. |
| Request mix | Repeated `GET /plain`, exact HTTP 200 and body `ok` | A minimal handler comparison, not an application workload mix or payload-size distribution. |
| Connection policy | `Connection: close` | Reproducible no-reuse sensitivity only. Production keep-alive/reuse remains unknown. |
| Realtime | Existing 5 SSE clients and 20 WSS clients remain separate scenarios | Local reference points only; HTTP concurrency does not determine long-lived connection targets. |
| Trials and telemetry | Three independent samples per peer/profile; retain errors, latency windows, throughput, server CPU/RSS, runtime and host | Descriptive local evidence. Do not use as a regression threshold until variability and a release baseline are agreed. |

This profile makes local sensitivity work reproducible; it does not fill in missing production demand. Label it **exploratory** in commands, manifests, result metadata and summaries. Do not describe it as realistic or production-like. The phased profile and isolated framework/policy HTTP generators have now been implemented and run at the three reference points. The 15 raw HTTP files and source-bound summary are documented in the [R06-06 reference report](r06-06-reference-summary.md). Realtime clients have now also been isolated and rerun; see the schema-v2 artifact linked above and its corresponding metric summary. R06-06 remains open because production traffic dimensions remain unknown. If traffic data becomes available, replace the bracket and phase assumptions with measured request rates, route/payload mix, connection reuse, long-lived connection/event rates, deployment topology and peak duration.

### Owner-specified mixed realtime target (local evidence only)

The owner specified 5,000 typical open SSE/WSS connections combined. The first complete local run used an explicit **assumed 50/50 split** because no per-protocol split was supplied: 2,500 SSE plus 2,500 WSS, a 60-second plateau, and three samples for each peer. Each row reached exact opens, zero failures/drops, and full cleanup. The benchmark keeps the server and generator in separate processes and records their CPU/RSS independently.

| Peer | Samples | Opened per sample (SSE/WSS) | Ramp seconds | Retries by sample | Plateau | Failed/dropped | Cleanup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| raw Bun | 3 | 2,500 / 2,500 | 24.306; 33.368; 33.355 | 0; 1; 33 | 60 s each | 0 / 0 | 2,500 / 2,500 each |
| Rossa | 3 | 2,500 / 2,500 | 33.326; 33.346; 33.362 | 12; 68; 183 | 60 s each | 0 / 0 | 2,500 / 2,500 each |

Reproduce with `BENCH_MIXED_TOTAL_CLIENTS=5000 BENCH_MIXED_SSE_CLIENTS=2500 BENCH_MIXED_WSS_CLIENTS=2500 BENCH_MIXED_RAMP_CONNECTIONS_PER_SECOND=100 BENCH_MIXED_MAX_OPEN_CONCURRENCY=200 BENCH_MIXED_CONNECTION_TIMEOUT_MS=10000 BENCH_MIXED_HOLD_SECONDS=60 BENCH_MIXED_SAMPLES=3 bun run test/load/mixed-realtime-capacity-benchmark.ts`. The harness records a 30-second SSE comment heartbeat, 45-second HTTP idle timeout and child-only `BUN_CONFIG_MAX_HTTP_REQUESTS=2500`; [Bun documents the default 256 concurrent fetch limit and this environment override](https://bun.sh/docs/runtime/networking/fetch#simultaneous-connection-limit). The cap applies to the benchmark generator; it does not raise OS/server limits.

The source-bound [raw artifact](results/2026-12-02/r06-06-owner-5000-mixed-realtime.json) has six rows and is bound to a [109-file source manifest](results/2026-12-02/r06-06-owner-5000-mixed-realtime-source-manifest.json). T201 records root validation, SHA-256 values and earlier incomplete attempts. The artifact redacts the hostname and records Bun/OS/CPU, dirty base revision, configuration, retry counts and separate server/generator telemetry.

This verifies the owner’s combined numeric connection target for a local idle profile, not a production representative workload. WSS sends no application messages; SSE sends only a low-rate comment heartbeat. The 50/50 protocol split, per-protocol ramp, local deployment and 60-second plateau are profile assumptions. Production HTTP route/payload mix, keep-alive behavior, per-protocol connection/event rates, deployment topology and peak duration remain unknown. **R06-06 remains open and R06-07 is not advanced.**

### Owner-specified 10,000 HTTP requests/second attempt (strict target not sustained)

T208 ran the exact 10,000 peak rate with a short local profile: 1-second 1,000 RPS warm-up, 1-second ramp-up, 3-second target plateau, 1-second ramp-down, three samples per peer, and the unchanged 5 ms schedule-lateness limit. All six rows returned, but the command exited **1** because every measured row recorded late/dropped arrivals (HTTP response errors were zero). Full-rate plateau-window completed rates varied across samples; the short profile is diagnostic, not a production soak.

| Peer/sample | Measured dropped / late | Warm-up drops | Full-rate window completed RPS |
| --- | ---: | ---: | ---: |
| raw Bun 1 | 6,911 / 6,911 | 0 | 6,503–9,489 |
| raw Bun 2 | 46 / 46 | 65 | 9,971–10,004 |
| raw Bun 3 | 577 / 577 | 1 | 9,676–10,020 |
| Rossa 1 | 974 / 974 | 2 | 9,652–10,001 |
| Rossa 2 | 298 / 298 | 52 | 9,819–9,997 |
| Rossa 3 | 92 / 92 | 1 | 9,994–10,002 |

The [raw six-row attempt](results/2026-12-02/r06-06-owner-10000-http-rps-attempt.json) binds to this [109-file source manifest](results/2026-12-02/r06-06-owner-10000-http-rps-attempt-source-manifest.json). It retains per-window completed/offered rates, bounded scheduler timing diagnostics, server/generator CPU/RSS and the strict exit status. Raw Bun sample 1 saw a 2499-arrival issue batch take 243.815 ms; due-arrival lateness reached 286.990 ms. The other samples were materially better, showing high run-to-run variability. T208 records exact hashes and root validation.

Do not interpret isolated windows near 10,000 as a capacity pass: measured drops made the full rows fail strict target acceptance, and the 1/3/1-second phase is not a production duration. `GET /plain` with keep-alive is only a local request profile. Production route/payload mix, sustained peak duration and deployment topology remain unknown; R06-06 stays open.

T210 grouped already-expired arrivals to reduce per-request catch-up overhead while retaining the same rate curve and strict 5 ms deadline. The root reran the same six-row short profile; it still exited **1** with late drops in every measured row and zero HTTP response errors: raw Bun dropped 438/91/1,758; Rossa dropped 68/76/64. The [post-T210 artifact](results/2026-12-02/r06-06-owner-10000-http-rps-t210-attempt.json) binds to this [109-file source manifest](results/2026-12-02/r06-06-owner-10000-http-rps-t210-attempt-source-manifest.json); [T212](../../.ai/reports/T212.md) records root validation. This single local rerun does not establish a causal performance improvement or capacity pass. Grouped late arrivals use one observation timestamp and observation window. The shared timestamp can change lateness samples versus per-arrival timestamps even within one window; a group spanning a reporting-window boundary can also change window attribution, as noted by independent [V040](../../.ai/verification/V040.md). Production workload dimensions remain unknown and R06-06 remains open.

T215 repeated the exact profile after T213 added bounded bulk reservoir sampling for expired groups larger than the sample capacity. The command again exited **1** with drops in every measured row and zero response errors: raw Bun 1,556/553/799 and Rossa 825/324/1,492. The [post-T213 artifact](results/2026-12-02/r06-06-owner-10000-http-rps-post-t213.json) binds to a [109-file source manifest](results/2026-12-02/r06-06-owner-10000-http-rps-post-t213-source-manifest.json); [T215](../../.ai/reports/T215.md) records root validation. The largest batch was 368 versus a 50,000-observation sample capacity, so this run did not exercise the new bulk-merge branch. T212 and T215 totals differ (2,495 versus 5,549); these separate local runs do not establish causality. Independent [V044](../../.ai/verification/V044.md) verified the artifact, manifest and row/window totals. The strict 10k target remains unaccepted.

T217 repeated the exact six-row profile with T216 group diagnostics. It again exited **1**: measured drops were raw Bun 222/397/617 and Rossa 269/198/1,685; Rossa sample 3 also reported nine response errors. The [post-T216 artifact](results/2026-12-02/r06-06-owner-10000-http-rps-post-t216.json) binds to a [109-file source manifest](results/2026-12-02/r06-06-owner-10000-http-rps-post-t216-source-manifest.json); [T217](../../.ai/reports/T217.md) records root validation. Across six measured rows, group accounting took 6.039 ms total (3.315 ms maximum for one group), while wake lateness reached 50.783 ms. There were 100 expired groups and 3,387 grouped arrivals; bulk-merge counts were zero. One additional late drop was observed individually. Independent [V045](../../.ai/verification/V045.md) verified the artifact and group counters. This single run does not establish cause or a speedup; the 10k target remains unaccepted.

## Workload index

| Workload | Repeat command and configuration | Retained raw record |
| --- | --- | --- |
| HTTP handlers | `BENCH_HTTP_WARMUP_REQUESTS=1000 BENCH_HTTP_SAMPLE_REQUESTS=5000 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 bun run test/load/http-benchmark.ts`. Raw Bun `serve` and Rossa each handle plain text, fixed JSON, and dynamic JSON; each configuration warms up 1,000 requests and records 3 samples of 5,000 requests at concurrency 8. | [Final HTTP run](results/2026-12-01/http-final.json); [pre-warmup-fix run, excluded from results](results/2026-12-01/http-prewarmfix-excluded.json) |
| SQLite CRUD | `BENCH_SQL_WARMUP_CYCLES=100 BENCH_SQL_CYCLES=1000 BENCH_SQL_SAMPLES=3 bun run test/load/sql-benchmark.ts`. Each cycle does insert/find/update/delete sequentially on one connection, using an isolated temporary SQLite database. SQLite settings: WAL, synchronous NORMAL, 250 ms busy timeout, foreign keys on. | [SQLite records](results/2026-12-01/sqlite.json) |
| SSE | `BENCH_SSE_CLIENTS=5 BENCH_SSE_INTERVAL_MS=1000 BENCH_SSE_EVENTS_PER_CLIENT=2 BENCH_SSE_WARMUP_EVENTS=1 BENCH_SSE_SAMPLES=3 bun run test/load/sse-benchmark.ts`. Five concurrent localhost clients consume one warmup event and two measured events each per sample; clients abort after receiving their events. The framework enforces a 1,000 ms minimum interval. | [SSE records](results/2026-12-01/sse.json) |
| MCP | `BENCH_MCP_WARMUP_REQUESTS=100 BENCH_MCP_SAMPLE_REQUESTS=1000 BENCH_MCP_SAMPLES=3 BENCH_MCP_CONCURRENCY=8 bun run test/load/mcp-benchmark.ts`. Three samples; each uses 100 warmup and 1,000 measured `tools/call` echo requests at concurrency 8 over Streamable HTTP protocol `2025-06-18`, with SSE JSON-RPC responses. The load client is handcrafted, not an independent MCP client. | [MCP records](results/2026-12-01/mcp.json) |
| WebSockets (WSS smoke) | For each sample: `BENCH_CLIENTS=5 BENCH_DURATION_SECONDS=2 BENCH_MESSAGES_PER_SECOND=20 BENCH_DELIVERY_TIMEOUT_MS=3000 bun run test:load` (the package script invokes `test/load/benchmark.ts`). Five clients send 40 messages total at a target 20/s for two seconds; each message is fanned out to the other four clients, for 160 expected deliveries. `BENCH_BACKPRESSURE_LIMIT` defaults to 1,048,576 bytes; `BENCH_URL` is unset for a local server. Three sequential samples; this harness has no within-process warmup/measurement pair. | [Sample 1](results/2026-12-01/wss-sample-1.json), [sample 2](results/2026-12-01/wss-sample-2.json), [sample 3](results/2026-12-01/wss-sample-3.json) |
| Response validation | `RESPONSE_BENCH_WARMUP=500 RESPONSE_BENCH_ITERATIONS=2000 RESPONSE_BENCH_TRIALS=5 bun run test/load/response-validation-benchmark.ts`. Direct guard invocation compares validation disabled/enabled with a marked buffered 85-byte JSON response. Five alternating trials of 2,000 operations per mode after 500 warmups per mode; no listener, route dispatch, external load generator, or concurrency. | [Response-validation records](results/2026-12-01/response-validation.json) |
| Route indexing | `BENCH_ROUTE_SAMPLES=3 BENCH_ROUTE_REQUESTS=100 BENCH_ROUTE_WARMUP=15 BENCH_ROUTE_CONCURRENCY=4 bun run test/load/route-indexing-benchmark.ts`. Compares Bun-native and Rossa decorated routes at 1, 10, 100, and 500 routes; 3 samples per mode/count, 15 warmups and 100 measured requests per path, concurrency 4. The one-route case has one dynamic route, so early/middle/late coincide. | [Route-indexing records](results/2026-12-01/route-indexing.json) |

Commands above state the recorded configuration explicitly, including values that also match harness defaults. They describe how to repeat the workloads; execution requires the matching checkout and dependencies. Results should be treated as local observations, not general performance claims. Short runs, runtime noise, and (for several T016 configurations) high sample variability limit conclusions. Process placement is specific to each artifact: some older runs include both server and generator, while refreshed HTTP, MCP, sustained HTTP, and schema-v2 realtime records separate those processes. T016's recorded CV review flags additional baseline sampling before any candidate scoring for SQLite throughput, WSS p95/p99, SSE p95/p99, and Rossa plain-text HTTP p99. T077 and T080 likewise describe bounded local measurements rather than release performance qualification.

## Regression threshold policy (R06-08)

Use the existing T016/T028 variability rule for comparable local candidate scoring; it is a manual evidence rule, not an automated CI gate:

1. Collect at least three independent baseline samples for each exact workload and metric. The baseline is not eligible for scoring if throughput CV exceeds 10% or p95/p99 latency CV exceeds 15%; collect three additional samples. If the baseline still exceeds those limits, mark that workload unscored and do not infer a regression or improvement.
2. Once the baseline qualifies, flag a candidate when median throughput falls by more than `max(10%, 2 × baseline throughput CV)`, or median p95/p99 latency rises by more than `max(10%, 2 × that latency's baseline CV)`.
3. Compare matching source/runtime/host, route and payload, concurrency/connection policy, warm-up, sample count, and server/load-generator placement. A flagged result is a measured difference, not causal attribution. Do not use a result from an unqualified baseline as a speed claim.

[T016](../../.ai/reports/T016.md) records the rule before candidate scoring; [T028](../../.ai/reports/T028.md) applies it to retained baseline/candidate measurements. In T028, the three Rossa HTTP candidate medians cross the thresholds for plain text, fixed JSON and dynamic JSON. The raw Bun fixed-JSON control is noisy, so that peer comparison is confounded. SQLite remains unscored after six baseline samples because throughput CV is 12.8%, p95 CV 36.4%, and p99 CV 51.3%. No universal CI gate or production performance threshold is established. See the [T028 raw evidence](../../.ai/logs/T028/) and [benchmark provenance](README.md#recorded-runtime-and-checkout-context).

Owner status update on 2026-12-02: R06-06 is checked with a yellow caveat. The local 5,000 combined SSE/WSS count passed under an assumed split, while strict 10,000 HTTP requests/s attempts failed. The checkbox records owner acceptance of the checklist item, not a 10k capacity or production-representativeness pass. The release/publication hold remains in force until the full roadmap is complete.

## Artifact handling

Historical staged files link to their source in the task reports: T016's `.ai/logs/rossa-1.0-bench-baseline-*.log`, [T077 raw JSON](../../.ai/logs/T077/response-validation.json), and [T080 raw JSON](../../.ai/logs/T080/route-indexing.json). The `.log` benchmark stdout sometimes contains command/ephemeral localhost URL lines before the JSON; staged files contain the recorded JSON payload. T127 clean-checkout source output was captured in the temporary archive results directory during the run; see its linked report for commands, run metadata, and comparisons to the staged copies. Staged clean records add archive revision and lock hash, plus the per-workload metadata noted above. Any hostname value is replaced with `[redacted-hostname]`; originals remain untouched. Measurements and workload configuration values are unchanged.

`test/load/results/` is local evidence and is git-ignored; retained artifacts are committed deliberately when a report depends on them.
