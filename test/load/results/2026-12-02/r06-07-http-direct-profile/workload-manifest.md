# R06-07 direct HTTP pipeline profiles

Status: captured and readable; exploratory in-process profiles.

- Runtime: Bun 1.4.5, macOS arm64. `bun --help` reports `--cpu-prof-md` and `--heap-prof-md`.
- Public path: `Rossa.test(new Request(...))`; no listener, network, subprocess or external generator. The direct path exercises the framework request pipeline but skips Bun's HTTP parser, sockets, server adapter and real transport behavior.
- Shared setup: Rossa `Encoding: "none"`, three no-op global guards, request concurrency 1. Each case runs 500 warmup then 3,000 measured requests. Every request asserts status 200 and exact JSON response text; a thrown assertion aborts the process.
- `json-route`: GET `/profile/items/item-7?q=blue`; route params/query context construction and `res.json` serialization. Successful run: 3,000 requests, 13.754 ms measured wall time, 27.927 ms process CPU, RSS 34.91→43.20 MiB.
- `buffered-validation`: GET `/profile/validated`; controller `responseSchema` guard validates the buffered JSON response against `z.object({ id, q, active })`; successful run: 3,000 requests, 32.083 ms measured wall time, 54.838 ms process CPU, RSS 37.48→50.69 MiB. CPU profile contains `readBounded`, `responseSchema`, `processRouter`, context and `runGlobalPipeline` frames.
- Profile options: CPU interval 1,000 µs; heap sample interval 262,144 bytes. Each command writes the raw CPU `.cpuprofile`, CPU markdown and Bun heap markdown. Heap markdown is an exit-time retained-heap snapshot, not an allocation-rate/attribution profile.
- Source state: Git base `3a1cbb037d894096a19624f034a5bf38589ed285`; worktree was already dirty. Sorted `src/` per-file SHA-256 aggregate at capture: `6f03540ce390b432f3eb78ca7137906504f3d421d730f2da7b2a0e0c70cb5f68`. Runner SHA-256: `f6c371a249cedd06605677621e0fa6c94f8c33b0f710dfd58b7d16ed6ed7d93e`.

Exact profile commands (run once per case):

```sh
bun --cpu-prof --cpu-prof-md --cpu-prof-name=json-route.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile --cpu-prof-interval=1000 --heap-prof-md --heap-prof-name=json-route.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile --heap-prof-interval=262144 run test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts json-route
bun --cpu-prof --cpu-prof-md --cpu-prof-name=buffered-validation.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile --cpu-prof-interval=1000 --heap-prof-md --heap-prof-name=buffered-validation.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile --heap-prof-interval=262144 run test/load/results/2026-12-02/r06-07-http-direct-profile/profile-runner.ts buffered-validation
```

Bun emitted readable CPU profile JSON and markdown, and heap profile markdown for both runs. Sampling starts with process startup and module initialization: the short profiles include dependency/startup noise and are not statistically valid comparisons. Bun's heap markdown reports retained objects in an exit snapshot and cannot establish which route allocated them or quantify per-request churn. These results do not establish listener, production traffic, capacity or regression behavior. T219's blocked listener profile report remains unchanged.
