# Package-bound practical HTTP fixtures

Run from the repository root with Bun 1.4.5. The runner extracts the supplied
Rossa archive into a disposable directory and starts both that package and the
pinned Hono peer against independent temporary SQLite files. It does not import
the checkout's Rossa source into either server process.

## Reduced parity smoke

```sh
bun run scripts/bench/practical/run.ts \
  --archive /path/to/rossa-0.2.0.tgz \
  --output /private/tmp/rossa-practical-smoke \
  --smoke
```

Smoke sends 48 measured requests per implementation after checking the guarded
JSON success and rejection paths, deterministic seeded notes query, normalized
note write, and persisted read. It checks status and JSON bodies, zero failures,
and observed keep-alive reuse. These rows are parity evidence only: smoke RPS
and latency are not timing claims.

## Full local diagnostic invocation

```sh
bun run scripts/bench/practical/run.ts \
  --archive /path/to/rossa-0.2.0.tgz \
  --output /private/tmp/rossa-practical-session-1
```

Set `PRACTICAL_FIRST_IMPLEMENTATION=hono` to run Hono before Rossa. Alternate
the first implementation across repeated sessions to reduce fixed-order bias;
the selected order is recorded in the run manifest.

The full mode warms each server with 1,000 requests, then runs 50,000 requests
at concurrency 8, alternating the guarded validated JSON POST and seeded
SQLite notes query. It starts and stops Rossa and Hono sequentially. Each
implementation uses a fresh disposable database. SQLite uses
`journal_mode=DELETE`, `synchronous=FULL`, and foreign keys enabled. The fixture
seeds 16 rows, performs one normalized note insert, then queries the resulting
17 rows during the request batch.

The output contains `run-manifest.json` (candidate archive and executable
hashes, configuration and fixture hashes, lockfile and peer manifest hashes,
tool versions, host identity), `practical-config.json`, `results.json`, and raw
failure details if a run stops. Results include requests, latency percentiles,
wall-time RPS, failures/drops/unfinished counts, server CPU/RSS deltas, and
connection-reuse evidence. The Hono fixture has its own committed `bun.lock`
under `examples/stack-comparison/hono/`; the runner records the peer manifest
and lockfile hashes alongside the root and Rossa fixture lock hashes.

These runs are local diagnostics and emit `scored: false`. Do not use one run
as a release performance claim. T479/T480 must select the frozen candidate,
run sessions serially on the approved host, alternate the first implementation,
collect at least three samples, apply the release plan's CV and delta gates,
and retain persistently noisy rows as unscored. This fixture covers practical
HTTP and SQLite only; it makes no telemetry-enabled/disabled comparison.
