# Versioning and compatibility

This policy applies to the published `rossa` package. The compatibility
baseline is the package artifact users install, not private repository files.

> **Proposal pending Sol High ratification.** Treat the rules below as the
> candidate recommendation until the R07/R08-08 decision is ratified.

## The 1.x compatibility baseline

The published `rossa@0.1.7` package is the migration reference for the 1.0
upgrade. It is not a promise that 1.0 is backward-compatible with every 0.1.7
signature or behavior. The session adapter and signing-secret changes are
intentional migration steps; see the [session migration guide](session-auth.md)
and [changelog](../CHANGELOG.md).

The approved `rossa@1.0.0` tarball will establish the 1.x baseline. Its release
record must identify the source commit and tarball SHA-256. Compatibility
checks after 1.0.0 use that published artifact as the reference.

Within 1.x, Rossa preserves the `rossa` root import, its named runtime and type
exports, their public signatures, and behavior documented as supported at the
declared support floors. Third-party re-export names and their documented
integration through Rossa are included. The [production support guide](production-support.md)
records the current Bun, TypeScript, OS and architecture evidence.

Undeclared subpath imports, imports from repository source files, private
implementation details, and independent upstream package guarantees are not
part of the compatibility contract. Rossa may add APIs and optional
configuration while keeping existing 1.x behavior compatible.

## Deprecation and breaking changes

When an API needs to be replaced, mark it deprecated in a 1.x release, explain
the replacement and migration in the API documentation and changelog, and keep
the deprecated API available through the 1.x series. Remove it only in a
breaking 2.0 release with migration notes.

A security fix that would break the 1.x contract requires an explicit release
decision and migration guidance. Increasing a declared minimum runtime or
compiler version is also a compatibility change; document and verify the new
floor before adopting it.

## Release checks

Run the packed consumer compatibility fixture at the declared TypeScript floor
and the newer CI compiler target. Check baseline runtime exports, public type
imports, and regression tests for documented behavior on the hosted platform
matrix. For each published major baseline, record the exact source commit and
tarball SHA-256 with its release evidence. See the
[release workflow and package checks](production-support.md#runtime-and-compiler-support)
for current validation limits.
