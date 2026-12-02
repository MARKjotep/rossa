# R06-06 exploratory HTTP reference profile

## Profile and limits

No universal standard sets a numeric concurrency target. This local sensitivity bracket uses 4, 8 and 16 workers around the repository's previous setting of 8. The phase shape follows published load-testing guidance: 30 seconds ramp-up, 60 seconds at target and 30 seconds ramp-down. These values define a repeatable experiment, not production traffic or an industry-standard numeric profile. See the methodology references and caveats in the [benchmark README](README.md#exploratory-reference-profile-when-production-targets-are-unavailable).

Each HTTP framework/policy trial uses 1,000 warm-up requests and three 5,000-request measured samples. Exact existing status/body/content-type assertions remain active, and each short-lived request sends `Connection: close`. The sustained profile uses a separate five-second warm-up, the 30/60/30-second phase shape, three samples per peer, 10-second windows, and server-only CPU/RSS telemetry.

The profile is deliberately narrow: framework and policy HTTP workloads use the previously retained payloads; the sustained workload repeats `GET /plain` and checks HTTP 200 with body `ok`. SSE/WSS remain separate reference scenarios (five SSE clients and 20 WSS clients), not values derived from HTTP concurrency. Production request rates/mix, payload distributions, connection reuse, SSE/WSS counts and event rates, deployment topology and peak duration remain unknown. These artifacts cannot support production capacity, performance ranking, or regression-threshold claims.

## Framework and policy artifacts

Each row links separate Bun and Node results. Counts below are measured samples; every warm-up and measured response passed the harness assertions with zero errors.

| Workload | Concurrency | Bun artifact | Node artifact | Records / samples / errors |
|---|---:|---|---|---:|
| R06-02 frameworks | 4 | [JSON](results/2026-12-01/r06-06-bun-framework-c4.json) | [JSON](results/2026-12-01/r06-06-node-framework-c4.json) | 18 / 54 / 0 |
| R06-02 frameworks | 8 | [JSON](results/2026-12-01/r06-06-bun-framework-c8.json) | [JSON](results/2026-12-01/r06-06-node-framework-c8.json) | 18 / 54 / 0 |
| R06-02 frameworks | 16 | [JSON](results/2026-12-01/r06-06-bun-framework-c16.json) | [JSON](results/2026-12-01/r06-06-node-framework-c16.json) | 18 / 54 / 0 |
| R06-03 policy | 4 | [JSON](results/2026-12-01/r06-06-bun-policy-c4.json) | [JSON](results/2026-12-01/r06-06-node-policy-c4.json) | 24 / 72 / 0 |
| R06-03 policy | 8 | [JSON](results/2026-12-01/r06-06-bun-policy-c8.json) | [JSON](results/2026-12-01/r06-06-node-policy-c8.json) | 24 / 72 / 0 |
| R06-03 policy | 16 | [JSON](results/2026-12-01/r06-06-bun-policy-c16.json) | [JSON](results/2026-12-01/r06-06-node-policy-c16.json) | 24 / 72 / 0 |

The server stays in each harness's parent process and the request generator runs in a child. Bun records parent/server and generator CPU/RSS separately. Node records generator CPU/RSS; parent/server CPU/RSS are explicitly unmeasured. Do not compare these process metrics as if they had the same measurement coverage.

## Phased sustained HTTP results

Throughput is calculated per sample as total phase requests divided by that phase's duration, then the median across three samples is shown. Latency columns use the conventional median of the per-window p50/p95/p99 estimates across three samples (nine windows for each 30-second ramp; 18 for the 60-second plateau, averaging the two middle values). They are not pooled-request percentiles. All measured windows and warm-ups had zero errors.

| Concurrency | Peer | Phase | Median req/s | Median window p50 (ms) | Median window p95 (ms) | Median window p99 (ms) | Errors | Windows |
|---:|---|---|---:|---:|---:|---:|---:|---:|
| 4 | raw Bun | Ramp-up | 1065.93 | 1.5740 | 4.6130 | 8.0440 | 0 | 9 |
| 4 | raw Bun | Plateau | 3227.87 | 1.1115 | 2.0080 | 3.1980 | 0 | 18 |
| 4 | raw Bun | Ramp-down | 1015.80 | 1.7860 | 4.6110 | 7.7480 | 0 | 9 |
| 4 | Rossa | Ramp-up | 1123.97 | 1.7670 | 4.7060 | 7.5610 | 0 | 9 |
| 4 | Rossa | Plateau | 3245.78 | 1.1075 | 1.9705 | 2.7410 | 0 | 18 |
| 4 | Rossa | Ramp-down | 1261.47 | 1.6910 | 4.6940 | 7.9130 | 0 | 9 |
| 8 | raw Bun | Ramp-up | 2323.80 | 1.6840 | 3.2480 | 5.5470 | 0 | 9 |
| 8 | raw Bun | Plateau | 3377.30 | 2.1910 | 3.8250 | 5.4345 | 0 | 18 |
| 8 | raw Bun | Ramp-down | 2316.73 | 1.7010 | 3.4380 | 4.9790 | 0 | 9 |
| 8 | Rossa | Ramp-up | 2352.47 | 1.6730 | 3.3910 | 6.6650 | 0 | 9 |
| 8 | Rossa | Plateau | 3367.30 | 2.1850 | 3.7630 | 5.1005 | 0 | 18 |
| 8 | Rossa | Ramp-down | 2463.33 | 1.3960 | 3.0310 | 4.6750 | 0 | 9 |
| 16 | raw Bun | Ramp-up | 2932.37 | 2.1130 | 4.2550 | 6.3300 | 0 | 9 |
| 16 | raw Bun | Plateau | 3340.15 | 4.5050 | 7.8565 | 11.3740 | 0 | 18 |
| 16 | raw Bun | Ramp-down | 3053.00 | 2.0930 | 4.1540 | 6.0330 | 0 | 9 |
| 16 | Rossa | Ramp-up | 2787.67 | 2.3160 | 4.3520 | 6.7620 | 0 | 9 |
| 16 | Rossa | Plateau | 3355.20 | 4.4745 | 7.7625 | 10.9615 | 0 | 18 |
| 16 | Rossa | Ramp-down | 3075.67 | 2.1310 | 4.1160 | 5.1240 | 0 | 9 |

