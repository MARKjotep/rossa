# Rossa v0.2.0 release checklist

**Status: OPEN.** This checklist is the acceptance gate for the planned
`rossa@0.2.0` package. No checkbox is accepted from local work or an earlier
candidate alone. Record links to logs, artifacts, and review evidence as each
item is completed. The release remains on hold until every required item passes
and an explicit go/no-go approves publication.

Every item in the [v0.2.0 engineering roadmap](roadmap-v0.2.md) is part of this
release. All 153 roadmap items must be checked with current acceptance evidence
for the final candidate; none are deferred to a later release. The gates below
add package-specific and release-control evidence to that item-by-item work.
Use the [pending roadmap subset](ROSSA-V0.2-ROADMAP-PENDING.md) to see unchecked
items and checked-yellow items awaiting stronger evidence.

## Candidate and same-revision qualification

- [ ] Freeze the candidate source revision and record its full Git SHA here:
  `TBD — exact candidate SHA`
- [ ] On that exact SHA, reconcile `package.json`, the public API snapshot,
  README, changelog, examples, and production-support claims. Do not claim an
  unqualified capability; if any in-scope item fails, hold the entire release.
- [ ] Run the agreed core correctness suite and required TypeScript, build,
  declaration, and contract checks on the exact candidate. Record commands,
  results, and evidence links: `TBD`.
- [ ] Pass the hosted Ubuntu 24.04 x64 and macOS 15 arm64 matrix on that same
  SHA, including frozen install, audit, typecheck, tests, build, packed
  consumers, advertised example smokes, and secret scanning. Record workflow
  run and job links: `TBD`.

## Security, package, and advertised behavior

- [ ] Complete a current security and data-integrity severity review. Resolve
  every critical or high blocker and pass the selected dependency and secret
  checks. Record review and check evidence: `TBD`.
- [ ] Install the packed candidate into clean consumer fixtures and verify the
  public API from the packed artifact. Run every example advertised for v0.2
  against that packed candidate. Record commands and evidence: `TBD`.
- [ ] Document intentional changes and migration steps from published
  `rossa@0.1.7`, including the session adapter and signing-secret changes.
  Review [`session-auth.md`](session-auth.md), the
  [`CHANGELOG.md`](../CHANGELOG.md), and the
  [compatibility policy](versioning-and-compatibility.md).
- [ ] Compare the packed v0.2.0 public API and documented behavior directly
  with the published `rossa@0.1.7` artifact; record intentional removals,
  additions, and migration examples. Do not claim a 1.0 compatibility
  guarantee. Keep the exact published 0.2.0 artifact as the baseline for later
  0.2.x comparisons.
- [ ] For Redis rate limits, shared WSS (R14-05), and shared session/revocation
  (R14-06), pass relevant live Redis tests and separate-process tests. Then
  pass same-candidate hosted Redis, OS, and packed-package gates. Record Redis
  version, commands, workflow runs, and results: `TBD`.
- [ ] Verify lifecycle, limits, cleanup, failure recovery, and protocol behavior
  for each roadmap capability. Align support claims with the exact evidence;
  do not make an unsupported reliability or performance claim.
- [ ] Make no comparative performance claim unless it has reproducible
  evidence, and complete the benchmark qualification required by the roadmap.

## Release controls

- [ ] Prepare and review versioned 0.2.0 release notes, migration guidance,
  [`SECURITY.md`](../SECURITY.md), and the
  [production-support guide](production-support.md), including explicit
  support boundaries.
- [ ] Using the exact candidate artifact, verify rollback to the prior package
  and session/data migration behavior. Record the procedure, result, and
  evidence: `TBD`. Rossa is a library package; an external service-staging
  deployment rehearsal does not apply.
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
