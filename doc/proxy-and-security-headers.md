# Proxy identity and security headers

## Security headers

The `security()` guard adds these headers by default:

| Header | Default |
| --- | --- |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |

Content Security Policy and HSTS are opt-in because their values depend on the
application and its deployment. Configure them explicitly:

```ts
security({
  contentSecurityPolicy: "default-src 'self'",
  hsts: "max-age=31536000; includeSubDomains",
});
```

Set an option to `false` to remove that header, including a default header:

```ts
security({ xFrameOptions: false });
```

These are response-header contracts. This guide does not claim browser behavior
or that a particular policy is appropriate for every application.

## Request peer identity

For a live Bun server request, Rossa obtains the peer address from
`Bun.Server.requestIP`. The `Req.ip`, `ipFilter`, and `rateLimit` paths use the
direct socket peer. A client-supplied `X-Forwarded-For` value does not override
this address. There is no trusted-proxy configuration or proxy-chain parsing
API.

When deploying behind a reverse proxy or load balancer, decide and enforce the
client-IP policy at the network boundary. Keep the proxy topology and who can
reach the Bun listener under control; Rossa does not validate, select, or parse
forwarded proxy hops. See the [production support notes](production-support.md)
for related deployment limits.

`Rossa.test()` and the repository's `makeContext` test helper do not have a real
socket peer address. In that socketless path, the helper fallback may use the
first address in `X-Forwarded-For`, or `127.0.0.1` when the header is absent.
Socketless tests can exercise guard behavior, but they cannot establish the
production proxy trust boundary. The direct-peer contract test supplies a
`requestIP` stub to cover that branch deterministically.
