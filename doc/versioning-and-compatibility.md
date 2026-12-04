# Versioning and compatibility

This policy describes the `rossa` 0.x compatibility model and release
baselines.

## The 0.2.x baseline

The published `rossa@0.2.0` package is the compatibility baseline for 0.2.x
patch releases. The 0.2.0 qualification gates and full-roadmap requirements are
listed in the [v0.2 release checklist](release-checklist.md). The session
adapter and signing-secret changes are intentional migration steps; see the
[session migration guide](session-auth.md) and [changelog](../CHANGELOG.md).

T478 fetched the npm archive and checked its integrity metadata. The recorded
baseline is SHA-256
`7aacb4280b7545b751c6e75597b878294f58279341bfea9ef69132222cda6ec8`, with
registry integrity
`sha512-tAqqmxQq8ZWj3M90VsvJA8ioDe+t0x76blUU0w+cXntJVHTGTIcTe8PtcEtSkNVv6Ni7HO6qqaOtkZxaNkrbNQ==`.
The T478 isolated packed archive comparison found no removed named root
exports and 98 additions (184 baseline names, 282 candidate names). This does
not establish signature or behavior compatibility: the session constructor
changes from an optional salt and subclass hooks to an explicit secret plus
atomic store, and documented defaults and response behavior also change. The
exact final archive must be compared again; see the [release comparison
notes](release-notes-0.2.0.md). Candidate artifact identity is retained in the
task evidence record rather than embedded in the package documentation.

The exact published `rossa@0.2.0` artifact establishes the comparison baseline
for later 0.2.x releases. Record its source commit and tarball SHA-256 in each
patch release's evidence. A 0.x package does not carry a 1.0 compatibility promise; compatibility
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
