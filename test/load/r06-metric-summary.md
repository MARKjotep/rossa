# R06-02–R06-05 retained metric summary

This page calculates workload-specific medians from the retained three-sample JSON artifacts. It reports units as recorded; Bun and Node groups are separate and must not be compared as a single runtime ranking. Values are not normalized across workloads. The R06-05 sustained HTTP section reports each of three consecutive windows separately; its throughput and latency fields are medians of the corresponding window metric across three trials.

**Aggregation:** throughput and each latency percentile are medians of the three sample values. CPU and RSS before/after are medians across samples. Error counts are summed; error rate is summed `errors` divided by summed operations for the row (`requests`, SQL `cycles`, SSE `expectedEvents`, or WSS `expectedDeliveries`). HTTP R06-02/03 startup is the artifact’s single `startupMsMean` report field (shown as mean*); raw per-sample startup values are absent, so a median is unavailable. R06-04 startup is the median of per-sample `startupMs`. Latency is milliseconds.

**Resource and duration limits:** R06-02/03 HTTP, SQL and original SSE/WSS are same-process server-plus-local-generator observations; the refreshed R06-04 MCP and R06-05 sustained HTTP runs use separate generator processes and report server-only CPU/RSS. The R06-04 schema-v2 realtime rerun below separates child generator CPU/RSS from parent server CPU/RSS. These short runs do not establish general sustained-load or soak behavior. R06-04 SSE percentiles are inter-event intervals, not request latency.

## R06-02 · Bun 1.4.5

All groups used 1,000 warm-up requests per sample; retained warm-up error counts are zero. The separate Bun and Node result records identify runtime-default fetch behavior; connection reuse is not explicitly controlled.

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [raw-bun-serve](results/2026-12-01/r06-02-bun-frameworks.json) | plain-text | 35946.25 req/s | 0.202 / 0.349 / 0.427 | 0/15000 (0.0000%) | 242.69 | 45.14 / 48.13 | 2.909 mean* |
| [raw-bun-serve](results/2026-12-01/r06-02-bun-frameworks.json) | json-fixed-route | 34650.75 req/s | 0.212 / 0.368 / 0.458 | 0/15000 (0.0000%) | 248.19 | 45.50 / 45.16 | 0.281 mean* |
| [raw-bun-serve](results/2026-12-01/r06-02-bun-frameworks.json) | dynamic-json-route | 26456.23 req/s | 0.220 / 0.421 / 0.866 | 0/15000 (0.0000%) | 263.43 | 44.44 / 43.92 | 0.256 mean* |
| [rossa](results/2026-12-01/r06-02-bun-frameworks.json) | plain-text | 31882.60 req/s | 0.237 / 0.380 / 0.472 | 0/15000 (0.0000%) | 286.10 | 58.72 / 58.03 | 2.016 mean* |
| [rossa](results/2026-12-01/r06-02-bun-frameworks.json) | json-fixed-route | 31479.98 req/s | 0.237 / 0.387 / 0.484 | 0/15000 (0.0000%) | 277.23 | 56.83 / 55.66 | 0.883 mean* |
| [rossa](results/2026-12-01/r06-02-bun-frameworks.json) | dynamic-json-route | 31755.27 req/s | 0.237 / 0.377 / 0.459 | 0/15000 (0.0000%) | 270.04 | 55.55 / 55.56 | 0.497 mean* |
| [elysia](results/2026-12-01/r06-02-bun-frameworks.json) | plain-text | 37030.18 req/s | 0.200 / 0.335 / 0.411 | 0/15000 (0.0000%) | 236.38 | 48.03 / 46.58 | 3.472 mean* |
| [elysia](results/2026-12-01/r06-02-bun-frameworks.json) | json-fixed-route | 36592.48 req/s | 0.201 / 0.342 / 0.408 | 0/15000 (0.0000%) | 238.54 | 46.13 / 46.13 | 1.358 mean* |
| [elysia](results/2026-12-01/r06-02-bun-frameworks.json) | dynamic-json-route | 35099.29 req/s | 0.208 / 0.357 / 0.434 | 0/15000 (0.0000%) | 250.97 | 46.22 / 46.22 | 1.502 mean* |
| [hono](results/2026-12-01/r06-02-bun-frameworks.json) | plain-text | 36362.71 req/s | 0.203 / 0.345 / 0.408 | 0/15000 (0.0000%) | 241.41 | 46.19 / 46.19 | 1.020 mean* |
| [hono](results/2026-12-01/r06-02-bun-frameworks.json) | json-fixed-route | 35841.22 req/s | 0.207 / 0.349 / 0.412 | 0/15000 (0.0000%) | 245.04 | 46.25 / 46.25 | 0.671 mean* |
| [hono](results/2026-12-01/r06-02-bun-frameworks.json) | dynamic-json-route | 34852.76 req/s | 0.213 / 0.358 / 0.436 | 0/15000 (0.0000%) | 248.28 | 46.14 / 46.14 | 0.947 mean* |

