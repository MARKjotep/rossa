# R06-07 HTTP profile attempt

Status: blocked before workload; no valid CPU/heap profile retained.

- Runtime: Bun 1.4.5, macOS arm64. Profiler flags are present in `bun --help`: CPU and heap profiling, output directories/names, and sampling intervals.
- Workload selected: existing `test/load/bun-http-policy-benchmark.ts`, Rossa framework branch. Routes are GET `/guards` (five no-op guards), POST `/validate?id=item-17&count=3` (JSON body plus query/payload validation and JSON response), GET `/error` (normalized error response), and GET `/asset` (4 KiB buffered response). The harness cycles four frameworks and three samples per route; each parent server uses a distinct Bun generator child at concurrency 8. All routes verify status/body/content type. This harness profiles the parent containing each server; generator CPU/heap are not profiled.
- Requested profile settings: CPU sampling interval 1,000 µs; heap sampling interval 262,144 bytes. Both profilers were enabled on the benchmark parent.
- Bounded run settings: 500 warmup requests and 1,500 measured requests per sample, 3 samples, concurrency 8.
- Checkout base: `3a1cbb037d894096a19624f034a5bf38589ed285`; working tree was already dirty. `src/` aggregate SHA-256 at attempt start: `6f03540ce390b432f3eb78ca7137906504f3d421d730f2da7b2a0e0c70cb5f68` (computed from sorted per-file SHA-256 records). Benchmark SHA-256: `c57bd8de4c59adecf73432ce94cadd64053b45f40d06ff100ce026b0d8f9657c`; generator SHA-256: `eb9274d5812cdf67c0092748567e13b2034a07204a3f677d50247538d4709ddc`; root lock SHA-256: `4361c95280d9a6feb2e40d50a705142bcbfdd8b6190cc514eabfbf9ecee1ffeb`; benchmark lock SHA-256: `b36d2a94d197988638bb0c9252cc8865a8f873863d9b4161167141b51d17c77d`.

Attempt command:

```sh
BENCH_DEPS_DIR=test/load/bench-deps/bun BENCH_HTTP_WARMUP_REQUESTS=500 BENCH_HTTP_SAMPLE_REQUESTS=1500 BENCH_HTTP_SAMPLES=3 BENCH_HTTP_CONCURRENCY=8 bun --cpu-prof --cpu-prof-name=r06-07-http.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-profile --cpu-prof-interval=1000 --heap-prof --heap-prof-name=r06-07-http.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-profile --heap-prof-interval=262144 run test/load/bun-http-policy-benchmark.ts
```

The harness failed before binding its first loopback listener: `listen 127.0.0.1:0` returned `EPERM` from `test/helpers.ts:getFreePort`. Bun emitted profile files on exit, but they contained no representative server workload and were removed to avoid retaining misleading artifacts. No hot-path or allocation conclusion can be drawn. A rerun requires an environment that permits local loopback sockets.
