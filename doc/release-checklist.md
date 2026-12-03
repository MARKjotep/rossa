# Rossa v0.2.0 release checklist

**Status: OPEN.** This checklist is the acceptance gate for the planned
`rossa@0.2.0` package. A 🟢 evidence bullet marks a completed check within its
recorded scope. Top-level gates require evidence for the frozen release
candidate. The release remains on hold until every required gate passes and an
explicit go/no-go approves publication. Local report references are available
in the repository workspace under `.ai/reports/`.

Every item in the [v0.2.0 engineering roadmap](roadmap-v0.2.md) is part of this
release. All 153 roadmap items must be checked with current acceptance evidence
for the final candidate; none are deferred to a later release. The gates below
add package-specific and release-control evidence to that item-by-item work.

## Candidate and same-revision qualification

- [ ] Freeze the candidate source revision and record its full Git SHA here:
  `TBD — exact candidate SHA`

    - **Recorded evidence.** The [pushed draft](https://github.com/MARKjotep/rossa/pull/2)
    baseline is `ca1b3a19dc2c6d15f00028e87ba4875513c54918` (T468). The
    post-review workspace QA checkpoint v6 has SHA-256
    `f85393c54b177e109d018aa1496415cc69af04ad73d98a4be1ca6fa484ed2bbf`.
      Its [benchmark manifest data](benchmarks-v0.2.0-final.json) records the
      Git base and runtime hash. The local build metadata has no source
      revision. V6 includes T487/T488 corrections and passed the refreshed
      local gates recorded below. Build metadata has no source revision; the
      final freeze is pending.

- [ ] Link the evidence inventory for all 153 roadmap rows to the frozen
  candidate SHA and tarball SHA-256. Reconcile each unchecked or yellow row
  with passing evidence, an open requirement, or an explicit owner-approved
  exception permitted by the roadmap. Record the remaining requirements and
  review links.

    - 🟢 T484 and the release-closure reconciliation now provide evidence for
      all 153 roadmap rows: none remain unchecked, and 23 rows are explicitly
      yellow/partial with their limits recorded. Bind this inventory to the
      frozen source SHA and retained artifact digest before accepting this
      gate. The current QA archive digest is recorded in the execution state.
- [ ] On that exact SHA, reconcile `package.json`, the public API snapshot,
  README, changelog, examples, and production-support claims. Do not claim an
  unqualified capability; if any in-scope item fails, hold the entire release.

    - 🟢 T477 verified packed runtime exports, declarations, generated client,
      and package documentation links. T478 reviewed the compatibility and
      support claims. Reconcile the full set on the frozen revision.

- [ ] Run the agreed core correctness suite and required TypeScript, build,
  declaration, and contract checks on the exact candidate. Record commands,
  results, and evidence links: `TBD`.

    - 🟢 T468 passed 939 tests with live Redis, zero failures and zero skips,
      plus typecheck, contracts and packed JS/declaration parity on the pushed
      draft. The later closure retry also passed local typecheck and contracts.
    - 🟢 Root reran the complete current-tree suite with disposable Redis:
      `REDIS_URL=redis://127.0.0.1:16389 bun test` — 964 tests across 158 files,
      24,038 assertions, zero failures, exit 0. `bun run typecheck`,
      `bun run contracts:check`, and `git diff --check` also pass. These are
      pre-freeze local results; repeat and bind them to the frozen SHA.

- [ ] Pass the hosted Ubuntu 24.04 x64 and macOS 15 arm64 matrix on that same
  SHA, including frozen install, audit, typecheck, tests, build, packed
  consumers, advertised example smokes, and secret scanning. Record workflow
  run and job links: `TBD`.

    - 🟢 Ubuntu, macOS and Redis passed on the T468 draft SHA. The expanded
      workflow still needs a frozen-SHA run.
      [Push run](https://github.com/MARKjotep/rossa/actions/runs/47059585828) ·
      [PR run](https://github.com/MARKjotep/rossa/actions/runs/47059596666)

## Security, package, and advertised behavior

- [ ] Complete a current security and data-integrity severity review. Resolve
  every critical or high blocker and pass the selected dependency and secret
  checks. Record review and check evidence: `TBD`.

    - 🟢 T478's bounded source review found no critical or high issue in its
      reviewed ingress, session, CLI and telemetry paths. `bun audit` passed
      for 53 packages. The final severity review and hosted scan remain open.
    - 🟢 Root reran `bun audit` against the current lockfile after package
      reconciliation — PASS, 53 packages, no vulnerabilities. The candidate
      still needs exact-SHA secret scanning and fresh independent severity
      review.

- [ ] Install the packed candidate into clean consumer fixtures and verify the
  public API with TypeScript 5.9.3 and 7.0.2 using the same archive on each
  runner. Use the retained release archive for final acceptance and record its
  SHA-256. Run every advertised executable example against the archive, with
  a named runnable host or integration fixture for reference components.
  Record candidate package resolution and the runtime result for each
  inventory entry. Include API, validation, SQLite persistence and shutdown
  parity for the matched Rossa and Hono notes apps.

    - 🟢 Root built QA archive v6 and passed clean TypeScript 5.9.3 and 7.0.2
      consumers against the same bytes, SHA-256
      `f85393c54b177e109d018aa1496415cc69af04ad73d98a4be1ca6fa484ed2bbf`.
      All 15 packed entrypoints/runtime fixtures, the official-client MCP
      smoke, matched practical Rossa/Hono smoke, telemetry smoke, API
      comparison and two-artifact rollback passed on v6. The strengthened
      packed inventory also executed all 15 entries against v6, checking
      package resolution, server routes, SQLite retry, SSE, WSS authorization,
      and MCP health. T487 verified shared HTTP/MCP correlation IDs. T474's live parity
      and SIGTERM tests passed (2 tests, 14 assertions). The archive has no
      source revision metadata; hosted same-SHA qualification and retained
      default-branch artifact verification remain open.

- [x] Document intentional changes and migration steps from published
  `rossa@0.1.7`, including the session adapter and signing-secret changes.
  Review [`session-auth.md`](session-auth.md), the
  [`CHANGELOG.md`](../CHANGELOG.md), and the
  [compatibility policy](versioning-and-compatibility.md).

    - 🟢 T478 documented and reviewed intentional changes and migration steps
      from the published baseline. See the [0.2.0 release notes](release-notes-0.2.0.md)
      and T478 evidence (`.ai/reports/T478.md`). Same-SHA hosted and retained-
      artifact checks remain open.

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

    - 🟢 T484 compared the verified published baseline archive (SHA-256
      `7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`)
      directly with the supplied 0.2.0 QA archive v6 (SHA-256
      `f85393c54b177e109d018aa1496415cc69af04ad73d98a4be1ca6fa484ed2bbf`).
      The packed root exports are 184 prior and 282 candidate, with 98 additions
      and zero removals; the session constructor/storage change is documented.
      Root repeated this comparison on v6 with the same counts. See T484
      evidence (`.ai/reports/T484.md`). Final freeze and hosted qualification
      remain open.

- [ ] For Redis rate limits, shared WSS (R14-05), and shared session/revocation
  (R14-06), pass live and separate-process fault tests (R14-08). Record
  distinct worker PIDs, outage and recovery behavior, process termination and
  cleanup, and the exact scope of the native-client lost-reply, explicit retry
  and reconnect probes. Link Redis version, commands, and passing hosted
  Redis, OS and packed-package results for the same SHA.

    - 🟢 T469/T481 passed the local Redis 8.12.0 process suite (4 process tests
      and 49 nested contract tests, zero skips). T481 verified distinct worker
      PIDs, fail-closed outage behavior, same-client reconnect, and a native
      `INCR` whose first reply was lost with automatic reconnect disabled.
      The probe verified the applied write and the subsequent explicit retry.

- [ ] Verify lifecycle, limits, cleanup, failure recovery, and protocol behavior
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

- [ ] Complete the [benchmark qualification](benchmarks.md#candidate-identity-and-release-qualification)
  with separately scored core and guarded HTTP, the matched SQLite-backed
  notes apps, SQLite repository workloads at documented durability settings,
  SSE/WSS, MCP, telemetry disabled and enabled, and the separate Next.js/Node
  group. Record commands, candidate and workload hashes, profiling evidence
  and T016 variability decisions. Preserve the local 5,000 mixed-connection
  result with its assumed split and record the failed strict 10,000 HTTP RPS
  attempts. Base comparative and capacity claims on reproducible qualified
  evidence.

    - 🟢 The T476 retry completed two fixed-JSON sessions and the shared-client
      matrix on an earlier local QA tarball (140 trials total, zero request
      errors); noisy shared rows remain unscored. T482/T483 package-bound
      workload smokes now pass on v6, but do not provide timing scores. The v3
      continuation stopped mid fixed-JSON session 2 at the owner's request
      and is not scored. V4 has not been timed. Defer timing until it is the
      only remaining release work. [Per-trial results](benchmarks-v0.2.0-final.json)

## Observability and developer tooling

- [ ] Verify structured HTTP and MCP events, stable error identification,
  trusted correlation and trace context, bounded metrics and sink delivery,
  and redacted route, guard and plugin diagnostics. Link contract tests, the
  disabled-overhead result and the documented OpenTelemetry evaluation.

    - 🟢 T470–T472 passed focused event, correlation, diagnostics, and metric
      tests. T471 verified redaction and plugin lifecycle snapshots. T472
      documented the OpenTelemetry mapping and exporter decision.
      [Observability](observability.md) · [Diagnostics](diagnostics.md)
    - 🟢 T483 passed the local QA v6 telemetry smoke in both modes (256
      requests each; response body hashes matched). Enabled mode accepted all
      280 events including warm-up, with zero drops. Archive SHA-256:
      `f85393c54b177e109d018aa1496415cc69af04ad73d98a4be1ca6fa484ed2bbf`.
      This smoke is not timed qualification; overhead remains unscored.

- [ ] Verify the installed CLI on both supported OSes, including generated
  controllers, resources and tests, route listing, contracts and diagnostics.
  Record the explicit-registration decision and verify the documented
  Bun `--watch` restart and startup cleanup behavior at its supported scope.

    - 🟢 T473 passed the local packed CLI commands, both generated tests, and
      TypeScript 5.9.3 compilation of the generated files. The explicit
      registration decision is recorded in the [CLI guide](cli.md#discovery-decision).
      Hosted OS and watch evidence remain open.

## Release controls

- [ ] Prepare and review versioned 0.2.0 release notes, migration guidance,
  [`SECURITY.md`](../SECURITY.md), and the
  [production-support guide](production-support.md), including explicit
  support boundaries. Verify the repository contribution guide, issue
  templates and vulnerability disclosure links.

    - 🟢 T478 prepared the [versioned release notes](release-notes-0.2.0.md),
      migration guidance, and security and production-support updates.
      Final candidate and repository-control review remain open.

- [ ] Using the exact candidate artifact, verify rollback to the prior package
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
    - 🟢 T485 exercised the exact local `0.1.7` and `0.2.0` QA archives in
      isolated consumers (20 checks passed), including writer fencing, stale
      session rejection after upgrade and rollback, reauthentication,
      `VACUUM INTO` backup/restore, application-data preservation and SQLite
      integrity. Prior archive SHA-256:
      `7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`;
      QA candidate v6 SHA-256:
      `f85393c54b177e109d018aa1496415cc69af04ad73d98a4be1ca6fa484ed2bbf`.
      See T485 evidence (`.ai/reports/T485.md`). Keep this gate unchecked until
      the rehearsal is repeated with the frozen release candidate.

- [ ] On the default branch, verify the retained exact package artifact,
  SHA-256 digest, source/workflow metadata, and signed provenance/attestation.
  Record artifact and verification links: `TBD`.
- [ ] Obtain a fresh independent final review of the exact candidate and a
  recorded explicit go/no-go. Until approval, keep the PR draft and publication
  hold in place. A go/no-go does not itself authorize a commit, merge, tag, or
  publication.

Items the owner defers under the time cap remain required v0.2.0 roadmap gates
and must appear in the pending roadmap copy. If an item cannot meet its
acceptance criteria, defer the release until it does; do not remove it from
scope or make an unsupported claim to bypass its gate.