## R06-02 · Node 24.22.3

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [fastify](results/2026-12-01/r06-02-node-frameworks.json) | plain-text | 10478.51 req/s | 0.682 / 1.152 / 1.753 | 0/15000 (0.0000%) | 767.11 | 280.52 / 307.63 | 22.045 mean* |
| [fastify](results/2026-12-01/r06-02-node-frameworks.json) | json-fixed-route | 12001.57 req/s | 0.596 / 0.935 / 1.587 | 0/15000 (0.0000%) | 505.27 | 324.89 / 325.89 | 1.328 mean* |
| [fastify](results/2026-12-01/r06-02-node-frameworks.json) | dynamic-json-route | 10979.96 req/s | 0.606 / 0.961 / 3.165 | 0/15000 (0.0000%) | 495.19 | 327.69 / 327.88 | 1.294 mean* |
| [nestjs-express](results/2026-12-01/r06-02-node-frameworks.json) | plain-text | 10263.98 req/s | 0.683 / 1.052 / 3.267 | 0/15000 (0.0000%) | 627.26 | 334.03 / 343.39 | 37.050 mean* |
| [nestjs-express](results/2026-12-01/r06-02-node-frameworks.json) | json-fixed-route | 10355.04 req/s | 0.692 / 1.003 / 2.672 | 0/15000 (0.0000%) | 586.72 | 346.14 / 346.83 | 2.226 mean* |
| [nestjs-express](results/2026-12-01/r06-02-node-frameworks.json) | dynamic-json-route | 10333.40 req/s | 0.683 / 0.992 / 1.874 | 0/15000 (0.0000%) | 570.41 | 350.28 / 350.56 | 2.224 mean* |

