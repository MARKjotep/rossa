# Security policy

## Supported versions

Security fixes are developed against the current release line. The project
does not currently publish a formal end-of-life schedule or promise backports
to older versions. Upgrade to the latest supported release after reviewing its
CHANGELOG and migration notes.

## Reporting a vulnerability

Please do not publish an unpatched vulnerability in a public issue. Use the
repository host's private vulnerability reporting feature if it is enabled. If
private reporting is unavailable, contact the project maintainers privately
through the contact method listed on the repository profile and include
“security report” in the subject. Do not include live credentials or personal
data in the report.

Include the affected Rossa and Bun versions, operating system, a concise impact
description, reproduction steps or a minimal proof of concept, and any
mitigation you have found. The maintainers will acknowledge receipt and
coordinate a fix and disclosure timeline with the reporter. No response-time
or remediation SLA is currently promised.

## Deployment security notes

Rossa does not authenticate routes by default. Configure authorization for
HTTP, WebSocket, SSE and MCP operations. Origin and CORS controls do not replace
authentication. Session signing requires an explicit non-empty secret; use a
random value with at least 32 bytes of entropy. JWT claim authorization and
refresh-token storage policy belong to the application. Rate limits and
WebSocket manager state are process-local, and there is no trusted-proxy
forwarded-IP configuration.

See the [qualified deployment page](doc/production-support.md) for tested
behavior and known limits. The detailed engineering threat-model record is
maintained separately from the published package.

## 0.2.0 release review scope

The T478 source review covered request ingress and proxy identity, session
signing and store trust, CLI output creation, and observability/diagnostics
redaction. It found no critical/high issue in the reviewed paths at the staged
candidate, but this is not an independent audit or a final-artifact result.
The review is limited by the existing qualification gaps: session-store JSON
is trusted application data, signing-key entropy is not enforced in code,
forwarded client-IP identity is unsupported, and telemetry/diagnostic access
control is application-owned. CLI output creation checks containment and uses
exclusive file creation; filesystem permissions remain the operator's
responsibility. Re-run the review and security scans on the exact release
candidate before publication. See the [release notes](doc/release-notes-0.2.0.md)
and [support matrix](doc/production-support.md).
