# Rossa v0.2.0 release checklist

**Status: GO; publication authorization pending.** This checklist records
technical acceptance for the planned `rossa@0.2.0` package. A 🟢 evidence bullet
marks a completed check within its recorded scope. The default-branch candidate
and owner go decision passed; a tag or publication still requires separate
authorization. Local evidence is indexed in the repository workspace at
`.ai/archive/rossa-v0.2-roadmap/README.md`. Report references below use names
relative to its `final-release/` directory.

The archived `final-release/ROADMAP-INVENTORY.md` records the 153 items in
this release and their evidence. The gates below add package and release
controls to that inventory. The [Rossa capability guide](roadmap-v0.2.md)
records current framework behavior and acceptance guidelines.

## Candidate and same-revision qualification

- [x] Freeze the candidate source revision. The exact Git SHA is recorded in
  the `build-info.json` sidecar generated alongside the packed archive; verify
  the archive SHA-256 using its adjacent `.sha256` file. The external freeze
  report (`reports/T479.md`) binds those values and records qualification
  evidence without making the package checksum self-referential.

- [x] Link the evidence inventory for all 153 roadmap rows to the frozen
  candidate SHA and tarball SHA-256. Reconcile each unchecked or yellow row
  with passing evidence, an open requirement, or an explicit owner-approved
  exception permitted by the roadmap. Record the remaining requirements and
  review links.

    - 🟢 All 153 roadmap rows have evidence; none are unchecked and 23 remain
      yellow/partial with limits recorded. The source SHA and archive digest
      associated with this inventory are recorded in `reports/T479.md`.
- [x] On that exact SHA, reconcile `package.json`, the public API snapshot,
  README, changelog, examples, and production-support claims. Do not claim an
  unqualified capability; if any in-scope item fails, hold the entire release.

    - 🟢 Packed package smoke verified runtime exports, declarations, generated
      client, package documentation and links on the frozen archive. API
      comparison and T478's support-claim review are recorded in `reports/T479.md`.

- [x] Run the agreed core correctness suite and required TypeScript, build,
  declaration, and contract checks on the exact candidate. Record commands,
  results, and evidence in the external freeze report (`reports/T479.md`).

    - 🟢 On implementation source `b0fc9871948515d3f929d1b27697131e86e18677`,
      `REDIS_URL=redis://127.0.0.1:16389 bun test` passed 964 tests across
      158 files (24,039 assertions, zero failures),
      `bun run typecheck`, `bun run contracts:check`, build/package smoke with
      TypeScript 5.9.3, `bun audit` (53 packages, no vulnerabilities), and
      `git diff --check` all passed. The full-suite run is attributed to that
      implementation SHA; the exact frozen candidate's hosted test result and
      identity are recorded in `reports/T479.md`.

- [x] Pass the hosted Ubuntu 24.04 x64 and macOS 15 arm64 matrix on that same
  SHA, including frozen install, audit, typecheck, tests, build, packed
  consumers, advertised example smokes, and secret scanning. Record workflow
  run and job links.

    - 🟢 The exact-source push run recorded in `reports/T479.md` passed
      Ubuntu 24.04 x64 and macOS 15 arm64, including frozen install, audit,
      typecheck, tests, package build, TypeScript consumers, packed examples,
      MCP smoke and secret scanning. The report binds the run to the full source
      SHA and archive identity. Attestation was skipped because this is not a
      default-branch run. The [current PR head checks](https://github.com/MARKjotep/rossa/pull/2/checks)
      show supplemental validation; any pending PR job is recorded in T479.

## Security, package, and advertised behavior

- [x] Complete a current security and data-integrity severity review. Resolve
  every critical or high blocker and pass the selected dependency and secret
  checks. Record review and check evidence.

    - 🟢 T478's bounded source review found no critical or high issue in its
      reviewed ingress, session, CLI and telemetry paths. `bun audit` passed
      for 53 packages. The exact-source push run recorded in T479 passed the
      hosted Gitleaks secret scan; the full-SHA allowlist is restricted to the RFC 6455
      sample value in its historical commit and release-smoke path. This scoped
      review is not a general third-party audit.

- [x] Install the packed candidate into clean consumer fixtures and verify the
  public API with TypeScript 5.9.3 and 7.0.2 using the same archive on each
  runner. Use the retained release archive for final acceptance and record its
  SHA-256. Run every advertised executable example against the archive, with
  a named runnable host or integration fixture for reference components.
  Record candidate package resolution and the runtime result for each
  inventory entry. Include API, validation, SQLite persistence and shutdown
  parity for the matched Rossa and Hono notes apps.

    - 🟢 The source-bound archive's SHA-256, build metadata, and exact source
      identity are recorded in `reports/T479.md`. That same archive passed
      clean TypeScript 5.9.3 and 7.0.2 consumers against identical bytes. All 15
      packed entrypoints/runtime fixtures, official-client MCP smoke, matched
      practical Rossa/Hono smoke, telemetry behavior smoke, API comparison,
      and two-artifact rollback passed against that archive. The strengthened
      inventory checked package resolution, server routes, SQLite retry, SSE,
      WSS authorization, and MCP health. T487 verified shared HTTP/MCP
      correlation IDs. T474's live parity and SIGTERM tests passed (2 tests,
      14 assertions). The exact-source push matrix and candidate identity are
      recorded in `reports/T479.md`; retained default-branch artifact
      verification remains open.