## R06-03 · Bun 1.4.5

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [raw-bun-serve](results/2026-12-01/r06-03-bun-http-policy.json) | five-noop-guards | 35001.51 req/s | 0.21 / 0.37 / 0.46 | 0/15000 (0.0000%) | 252.08 | 53.97 / 53.50 | 1.11 mean* |
| [raw-bun-serve](results/2026-12-01/r06-03-bun-http-policy.json) | query-payload-validation | 30169.67 req/s | 0.24 / 0.42 / 0.55 | 0/15000 (0.0000%) | 282.94 | 54.05 / 53.55 | 0.26 mean* |
| [raw-bun-serve](results/2026-12-01/r06-03-bun-http-policy.json) | controlled-error-500 | 33829.77 req/s | 0.21 / 0.37 / 0.45 | 0/15000 (0.0000%) | 255.93 | 52.92 / 52.16 | 0.27 mean* |
| [raw-bun-serve](results/2026-12-01/r06-03-bun-http-policy.json) | cached-4k-asset | 32867.61 req/s | 0.22 / 0.37 / 0.54 | 0/15000 (0.0000%) | 266.42 | 49.77 / 49.73 | 0.29 mean* |
| [rossa](results/2026-12-01/r06-03-bun-http-policy.json) | five-noop-guards | 26606.71 req/s | 0.28 / 0.43 / 0.56 | 0/15000 (0.0000%) | 331.32 | 55.50 / 55.55 | 0.98 mean* |
| [rossa](results/2026-12-01/r06-03-bun-http-policy.json) | query-payload-validation | 25337.09 req/s | 0.30 / 0.45 / 0.57 | 0/15000 (0.0000%) | 328.94 | 55.47 / 56.06 | 0.53 mean* |
| [rossa](results/2026-12-01/r06-03-bun-http-policy.json) | controlled-error-500 | 25081.20 req/s | 0.30 / 0.46 / 0.64 | 0/15000 (0.0000%) | 332.74 | 51.31 / 51.09 | 0.47 mean* |
| [rossa](results/2026-12-01/r06-03-bun-http-policy.json) | cached-4k-asset | 25234.67 req/s | 0.29 / 0.46 / 0.95 | 0/15000 (0.0000%) | 334.40 | 56.14 / 56.00 | 0.46 mean* |
| [elysia](results/2026-12-01/r06-03-bun-http-policy.json) | five-noop-guards | 34865.98 req/s | 0.20 / 0.35 / 0.45 | 0/15000 (0.0000%) | 247.91 | 48.55 / 48.36 | 2.18 mean* |
| [elysia](results/2026-12-01/r06-03-bun-http-policy.json) | query-payload-validation | 32449.30 req/s | 0.23 / 0.37 / 0.44 | 0/15000 (0.0000%) | 267.78 | 47.91 / 47.77 | 1.49 mean* |
| [elysia](results/2026-12-01/r06-03-bun-http-policy.json) | controlled-error-500 | 32250.55 req/s | 0.23 / 0.39 / 0.49 | 0/15000 (0.0000%) | 271.88 | 50.92 / 50.78 | 1.62 mean* |
| [elysia](results/2026-12-01/r06-03-bun-http-policy.json) | cached-4k-asset | 33140.84 req/s | 0.22 / 0.37 / 0.50 | 0/15000 (0.0000%) | 266.28 | 57.59 / 56.39 | 1.67 mean* |
| [hono](results/2026-12-01/r06-03-bun-http-policy.json) | five-noop-guards | 31388.81 req/s | 0.22 / 0.41 / 0.65 | 0/15000 (0.0000%) | 274.68 | 53.36 / 51.88 | 1.07 mean* |
| [hono](results/2026-12-01/r06-03-bun-http-policy.json) | query-payload-validation | 30270.38 req/s | 0.24 / 0.40 / 0.51 | 0/15000 (0.0000%) | 284.55 | 48.94 / 48.83 | 0.51 mean* |
| [hono](results/2026-12-01/r06-03-bun-http-policy.json) | controlled-error-500 | 33782.71 req/s | 0.22 / 0.36 / 0.45 | 0/15000 (0.0000%) | 257.48 | 48.94 / 48.99 | 0.66 mean* |
| [hono](results/2026-12-01/r06-03-bun-http-policy.json) | cached-4k-asset | 32250.68 req/s | 0.23 / 0.38 / 0.52 | 0/15000 (0.0000%) | 268.10 | 48.88 / 48.88 | 0.95 mean* |

