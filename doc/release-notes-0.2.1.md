# Rossa 0.2.1 patch notes

**Status: candidate.** This patch candidate fixes route capture for the valid
parameter name `__proto__`. The published `rossa@0.2.0` package remains the
compatibility baseline. Candidate qualification and publication are pending.

## Fixed

- HTTP and WebSocket route parameters named `__proto__` are now enumerable own
  properties of the controller's parameter object. Their value preserves the
  raw URL segment. Other parameters and the ordinary object prototype are
  preserved.

## Verification

The Rossa routing and WebSocket security suites passed on Bun 1.4.5. An isolated
candidate build passed the Yvee HTTP differential and live WebSocket route
parity at `/` and `/journal`. The packed consumer smoke remains pending because
dependency downloads failed with DNS resolution errors in the local environment.
