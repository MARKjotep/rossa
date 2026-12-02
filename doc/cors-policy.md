# CORS policy guard

`cors(options)` adds CORS response headers and rejects a supplied `Origin` that
does not match the configured policy. It continues the normal middleware
pipeline for allowed requests, including `OPTIONS`; it does not create a
preflight response by itself. Mount it before guards whose error responses
need to be readable by an allowed browser origin.

## Origin matching

- `origin: "https://client.example"` and an origin array allow only exact
  string matches. A mismatch with an `Origin` header receives a `403` error
  without `Access-Control-Allow-Origin` or
  `Access-Control-Allow-Credentials`.
- `origin: callback` receives the incoming origin (or `null`) and the request
  context. Returning `false` denies a supplied origin. Returning `true` reflects
  the supplied origin, so it emits no allow-origin value when the header is
  absent. Returning a string explicitly selects the value for
  `Access-Control-Allow-Origin`, including when the request has no Origin.
- The default `origin: "*"` emits `Access-Control-Allow-Origin: *` and does
  not enable credentials. Combining the wildcard policy with
  `credentials: true` denies requests that supply an origin. Any resolution
  path that selects `"*"` (including callback or array results) is likewise
  denied when credentials are enabled.
- A request without an `Origin` header is not rejected by origin matching. An
  exact-origin policy and a callback returning `true` emit no allow-origin
  header for it; a callback returning an explicit string can set one. The
  credentials option can still emit `Access-Control-Allow-Credentials: true`,
  but without an allow-origin header this is not a browser CORS grant.

The callback is application policy code. If it returns a non-wildcard string,
the guard emits that value; the application is responsible for ensuring that
the callback only selects origins it intends to authorize. A specific resolved
origin adds `Vary: Origin`; existing `Vary` values are preserved and `Origin`
is not duplicated case-insensitively. Wildcard responses do not vary on Origin.

## Preflight and other headers

The guard emits configured `Access-Control-Allow-Headers`,
`Access-Control-Allow-Methods`, `Access-Control-Expose-Headers`, credentials,
and max-age on the response. Header and method arrays are joined with commas and
spaces. `maxAge` defaults to `86400` seconds. Configure the methods and request
headers your browser clients need; the guard does not inspect
`Access-Control-Request-Method` or `Access-Control-Request-Headers`, short
circuit `OPTIONS`, or choose a preflight status. The next handler or router
determines the response status and body.

## CORS is not authentication

Browser CORS controls whether browser JavaScript can read a cross-origin
response. It does not authenticate a caller, authorize an operation, or stop
non-browser clients from sending requests. Protect sensitive routes with
authentication, authorization, and CSRF defenses as appropriate, independent
of this guard.

The contract tests exercise the guard and response builder without opening a
socket. They verify emitted status and headers, but do not run a browser's CORS
algorithm or exercise browser preflight/network behavior. Validate deployment
and browser integration separately when those behaviors are part of release
acceptance.