## R06-03 · Node 24.22.3

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [fastify](results/2026-12-01/r06-03-node-http-policy.json) | five-noop-guards | 11513.31 req/s | 0.64 / 0.89 / 1.51 | 0/15000 (0.0000%) | 723.32 | 284.27 / 318.86 | 19.64 mean* |
| [fastify](results/2026-12-01/r06-03-node-http-policy.json) | query-payload-validation | 8589.52 req/s | 0.83 / 1.30 / 3.66 | 0/15000 (0.0000%) | 781.82 | 326.14 / 328.27 | 1.37 mean* |
| [fastify](results/2026-12-01/r06-03-node-http-policy.json) | controlled-error-500 | 6506.15 req/s | 0.82 / 2.91 / 6.28 | 0/15000 (0.0000%) | 705.23 | 291.52 / 266.03 | 1.85 mean* |
| [fastify](results/2026-12-01/r06-03-node-http-policy.json) | cached-4k-asset | 7678.09 req/s | 0.76 / 2.27 / 4.45 | 0/15000 (0.0000%) | 704.00 | 289.86 / 291.91 | 1.20 mean* |
| [nestjs-express](results/2026-12-01/r06-03-node-http-policy.json) | five-noop-guards | 10239.97 req/s | 0.70 / 1.00 / 3.58 | 0/15000 (0.0000%) | 628.69 | 304.66 / 321.84 | 36.32 mean* |
| [nestjs-express](results/2026-12-01/r06-03-node-http-policy.json) | query-payload-validation | 7411.40 req/s | 0.95 / 1.48 / 4.46 | 0/15000 (0.0000%) | 829.59 | 326.59 / 326.61 | 2.28 mean* |
| [nestjs-express](results/2026-12-01/r06-03-node-http-policy.json) | controlled-error-500 | 9195.43 req/s | 0.77 / 1.21 / 3.63 | 0/15000 (0.0000%) | 620.39 | 331.52 / 332.17 | 2.36 mean* |
| [nestjs-express](results/2026-12-01/r06-03-node-http-policy.json) | cached-4k-asset | 8957.89 req/s | 0.77 / 1.32 / 3.65 | 0/15000 (0.0000%) | 651.61 | 333.38 / 333.86 | 2.02 mean* |

## R06-04 · SQLite CRUD (Bun 1.4.5)

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [rawSql](results/2026-12-01/r06-04-sql-equivalence.json) | sqlite-crud | 8201.07 cycles/s | 0.10 / 0.13 / 0.23 | 0/3000 (0.0000%) | 125.36 | 40.31 / 39.74 | 2.47 |
| [repository](results/2026-12-01/r06-04-sql-equivalence.json) | sqlite-crud | 7180.01 cycles/s | 0.11 / 0.15 / 0.46 | 0/3000 (0.0000%) | 140.91 | 41.14 / 41.36 | 2.71 |

## R06-04 · SSE and WSS (Bun 1.4.5)

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [raw-bun](results/2026-12-01/r06-04-realtime-equivalence.json) | sse | 4.98 events/s | 1000.39 / 1000.46 / 1000.46 | 0/30 (0.0000%) | 15.10 | 27.23 / 27.27 | 0.31 |
| [rossa](results/2026-12-01/r06-04-realtime-equivalence.json) | sse | 4.98 events/s | 998.81 / 998.91 / 998.91 | 0/30 (0.0000%) | 21.27 | 27.36 / 27.38 | 3.89 |
| [raw-bun](results/2026-12-01/r06-04-realtime-equivalence.json) | wss-echo | 46.27 deliveries/s | 0.62 / 1.25 / 3.58 | 0/300 (0.0000%) | 67.83 | 27.94 / 28.06 | 0.19 |
| [rossa](results/2026-12-01/r06-04-realtime-equivalence.json) | wss-echo | 46.81 deliveries/s | 0.51 / 0.80 / 1.23 | 0/300 (0.0000%) | 52.06 | 29.39 / 29.52 | 0.93 |
| [raw-bun](results/2026-12-01/r06-04-realtime-equivalence.json) | wss-broadcast | 884.76 deliveries/s | 1.83 / 3.46 / 4.42 | 0/5700 (0.0000%) | 171.99 | 31.06 / 32.27 | 0.19 |
| [rossa](results/2026-12-01/r06-04-realtime-equivalence.json) | wss-broadcast | 888.28 deliveries/s | 2.02 / 3.49 / 4.66 | 0/5700 (0.0000%) | 193.46 | 34.02 / 35.38 | 0.31 |

## R06-04 · MCP Streamable HTTP (Bun 1.4.5)

