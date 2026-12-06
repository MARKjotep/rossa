# HTTP request and shutdown lifecycle

This page describes the behavior currently implemented by Rossa. The
socketless order examples are executable in
`test/Routing/request-lifecycle-contract.test.ts`. Real-listener behavior is
covered separately by `test/Methods/managed-lifecycle.test.ts` and
`test/Methods/realtime-release.test.ts`; those tests exercise Bun networking,
which `Rossa.test()` does not use.

For guard order and the limits of wrapper behavior, see [Guards](guards.md).
For the qualified runtime and deployment limits, see
[Production support](production-support.md).

## Request dispatch

For a live listener, Bun calls the `fetch` callback for an incoming request.
Rossa constructs its request, response, and context objects, then checks
whether the managed app accepts new work. A request received after shutdown has
entered `draining` gets a 503 response. Accepted work gets a lifecycle lease.

The HTTP pipeline then runs these phases:

1. Global guards run in their registered pipeline order. A guard can return a
   response early, or call `next()` to continue. A guard that awaits `next()`
   resumes after successful downstream work and can transform the response.
2. Rossa resolves the route and method. A missing route returns 404 without
   entering a route guard or handler. For a matched route, Rossa populates
   route context such as params and method information.
3. The matched route's class and method guards run in the established order.
   They can reject with a response or continue to the handler.
4. The handler returns a response. Successful downstream responses return
   through guards that awaited `next()`, then the pipeline returns the response
   to Bun.
5. For a live listener, Rossa tracks a non-buffered response body until it
   completes, is cancelled, errors, or is force-closed at the shutdown
   deadline. Framework-marked buffered responses release their request lease
   when the response is handed back to Bun.

There is no automatic post-response guard or generic request-completion hook.
An awaited guard resumes only when downstream work resolves successfully; an
exception skips its remaining statements unless that guard catches the error.
The pipeline catches thrown errors and rejected promises from global guards,
route selection/dispatch, route guards, or handlers. By default it maps these
failures to an empty 500 response; `logError` optionally logs the fixed marker
`[rossa] Request failed.` without exception text. A guard that handles an error
itself can return its own response.

The socketless `Rossa.test()` seam constructs the same request context and runs
the pipeline, but bypasses Bun's listener and managed work tracking. It can
assert guard, handler, response, error-mapping, and response-stream behavior;
it cannot prove network disconnect timing or shutdown draining.

## Timeout scopes

Rossa has separate controls for waiting on application work and transport
inactivity. Mount `timeout(milliseconds)` with `app.use(...)` to bound how long
the global pipeline waits for routing, route guards, and the handler. Mount the
same guard with `@use(timeout(milliseconds))` on a class or method to bound
that operation's downstream wait. The guard returns 408 by default when its
timer wins; its error config can choose a different status and message. It
does not abort the underlying promise, which may finish later.

`app.serve({ idleTimeout })` passes `idleTimeout` to `Bun.serve()`. Bun uses it
for transport inactivity; it does not set an overall request or handler
deadline. A caller-provided `Request.signal` is separate: abort is observable
at `ctx.req.request.signal`. A timeout guard returns 408 only when its timer
wins and does not abort this signal or cancel arbitrary work. Pass the signal
to operations that support cooperative cancellation.

## Cancellation boundaries

The incoming `Request.signal` is available at `ctx.req.request.signal`. Rossa
does not create or abort this signal itself. A caller that supplies a request
with an `AbortSignal` can observe that signal's abort, but the framework does
not interrupt handler promises. An already-aborted request is not dispatched
and receives an empty 499 with `Cache-Control: no-store`. If cancellation
escapes a handler as the signal reason or an `AbortError` while that request
signal is aborted, Rossa selects the same response. Other exceptions retain
the normal error handling, including an `AbortError` on an active request.
A disconnected peer cannot receive the response, and a committed stream
cannot have its status rewritten.

Cancelling a response body's reader invokes the underlying stream's `cancel`
callback when that stream defines one. On a live listener, Rossa also forwards
response-body cancellation to the response stream it is tracking and releases
the associated work lease. The socketless contract test demonstrates the
underlying stream callback and shows that aborting a request signal does not
stop a pending handler promise; `test/Methods/realtime-release.test.ts` verifies
SSE producer cleanup after a live client disconnect. Neither stream behavior
means that arbitrary handler work is cancelled.

Rossa does not race handler promises against a client disconnect. If a handler
is still awaiting work before it returns a response, disconnecting the client
does not cancel that promise. The `timeout(milliseconds)` guard races its wait
for downstream work against a timer and returns its configured error response
(408 by default) when the timer wins. It clears its timer when either side of
the race settles, but it does not abort the downstream promise; that work may
continue after the timeout response has been selected. During shutdown, the
deadline can request cancellation of a response stream that has already been
returned and tracked, and it can close managed
WebSockets. It cannot interrupt an arbitrary non-cancellable handler promise;
application work must implement its own cancellation policy where needed.

## Application shutdown

Managed application lifecycle is separate from an individual request. The
`app.lifecycle` state moves from `starting` to `ready` after a successful bind,
then to `draining` when `shutdown()` begins, and finally to `stopped`. Readiness
checks are synchronous callbacks used by `isReady()`; they are not request
hooks. Rossa installs no process signal handlers, so the application or host
must call `shutdown()`.

`shutdown({ timeoutMs, reason })` stops accepting new connections, sends tracked
WebSockets close code `1001`, waits for their `onClose` hooks and cleanup, and waits for accepted
work and server stop to finish within one deadline, and shares its promise
across concurrent calls. If the deadline expires, Rossa requests cancellation
of tracked response streams, terminates tracked WebSockets, and asks Bun to
force-stop the server. The application is responsible for other resource
cleanup. The optional WebSocket reason must fit in 123 UTF-8 bytes; an
oversized reason rejects shutdown before draining begins. `timeoutMs: 0`
requests immediate force teardown. The existing loopback evidence in
`test/Methods/managed-lifecycle.test.ts` covers readiness, startup rollback,
HTTP draining, buffered responses, stream cancellation at the deadline,
SSE shutdown, and WebSocket shutdown/restart. These listener tests provide the
network and shutdown evidence; the new socketless tests do not duplicate their
listener setup.

`Rossa.serve()` passes Bun server options, including `idleTimeout`, through to
`Bun.serve()`. Bun's idle timeout limits transport inactivity; it does not set
an overall request-duration deadline or cancel application work. A transport
timeout or client disconnect can end communication while a handler's pending
promise continues. Use an application-level cancellation mechanism for work
that must stop when a client or deadline no longer needs its result.