- [x] Document intentional changes and migration steps from published
  `rossa@0.1.7`, including the session adapter and signing-secret changes.
  Review [`session-auth.md`](session-auth.md), the
  [`CHANGELOG.md`](../CHANGELOG.md), and the
  [compatibility policy](versioning-and-compatibility.md).

    - 🟢 T478 documented and reviewed intentional changes and migration steps
      from the published baseline. See the [0.2.0 release notes](release-notes-0.2.0.md)
      and T478 evidence (`reports/T478.md`). Exact-source hosted validation
      is linked from `reports/T479.md`; retained default-branch artifact
      verification remains open.

- [x] Compare the packed v0.2.0 public API and documented behavior directly
  with the published `rossa@0.1.7` artifact; record intentional removals,
  additions, and migration examples. Do not claim a 1.0 compatibility
  guarantee. Keep the exact published 0.2.0 artifact as the baseline for later
  0.2.x comparisons. T478 baseline registry integrity is
  `sha512-tAqqmxQq8ZWj3M90VsvJA8ioDe+t0x76blUU0w+cXntJVHTGTIcTe8PtcEtSkNVv6Ni7HO6qqaOtkZxaNkrbNQ==`
  (archive SHA-256 `7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`).
  Repeat on the final candidate with
  `npm view rossa@0.1.7 dist.integrity --json`, `npm pack rossa@0.1.7 --ignore-scripts --pack-destination "$ROSSA_RELEASE_TMP"`,
  and `bun run scripts/release/compare-0.1.7.ts "$ROSSA_RELEASE_TMP/rossa-0.1.7.tgz" "$ROSSA_PACKAGE_TARBALL"`.

    - 🟢 The exact frozen archive recorded in `reports/T479.md` was
      compared the candidate against the verified published baseline archive
      (SHA-256
      `7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`)
      using the exact frozen archive. The packed root exports are 184 prior and
      282 candidate, with 98 additions and zero removals; the session
      constructor/storage change is documented. The exact-archive comparison
      and output are recorded in `reports/T479.md`; see `reports/T484.md`
      for the inventory comparison.