| Peer (source artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Errors / operations (rate) | Median CPU (ms) | Median RSS before / after (MiB) | Startup (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| [raw-bun-sdk](results/2026-12-01/r06-04-mcp-equivalence.json) | mcp-tools-call | 7742.09 req/s | 0.626 / 1.931 / 2.996 | 0/3000 (0.0000%) | 188.96 | 38.77 / 46.19 | 0.271 |
| [rossa-sdk-route](results/2026-12-01/r06-04-mcp-equivalence.json) | mcp-tools-call | 7778.85 req/s | 0.651 / 1.942 / 2.927 | 0/3000 (0.0000%) | 200.83 | 39.66 / 49.89 | 1.642 |

*The SQL denominator is cycles (one cycle includes four SQL operations). SSE throughput is delivered events/s and its percentile fields are inter-event intervals. SSE warm-up counts are 15 expected/received events per peer; WSS throughput is deliveries/s (echo includes sender; broadcast excludes sender), so it is distinct from sent messages/s. WSS warm-up counts per peer are 150 echo deliveries and 2,850 broadcast deliveries; MCP has 300 warm-up requests per peer. MCP uses separate server/load-generator processes; realtime CPU/RSS include server and clients. Zero warm-up and measured errors are observed in all refreshed HTTP/protocol rows; rates are shown as 0.0000% at retained sample sizes.

### Isolated-client schema-v2 rerun (2026-12-02)

The [raw artifact](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) contains 18 rows: 3 samples × 2 peers × 3 workloads. Each server runs in the parent process and its clients in a child process. Generator CPU/RSS refer to the child; server CPU/RSS refer to the parent. Throughput and percentile values are medians across three samples.

| Peer (raw artifact) | Workload | Median throughput | Median p50 / p95 / p99 (ms) | Warm-up; measured per sample | Errors | Median generator / server CPU (ms) |
|---|---|---:|---:|---:|---:|---:|
| [raw-bun](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) | sse | 4.98 events/s | 1000.625 / 1000.669 / 1000.669 | 5; 10 events | 0/30 | 14.94 / 10.01 |
| [rossa](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) | sse | 4.97 events/s | 1001.154 / 1001.317 / 1001.317 | 5; 10 events | 0/30 | 15.45 / 13.14 |
| [raw-bun](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) | wss-echo | 45.85 deliveries/s | 0.759 / 1.895 / 4.541 | 50; 100 | 0/300 | 56.11 / 32.63 |
| [rossa](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) | wss-echo | 46.29 deliveries/s | 0.679 / 1.927 / 3.287 | 50; 100 | 0/300 | 52.01 / 28.52 |
| [raw-bun](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) | wss-broadcast | 877.04 deliveries/s | 1.533 / 3.965 / 6.756 | 950; 1900 | 0/5700 | 119.72 / 141.22 |
| [rossa](results/2026-12-02/r06-04-realtime-equivalence-isolated.json) | wss-broadcast | 865.88 deliveries/s | 1.427 / 3.778 / 5.697 | 950; 1900 | 0/5700 | 109.08 / 131.03 |

The profile uses 5 SSE clients, one-second intervals, one warm-up and two measured events/client; WSS uses 20 clients, 50 messages/second for two seconds, and 50 warm-up messages. SSE percentiles are inter-event intervals; WSS percentiles are delivery latency. Echo includes sender delivery; broadcast excludes sender. Its 113-file [source manifest](results/2026-12-02/r06-04-realtime-isolated-source-manifest.json) fingerprints a dirty worktree; host name is redacted. This local profile isolates process accounting and does not establish production traffic, capacity, or soak behavior.

## R06-05 · Sustained HTTP (Bun 1.4.5)

Each peer has three 30-second measured trials after a 5-second warm-up, at concurrency 8. The three consecutive 10-second windows are kept separate. Throughput and p50/p95/p99 are medians of that window's values across the three trials; latency values are the median per-trial window percentiles from the harness's bounded reservoir. Errors/attempts pool all three trials for the window. Startup is the median across the three peer trials. Server CPU is the median across trials of user+system CPU deltas between telemetry samples at server elapsed thresholds of 5 seconds and 35 seconds. These sample timestamps precede the recorded measurement start/end by 9–12 ms. RSS shows the minimum/maximum observed across samples in that same server elapsed interval, inclusive. CPU and RSS are server-only; the load generator is a separate process.

| Peer (raw artifact) | Window | Median req/s | Median p50 / p95 / p99 (ms) | Errors / attempts (rate) | Server CPU delta (ms) | Observed server RSS (MiB) | Median startup (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| [raw-bun](results/2026-12-01/r06-05-sustained-http.json) | 1 | 35706.30 | 0.196 / 0.333 / 0.403 | 0/1072273 (0.0000%) | 22999.56 | 6.95–10.88 | 0.439 |
| [raw-bun](results/2026-12-01/r06-05-sustained-http.json) | 2 | 35607.00 | 0.195 / 0.337 / 0.429 | 0/1065294 (0.0000%) | 22999.56 | 6.95–10.88 | 0.439 |
| [raw-bun](results/2026-12-01/r06-05-sustained-http.json) | 3 | 32860.40 | 0.211 / 0.384 / 0.633 | 0/996104 (0.0000%) | 22999.56 | 6.95–10.88 | 0.439 |
| [rossa](results/2026-12-01/r06-05-sustained-http.json) | 1 | 32636.60 | 0.233 / 0.336 / 0.493 | 0/983195 (0.0000%) | 28731.52 | 41.72–44.33 | 51.099 |
| [rossa](results/2026-12-01/r06-05-sustained-http.json) | 2 | 32632.50 | 0.230 / 0.336 / 0.565 | 0/980702 (0.0000%) | 28731.52 | 41.72–44.33 | 51.099 |
| [rossa](results/2026-12-01/r06-05-sustained-http.json) | 3 | 33385.30 | 0.229 / 0.329 / 0.490 | 0/985914 (0.0000%) | 28731.52 | 41.72–44.33 | 51.099 |

The run used `GET /plain`, requiring HTTP 200 and body `ok`; all six warm-ups and 18 measured windows report zero errors. Pooled warm-up attempts were 528,705 for raw Bun and 463,260 for Rossa. Configuration is 5-second warm-up, 30 seconds per trial, concurrency 8, three trials per peer, 10-second windows, 5-second server telemetry, 10-second request timeout, and a 50,000-observation latency reservoir per window. The [raw artifact](results/2026-12-01/r06-05-sustained-http.json) SHA-256 is `9f7bac0135415fce54a39331ed386ef936c57b164d698dd6de6b5f74c437cb37`. Its [101-file source manifest](results/2026-12-01/r06-05-source-manifest.json) SHA-256 is `44f5a91377d7f10816789115397644e92779623515d0555454c7e9fcc9d73490`; the canonical source-tree SHA-256 is `32ccb4c788bac913d84bc70f08130fc352427a1033ad58999e330de65bbed836`, and the recorded root `bun.lock` SHA-256 is `4361c95280d9a6feb2e40d50a705142bcbfdd8b6190cc514eabfbf9ecee1ffeb`. The artifact embeds the manifest path/hash and source-tree hash. The host is redacted; Git base is `3a1cbb037d894096a19624f034a5bf38589ed285`, and the measured source state was dirty. These local observations do not establish a production traffic mix, a memory bound, absence of leaks, or soak behavior beyond the retained 30-second trials.

## R06-06 exploratory sensitivity profiles

The newly captured 4/8/16 HTTP framework/policy results and phased sustained HTTP metrics are summarized separately in the [R06-06 reference profile report](r06-06-reference-summary.md). They preserve the 30/60/30-second phase structure, per-window latency/throughput/error results, source-manifest bindings and explicit local-only claim boundary. The values are exploratory and do not establish production concurrency or a performance threshold.
