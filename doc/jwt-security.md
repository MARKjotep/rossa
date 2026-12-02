# JWT validation and key policy

`JwtEngine` issues compact JWTs with an HS256 HMAC signature and a `typ: JWT`
header. Verification accepts only that algorithm and type, validates the HMAC
with a timing-safe comparison, requires an object payload with finite numeric
`iat` and `exp`, and rejects a token when `exp` is at or before the current
Unix second. Malformed shape, JSON, unsupported headers, and bad signatures
fail closed. `JWTAuthService.verify()` returns `null` for rejected tokens;
`jwtAuth` returns 401 for absent, malformed, or invalid Bearer credentials.

Signing sets `iat`, `exp`, and a fresh `jti`. A caller-supplied value for any of
those claims is replaced. `jti` is optional when reading tokens to preserve
compatibility with tokens issued before it was added. Refresh-token single-use
depends on the configured store's atomic `consume` operation; signature
validation alone does not provide revocation or replay protection.

## Key handling

Each engine uses one non-empty UTF-8 secret for both signing and verification.
Use a randomly generated secret with at least 32 bytes of entropy, keep it in
deployment secret storage, and never log it or complete bearer tokens. There
is no `kid`-based key selection, key set, or overlapping-key rotation support.
Replacing the secret immediately invalidates tokens signed with the previous
secret. Applications that need gradual rotation must implement that policy
outside this engine or introduce a separately reviewed key-management layer.

## Claims and caller responsibilities

The engine validates only `iat` and `exp` types and `exp` expiration. It does
not enforce `nbf`, issuer (`iss`), audience (`aud`), subject identity, scopes,
roles, tenant boundaries, or authorization policy. Those controls remain the
application's responsibility. In particular, an application must not treat a
valid signature as proof that a token is intended for a particular service or
operation. Tokens are signed, not encrypted, so payload claims must not contain
secrets or data that must remain confidential.

The roadmap's R03-02 security audit records the supported and unsupported
controls; this guide is the user-facing statement of the current JWT contract.
