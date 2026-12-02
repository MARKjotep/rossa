# T223 direct HTTP profile reproducibility bundle

- Runtime: Bun 1.4.5; macOS arm64.
- Runner: byte-for-byte copy of T221's `profile-runner.ts`; `cmp` passed. Runner SHA-256 is in `output-files.sha256`.
- Source fingerprint: `source-files.sha256` contains sorted SHA-256 records for all 98 `src/**/*.ts` files. Its SHA-256 is `7f57879c17a74097c6424754a516c149a852bb0bb6d816852c4ecd5706c09802`. The measured tree was dirty on base commit `3a1cbb037d894096a19624f034a5bf38589ed285`; the full file-level list is retained.
- Each case runs 500 warmup then 3,000 measured serial `Rossa.test(Request)` requests and asserts status 200 plus exact body for every iteration. `json-route` covers dynamic route/context/query and JSON response. `buffered-validation` covers the `responseSchema` guard on a buffered JSON response. No listener, network, or external generator is used.
- Both Bun commands exited 0. Exact stdout is retained in `stdout-json-route.txt` and `stdout-buffered-validation.txt`; stderr and numeric exit status are retained alongside each. Each stdout JSON reports 3,000 measured requests and the expected status/body; any failed assertion would abort the runner and yield nonzero exit.
- `output-files.sha256` records hashes for every captured payload file: copied runner, source list, both stdout/stderr/status triplets and all six CPU/heap outputs. It excludes this manifest and the checksum list itself. CPU JSON profiles parse as 114 nodes/32 samples (`json-route`) and 124 nodes/38 samples (`buffered-validation`). CPU markdown and heap markdown are readable.

## Exact commands

```sh
bun --cpu-prof --cpu-prof-md --cpu-prof-name=json-route.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --cpu-prof-interval=1000 --heap-prof-md --heap-prof-name=json-route.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --heap-prof-interval=262144 run test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts json-route
bun --cpu-prof --cpu-prof-md --cpu-prof-name=buffered-validation.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --cpu-prof-interval=1000 --heap-prof-md --heap-prof-name=buffered-validation.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --heap-prof-interval=262144 run test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts buffered-validation
```

This bundle fixes the missing captured output/status and complete per-file source list noted by V046. The profiles remain short diagnostic samples that include process/module startup. Heap markdown describes retained heap at process exit, not per-request allocation attribution. The test pipeline does not exercise HTTP parsing, listener/socket work, production traffic or capacity. T219 remains the record of the denied listener profile attempt; T221 artifacts and report are untouched.

## Capture procedure

The two Bun processes were invoked directly as shell child commands in the following inline shell block (not launched by a parent benchmark or capture program). Shell redirection wrote stdout and stderr byte-for-byte to separate files. Immediately after each command, the shell saved `$?` as a decimal status file; a nonzero result would have stopped the block with that same status. This matches the retained `stdout-*`, `stderr-*`, and `exit-status-*` files.

```sh
bun --cpu-prof --cpu-prof-md --cpu-prof-name=json-route.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --cpu-prof-interval=1000 --heap-prof-md --heap-prof-name=json-route.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --heap-prof-interval=262144 run test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts json-route > test/load/results/2026-12-02/r06-07-http-direct-profile-repro/stdout-json-route.txt 2> test/load/results/2026-12-02/r06-07-http-direct-profile-repro/stderr-json-route.txt
json_route_status=$?
printf '%s\n' "$json_route_status" > test/load/results/2026-12-02/r06-07-http-direct-profile-repro/exit-status-json-route.txt
if [ "$json_route_status" -ne 0 ]; then exit "$json_route_status"; fi
bun --cpu-prof --cpu-prof-md --cpu-prof-name=buffered-validation.cpu --cpu-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --cpu-prof-interval=1000 --heap-prof-md --heap-prof-name=buffered-validation.heap --heap-prof-dir=test/load/results/2026-12-02/r06-07-http-direct-profile-repro --heap-prof-interval=262144 run test/load/results/2026-12-02/r06-07-http-direct-profile-repro/profile-runner.ts buffered-validation > test/load/results/2026-12-02/r06-07-http-direct-profile-repro/stdout-buffered-validation.txt 2> test/load/results/2026-12-02/r06-07-http-direct-profile-repro/stderr-buffered-validation.txt
buffered_validation_status=$?
printf '%s\n' "$buffered_validation_status" > test/load/results/2026-12-02/r06-07-http-direct-profile-repro/exit-status-buffered-validation.txt
exit "$buffered_validation_status"
```

`output-files.sha256` intentionally covers the 14 payload files and excludes `manifest.md` and itself. Hashing either metadata file into that same list would make the checksum list self-referential; the manifest hash can be computed separately after edits.
