# Security boundaries and focused evidence

This page records the security boundaries exercised by the repository's focused
tests. It is implementation evidence for the cases named here, not a complete
security audit or a guarantee that every use of the library is safe.

For the maintained threat scenarios, ownership, residual risks, and review
process across HTTP, authentication, realtime transports, MCP, SQL, and static
files, see the [Rossa threat model](threat-model.md). This page supplements that
model with focused evidence; test names below refer to the repository and are
not package links.

## Request sanitization and object merging

The `sanitize()` guard escapes strings in selected query, form, and parsed JSON
input. Its object copies use null prototypes so JSON keys such as `__proto__`,
`constructor`, and `prototype` stay ordinary own data properties. `Heder.merge()`
also copies own entries as data properties, so an input `__proto__` key cannot
change the header builder's prototype. The focused adversarial cases are in
`test/Security/object-merge-contract.test.ts`; request parsing also checks
special-key preservation in `test/Request & Payload/request.test.ts`.

Input sanitization is not output-context encoding. Continue to encode untrusted
values for the final HTML, JavaScript, URL, CSS, or other output context. The
sanitization tests exercise selected nested JSON cases; they do not establish a
general-purpose HTML sanitizer or replace context-aware output encoding.

## Static files, SQL, redirects, and response headers

| Boundary | Evidence | Scope |
| --- | --- | --- |
| Static path traversal and symlink containment | `test/Request & Payload/static-files.test.ts`; `test/Static/static-scoping.test.ts` | Exercises traversal rejection and a symlink escaping the configured root. |
| SQL injection | `test/DB/find-many.test.ts`; `src/db/dialects/README.md` | SQLite `findMany` tests reject injected identifiers, sort directions, and operators; query values use the Bun SQL tagged-query binding path. This is not a qualification of every database engine or every raw SQL call. |
| Redirect targets | `test/Security/redirect-safety.test.ts` | Exercises local, external, malformed, and off-origin targets through the redirect helpers. |
| Header injection | `test/Security/header-injection.test.ts`; `test/Security/object-merge-contract.test.ts` | Exercises CR, LF, and NUL removal and confirms the tested object merge path does not expose an inherited injected header. See the [response header guide](response-headers.md) for builder and wire-boundary behavior. |

These are scoped adversarial checks tied to the named paths and test cases. They
do not cover every parser, caller-controlled object, filesystem setup, database
driver, redirect integration, or response construction path. Review application
usage and deployment assumptions separately.

## Request limits, WebSockets, and error logs

Raw request helpers accept an optional byte cap, while JSON structural limits,
multipart entry limits, and body-consuming guard caps are opt-in. Their exact
boundaries and pre-consumed cache limitations are described in the
[resource bounds guide](resource-bounds.md) and [guard guide](guards.md).
Focused parser and guard tests cover named configured cases; omitted structural
and body-consuming guard caps do not create finite defaults.

Rossa does not impose a universal WebSocket Origin or connection authorization
policy. The application owns Origin validation and authorization appropriate
to its cookie or token setup. Mount a WSS guard before upgrade and authorize
before private topic subscription or message handling; the
[WebSocket security boundaries guide](websocket-security-boundaries.md)
separates those responsibilities from framework and Bun behavior.

With `logError: true`, the framework pipeline logs the fixed marker
`[rossa] Request failed.` rather than exception text. The focused regression is
`test/Security/error-redaction-contract.test.ts`. Application-provided logging
formatters and handlers can emit their own data; applications remain
responsible for redacting sensitive values in those logs.
