# Rossa v0.2.0 release checklist

**Status: OPEN.** This checklist is the acceptance gate for the planned
`rossa@0.2.0` package. No checkbox is accepted from local work or an earlier
candidate alone. Record links to logs, artifacts, and review evidence as each
item is completed. The release remains on hold until every required item passes
and an explicit go/no-go approves publication.

## Candidate and same-revision qualification

- [ ] Freeze the candidate source revision and record its full Git SHA here:
  `TBD — exact candidate SHA`
- [ ] On that exact SHA, reconcile `package.json`, the public API snapshot,
  README, changelog, examples, and production-support claims. Remove or defer
  any advertised capability that has not met its acceptance gate.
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
- [ ] Verify lifecycle, limits, cleanup, and protocol behavior for each path
  advertised in v0.2. Keep unsupported overload, WSS backpressure, high
  availability, replication, and cross-region behavior expressly outside
  claims until separately qualified.
- [ ] Make no comparative performance claim unless it has reproducible
  evidence. General benchmark qualification is not required for v0.2 when
  release notes and documentation contain no unverified performance claims.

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

## Deferred from v0.2.0

These items remain in the long-horizon roadmap and must not be implied by v0.2
documentation or examples:

- R14-08's general outage, reconnect, and termination matrix beyond the
  specific R14-05 and R14-06 behavior that remains in scope and must pass above.
- Optional observability suite R15; CLI, code generation, and file discovery
  R16/R17; dependency injection; background jobs; and other exploratory §17
  goals.
- Broad distributed fault qualification and comparative benchmark
  qualification. In particular, do not claim overload safety, WSS backpressure
  qualification, HA, cross-region behavior, durable broadcast, or benchmark
  superiority without separate evidence.

If an in-scope feature cannot meet its acceptance gate, remove it from the v0.2
public API, docs, and examples or defer the release. No gate is waived to keep
the target date.