- [x] For Redis rate limits, shared WSS (R14-05), and shared session/revocation
  (R14-06), pass live and separate-process fault tests (R14-08). Record
  distinct worker PIDs, outage and recovery behavior, process termination and
  cleanup, and the exact scope of the native-client lost-reply, explicit retry
  and reconnect probes. Link Redis version, commands, and passing hosted
  Redis, OS and packed-package results for the same SHA.

    - 🟢 T469/T481/T501 passed locally, and the exact-source push run linked
      from `reports/T479.md` passed the Redis integration and process gates.
      Its full source SHA and archive binding are recorded there. The local Redis
      8.12.0 suite passed 4 process tests and 49 nested contract tests with zero
      skips. T481 verified distinct worker PIDs, fail-closed outage behavior,
      same-client reconnect, and a native `INCR` whose first reply was lost
      with automatic reconnect disabled. The probe verified the applied write
      and subsequent explicit retry. T501 synchronizes the WSS broadcast on
      both process IDs in shared presence and passed twice locally; see
      `reports/T501.md` and `reports/T500.md`. The current PR head's
      exact Redis checks are also visible in the [PR checks](https://github.com/MARKjotep/rossa/pull/2/checks).

- [x] Verify lifecycle, limits, cleanup, failure recovery, and protocol behavior
  for each roadmap capability. Link evidence for routing and guard ordering
  and failures, overload recovery, graceful and forced shutdown, WSS
  slow-reader backpressure and churn, SSE framing and cancellation, and the
  supported MCP transport, authorization, isolation and cancellation paths.
  Review proxy, rolling replacement and runbook guidance against the tested
  deployment scope.

    - 🟢 T475 passed the live routing and shutdown test (1 test, 10 assertions)
      and observed real loopback WSS backpressure from a non-reading peer.
      The routing, lifecycle, real-time and MCP matrix passed 403 tests, with
      four optional Redis skips that later passed with live Redis. T477 passed
      the packed MCP tool flow with the official client. Proxy and production
      capacity qualification remain outside these results.
    - 🟢 T509 reconciled the production-support guidance with managed HTTP/SSE/WSS
      lifecycle, SSE disconnect/framing, WSS slow-reader, proxy-identity, and
      Redis process evidence. The [support guide](production-support.md) now
      links the verified repository tests and requires host-specific validation
      for proxy health probes and rolling replacement. These deployment paths
      remain explicitly host-specific and are not represented as tested. Details:
      `reports/T509.md`.
    - 🟢 T475's live routing test and lifecycle/protocol matrix cover guard
      ordering and rejection, listener closure, overload recovery, graceful and
      forced drain, SSE framing/cancellation, WSS cleanup/churn/backpressure,
      and MCP transport/auth/isolation/cancellation. T469/T481/T501 cover
      Redis-backed process failure and cleanup. T509 reviewed proxy, rolling
      replacement, readiness and runbook statements against those tested
      boundaries; no proxy deployment, trusted-forwarded identity, aggregate
      capacity or zero-downtime rollout is claimed. The exact-source push
      recorded in `reports/T479.md` passed the full Ubuntu/macOS test matrix,
      Redis integration/process gates, packed examples and official MCP smoke.
      Evidence map and limits: `reports/T511.md`.

- [x] Complete the [benchmark qualification](benchmarks.md#candidate-identity-and-release-qualification)
  with separately scored core and guarded HTTP, the matched SQLite-backed
  notes apps, SQLite repository workloads at documented durability settings,
  SSE/WSS, MCP, telemetry disabled and enabled, and the separate Next.js/Node
  group. Record commands, candidate and workload hashes, profiling evidence
  and T016 variability decisions. Preserve the local 5,000 mixed-connection
  result with its assumed split and record the failed strict 10,000 HTTP RPS
  attempts. Base comparative and capacity claims on reproducible qualified
  evidence.

    - 🟢 The exact 8c2dab1 package archive (`f0a53ef7c44c7025f32290214841b5e2744a97299ba2e2cc2ddb2a487236d7f5`, runtime `9ab64c4be4cdccf6374147a1c88fcc49edde4ecb108a7f87c707765bf170f768`) completed two fixed-JSON sessions (50 trials) and a five-round shared-client matrix (90 rows), all with zero request errors. Rossa measured 39,004/39,174 RPS in fixed-JSON sessions and shared medians of 36,310 plain-text, 36,389 fixed-JSON and 36,271 dynamic-JSON RPS. Seventeen of 18 shared rows meet T016 variability limits; Elysia fixed-JSON remains unscored at 53.09% p99 CV after five rounds. All rows, hashes, host checks, commands and decisions are in [`benchmarks-v0.2.0-qualification.json`](benchmarks-v0.2.0-qualification.json) and [`benchmarks.md`](benchmarks.md).
    - 🟢 The exact-archive guarded HTTP/SQLite notes comparison completed three alternating-order 50,000-request samples per peer with zero errors and verified keep-alive. Rossa measured 20,316.55 RPS / 0.816 ms p95; Hono 32,775.16 RPS / 0.333 ms p95. Both meet T016 variability thresholds; the gap is disclosed. Exact SQLite repository and raw-SQL runs used WAL, NORMAL durability, 250 ms busy timeout and foreign keys, but both remain unscored after six samples because variability stayed above T016 limits. Exact-candidate SSE/WSS and MCP runs are retained; WSS echo and raw-Bun broadcast latency rows remain unscored after six samples, as do MCP p99 rows. The exact candidate archive/runtime, per-run fixture/config/runner/lock hashes, full trials and unscored reasons are recorded in the qualification JSON. Telemetry is carried forward from archive `6d09317a…` only on matching runtime, root lock, harness, fixture and configuration hashes; its enabled result is 3.52% below disabled, within the 10% threshold.
    - 🟢 Profiling evidence and limitations are retained in R06 roadmap rows 115–117 and local report T433; the short CPU profiles are exploratory and startup-contaminated, not numeric candidate claims. Per-request CPU/RSS measurements are included with qualified runs. T201 records the local 5,000 mixed-connection result under its assumed 2,500/2,500 split; T217 records failed strict 10,000 HTTP RPS attempts and their errors. These remain local workload evidence, not production capacity guarantees.
    - 🟢 Local reviews V112 and V113 confirm the six-sample T016 disposition: WSS echo for both peers and raw-Bun broadcast remain unscored for latency variability; Rossa broadcast and SSE meet the stated limits. The review evidence is in the local `verification/` and `reports/` records. No capacity claim follows.

## Observability and developer tooling

- [x] Verify structured HTTP and MCP events, stable error identification,
  trusted correlation and trace context, bounded metrics and sink delivery,
  and redacted route, guard and plugin diagnostics. Link contract tests, the
  disabled-overhead result and the documented OpenTelemetry evaluation.

    - 🟢 T470–T472 passed focused event, correlation, diagnostics, and metric
      tests. T471 verified redaction and plugin lifecycle snapshots. T472
      documented the OpenTelemetry mapping and exporter decision.
      [Observability](observability.md) · [Diagnostics](diagnostics.md)
    - 🟢 The frozen archive passed the telemetry behavior smoke in both modes (256
      requests each; response body hashes matched). Enabled mode accepted all
      280 events including warm-up, with zero drops. The archive digest is in
      `reports/T479.md`. This smoke verifies parity and delivery; timed
      overhead evidence is recorded below.
    - 🟢 On archive SHA-256
      `6d09317a9a9db51c8fc3e547f5d87f4474dae589af454e7f4f06689b3a0bc839`,
      three 100,000-request trials per mode completed with matching body hashes,
      zero request failures, 64 reused sockets, and zero dropped events. The
      enabled sink accepted all 105,000 events per trial including warm-up.
      Median throughput was 39,485 RPS disabled and 38,096 enabled (3.5%
      lower, within the 10% threshold). Timed results and workload hashes are
      in [`benchmarks-v0.2.0-qualification.json`](benchmarks-v0.2.0-qualification.json).

- [x] Verify the installed CLI on both supported OSes, including generated
  controllers, resources and tests, route listing, contracts and diagnostics.
  Record the explicit-registration decision and verify the documented
  Bun `--watch` restart and startup cleanup behavior at its supported scope.

    - 🟢 T473 passed the local packed CLI commands, both generated tests, and
      TypeScript 5.9.3 compilation of the generated files. The explicit
      registration decision is recorded in the [CLI guide](cli.md#discovery-decision).
    - 🟢 Exact-SHA push run
      [`47129310821`](https://github.com/MARKjotep/rossa/actions/runs/47129310821)
      and PR run
      [`47129329130`](https://github.com/MARKjotep/rossa/actions/runs/47129329130)
      passed the packed CLI consumer and watch smoke on Ubuntu 24.04 x64 and
      macOS 15 arm64 for source `a79a34052059b020601109eba4cf2ae96243977f`.
      The smoke observed `v1` → `v2` restart on the same port, old-listener
      release, SIGTERM delivery during reload, and async disposer completion
      on Ctrl-C. Reload does not qualify async cleanup. Scope and limits are
      documented in the [CLI guide](cli.md#development-watch-mode); current PR
      head results remain visible from the [PR checks](https://github.com/MARKjotep/rossa/pull/2/checks).

## Release controls

- [x] Prepare and review versioned 0.2.0 release notes, migration guidance,
  [`SECURITY.md`](../SECURITY.md), and the
  [production-support guide](production-support.md), including explicit
  support boundaries. Verify the repository contribution guide, issue
  templates and vulnerability disclosure links.

    - 🟢 T478 prepared the [versioned release notes](release-notes-0.2.0.md),
      migration guidance, and security and production-support updates. The
      exact packed candidate passed link and documentation checks. Root
      inspected `CONTRIBUTING.md`, all issue templates, and the private
      vulnerability-reporting link in `SECURITY.md`; the repository's private
      disclosure route and public-issue guidance are consistent.

- [x] Using the exact candidate artifact, verify rollback to the prior package
  and session/data migration behavior. Rehearse with the retained `0.2.0`
  tarball and the verified published `0.1.7` tarball in isolated consumers.
  Record package digests, writer fencing, re-authentication, stale-session
  rejection, and SQLite restore and integrity results. T478's source-level
  rehearsal (`bun test test/fixtures/release-migration/rollback-rehearsal.test.ts`)
  supplies the initial namespace and data-preservation cases. Use a disposable
  library-consumer fixture for the artifact rehearsal.

    - 🟢 The closure retry passed the SQLite source rehearsal (1 test,
      15 assertions). T478 exercised writer fencing, re-authentication, stale
      session rejection and application-data preservation. Package-level
      rehearsal evidence follows below.
    - 🟢 T485 exercised `0.1.7` and the frozen `0.2.0` archive in isolated
      consumers (20 checks passed), including writer fencing, stale
      session rejection after upgrade and rollback, reauthentication,
      `VACUUM INTO` backup/restore, application-data preservation and SQLite
      integrity. Prior archive SHA-256:
      `7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`;
      The frozen candidate digest is recorded in `reports/T479.md`. See
      `reports/T479.md` and `reports/T485.md`.

- [x] On the default branch, verify the retained exact package artifact,
  SHA-256 digest, source/workflow metadata, and signed provenance/attestation.
  Record artifact and verification links in the local T480 evidence record.

    - 🟢 The default-branch [validation and attestation run](https://github.com/MARKjotep/rossa/actions/runs/47244881051), attempt 2, passed Ubuntu 24.04 x64, macOS 15 arm64, Redis integration, and Redis process-fault gates, then retained artifact `rossa-a679f990ee10f025df0ea8c1d54296525a2df3f3-ubuntu-24.04-x64`. Archive SHA-256 is `896dbbd87fa62f92acd9dd7debdab4d41cd624ce3a1b199f811b7d59b25d8d5b`; its checksum sidecar matched. `build-info.json` records repository `MARKjotep/rossa`, source revision `a679f990ee10f025df0ea8c1d54296525a2df3f3`, workflow run `47244881051` attempt 2, Bun 1.4.5 and Linux x64. `gh attestation verify` passed with the expected repository, signer workflow and source digest; verified provenance subject digest, workflow, ref `main`, source digest and run attempt all match. Full command output and exact-artifact results are in the local T480 evidence record.
- [x] Obtain a fresh independent final review of the exact candidate and a
  recorded explicit go/no-go. PR #2 was marked ready and merged under the
  owner's earlier integration authorization. The release go/no-go is recorded
  against the exact source and artifact; it does not authorize a tag or
  publication.

    - 🟢 Independent review V114 passed; its medium traceability finding was
      resolved on focused follow-up, with no critical or high findings. The owner
      recorded **Go** against source SHA
      `a679f990ee10f025df0ea8c1d54296525a2df3f3` and retained archive SHA-256
      `896dbbd87fa62f92acd9dd7debdab4d41cd624ce3a1b199f811b7d59b25d8d5b`.
      This decision does not authorize a tag or publication.

Items the owner defers under the time cap remain required v0.2.0 roadmap gates
and must appear in the pending roadmap copy. If an item cannot meet its
acceptance criteria, defer the release until it does; do not remove it from
scope or make an unsupported claim to bypass its gate.