The [raw phased results](results/2026-12-01/) retain each trial's phase boundaries, per-window attempts/completions/errors, latency reservoir counts, throughput, startup time and server-only CPU/RSS time series. The individual files are `r06-06-sustained-staged-c4.json`, `r06-06-sustained-staged-c8.json`, and `r06-06-sustained-staged-c16.json`.

## Provenance

All 15 artifacts bind to the shared [120-file source manifest](results/2026-12-01/r06-06-reference-source-manifest.json): manifest SHA-256 `4a6c628054db791a358b3b8965eb93fb9770fd3707bda16a61b284f6b0fbfc68`; canonical source-tree SHA-256 `2aa118ab7b796b9f54615a681fa881513d868c9909fe8f9d75bdb79f41fe262c`; root `bun.lock` SHA-256 `4361c95280d9a6feb2e40d50a705142bcbfdd8b6190cc514eabfbf9ecee1ffeb`. The manifest contains all `src/**/*.ts`, relevant R06 harnesses/helpers, root manifests and pinned Bun/Node benchmark dependency manifests/lockfiles. The recorded host is redacted; runtime, OS, CPU and logical CPU count remain in each raw file. The worktree was dirty on base revision `3a1cbb037d894096a19624f034a5bf38589ed285`.

Per-artifact SHA-256 values and independently rechecked counts are recorded in [T186](../../.ai/reports/T186.md). Existing runtime-default and no-reuse artifacts were left unchanged.


## Owner-specified 5,000 combined SSE/WSS target (local profile)

The owner specified 5,000 open connections combined. With the protocol split still unknown, T201 used an explicit assumed 2,500 SSE / 2,500 WSS profile, three 60-second samples per peer. All six rows reached exact counts, had zero failures/drops, and closed every client. Connection retries and ramps varied and remain visible in the artifact:

| Peer | Ramp seconds | Retries (samples 1–3) | Opens and cleanup per row | Plateau | Failures/drops |
|---|---|---|---|---:|---:|
| raw Bun | 24.306; 33.368; 33.355 | 0; 1; 33 | 2,500 SSE + 2,500 WSS; all closed | 60 s | 0 / 0 |
| Rossa | 33.326; 33.346; 33.362 | 12; 68; 183 | 2,500 SSE + 2,500 WSS; all closed | 60 s | 0 / 0 |

The [six-row artifact](results/2026-12-02/r06-06-owner-5000-mixed-realtime.json) binds to the [109-file manifest](results/2026-12-02/r06-06-owner-5000-mixed-realtime-source-manifest.json); see [T201](../../.ai/reports/T201.md) for commands, exact hashes and root checks. Server and generator resource metrics are separate; hostname is redacted. The child generator sets Bun’s HTTP fetch cap above its default 256 concurrent requests, as described in the [official Bun fetch documentation](https://bun.sh/docs/runtime/networking/fetch#simultaneous-connection-limit).

This is local target evidence, not production capacity. WSS has no app messages; SSE sends only comment heartbeats. Protocol split and ramp rate were assumed. Production HTTP mix, payload sizes, keep-alive, protocol/event mix, topology and peak duration remain unknown, so R06-06 stays open.


## Owner-specified 10,000 HTTP requests/second attempt

T208 ran 1 second warm-up at 1,000 RPS, 1-second ramp-up, 3-second 10,000 RPS plateau, 1-second ramp-down, three samples per peer and a strict 5 ms deadline. All six rows emitted complete results with zero HTTP response errors, but every measured row had late/dropped offers and the command exited 1. This is a short local diagnostic; do not treat near-target windows as a capacity pass.

| Peer/sample | Measured dropped | Warm-up drops | Peak plateau completed RPS range |
|---|---:|---:|---:|
| raw Bun 1 | 6,911 | 0 | 6,503–9,489 |
| raw Bun 2 | 46 | 65 | 9,971–10,004 |
| raw Bun 3 | 577 | 1 | 9,676–10,020 |
| Rossa 1 | 974 | 2 | 9,652–10,001 |
| Rossa 2 | 298 | 52 | 9,819–9,997 |
| Rossa 3 | 92 | 1 | 9,994–10,002 |

See the [raw attempt](results/2026-12-02/r06-06-owner-10000-http-rps-attempt.json), [109-file source manifest](results/2026-12-02/r06-06-owner-10000-http-rps-attempt-source-manifest.json), and [T208](../../.ai/reports/T208.md) for hashes, timing diagnostics and limitations. Large but variable scheduling stalls occurred; strict threshold was not changed. Route/payload and production duration/topology are unknown, so R06-06 remains open.
