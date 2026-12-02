# Versioning and compatibility

This policy describes the `rossa` 0.x compatibility model and release
baselines.

## The 0.2.x baseline

The published `rossa@0.1.7` package is the concrete migration comparison for
the planned 0.2.0 release. The 0.2.0 qualification gates and full-roadmap requirements are
listed in the [v0.2 release checklist](release-checklist.md). The session
adapter and signing-secret changes are intentional migration steps; see the
[session migration guide](session-auth.md) and [changelog](../CHANGELOG.md).

After publication, the exact `rossa@0.2.0` artifact establishes the comparison
baseline for later 0.2.x releases. Record its source commit and tarball
SHA-256. A 0.x package does not carry a 1.0 compatibility promise; compatibility
changes still require clear release notes and migration guidance.

For 0.2.x, Rossa intends to preserve the `rossa` root import, named runtime and
type exports, public signatures, and behavior documented as supported at the
declared support floors. This intent does not prevent a breaking change in a
0.x release; such changes must be identified and explained. The
[production support guide](production-support.md) records Bun, TypeScript, OS
and architecture evidence.

Undeclared subpath imports, imports from repository source files, private
implementation details, and independent upstream package guarantees are not
part of the compatibility contract. Rossa may add APIs and optional
configuration while documenting compatibility impact within 0.x.

## Deprecation and breaking changes

When an API needs to be replaced, mark it deprecated in a release, explain the
replacement and migration in the API documentation and changelog. Removal in
0.x may be breaking and requires migration notes. A future stable major version
can define a stronger deprecation contract.

A security fix that changes documented behavior requires an explicit release
decision and migration guidance. Increasing a declared minimum runtime or
compiler version is also a compatibility change; document and verify the new
floor before adopting it.

## Release checks

Run the packed consumer compatibility fixture at the declared TypeScript floor
and the newer CI compiler target. The fixture checks baseline runtime exports
and public type imports. Review changes to public signatures against the
published comparison artifact, and run regression tests for documented
behavior on the hosted platform matrix. For each published package baseline,
record the exact source commit and tarball SHA-256 with its release evidence.
See the [production support guide](production-support.md#runtime-and-compiler-support)
for the supported toolchain and platform matrix.
