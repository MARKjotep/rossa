import { describe, expect, it } from "bun:test";
import { cors } from "../../src/guard/cors.guard";
import { makeContext, runGuard } from "../helpers";

async function runCors(guard: ReturnType<typeof cors>, request: Request): Promise<Response> {
  const context = makeContext(request);
  return guard(context, () => context.res.text("next"));
}

describe("CORS policy contract", () => {
  const allowedOrigin = "https://client.example";

  it("matches exact origins, allows requests without Origin, and rejects other origins", async () => {
    const guard = cors({ origin: allowedOrigin, credentials: true });
    const allowed = await runCors(
      guard,
      new Request("http://localhost/", { headers: { origin: allowedOrigin } }),
    );
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");

    const absent = await runCors(guard, new Request("http://localhost/"));
    expect(absent.status).toBe(200);
    expect(absent.headers.has("access-control-allow-origin")).toBe(false);

    const denied = await runGuard(
      guard,
      new Request("http://localhost/", { headers: { origin: "https://attacker.example" } }),
    );
    expect(denied.response.status).toBe(403);
    expect(denied.response.headers.has("access-control-allow-origin")).toBe(false);
    expect(denied.response.headers.has("access-control-allow-credentials")).toBe(false);
  });

  it("supports callback allow and deny decisions and never emits credentialed wildcard", async () => {
    const callbackGuard = cors({
      origin: (incomingOrigin) => incomingOrigin === allowedOrigin,
      credentials: true,
    });
    const allowed = await runCors(
      callbackGuard,
      new Request("http://localhost/", { headers: { origin: allowedOrigin } }),
    );
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
    expect(allowed.headers.get("vary")).toBe("Origin");

    const denied = await runGuard(
      callbackGuard,
      new Request("http://localhost/", { headers: { origin: "https://attacker.example" } }),
    );
    expect(denied.response.status).toBe(403);
    expect(denied.response.headers.has("access-control-allow-origin")).toBe(false);
    expect(denied.response.headers.has("access-control-allow-credentials")).toBe(false);

    const wildcardCallback = await runGuard(
      cors({ origin: () => "*", credentials: true }),
      new Request("http://localhost/", { headers: { origin: allowedOrigin } }),
    );
    expect(wildcardCallback.response.status).toBe(403);
    expect(wildcardCallback.response.headers.has("access-control-allow-origin")).toBe(false);
    expect(wildcardCallback.response.headers.has("access-control-allow-credentials")).toBe(false);

    for (const origin of [() => true, ["*"] as string[]]) {
      const reflectedWildcard = await runGuard(
        cors({ origin, credentials: true }),
        new Request("http://localhost/", { headers: { origin: "*" } }),
      );
      expect(reflectedWildcard.response.status).toBe(403);
      expect(reflectedWildcard.response.headers.has("access-control-allow-origin")).toBe(false);
      expect(reflectedWildcard.response.headers.has("access-control-allow-credentials")).toBe(false);
    }
  });

  it("advertises configured preflight policy and merges Vary case-insensitively", async () => {
    const guard = cors({
      origin: [allowedOrigin],
      credentials: true,
      methods: ["GET", "POST"],
      allowHeaders: ["content-type", "x-csrf-token"],
      exposeHeaders: ["x-request-id", "x-trace-id"],
      maxAge: 600,
    });
    const context = makeContext(
      new Request("http://localhost/", {
        method: "OPTIONS",
        headers: { origin: allowedOrigin },
      }),
    );
    context.res.header({ Vary: "Accept-Encoding, origin" });
    const response = await guard(context, () => context.res.null(204));

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
    expect(response.headers.get("access-control-allow-credentials")).toBe("true");
    expect(response.headers.get("access-control-allow-methods")).toBe("GET, POST");
    expect(response.headers.get("access-control-allow-headers")).toBe("content-type, x-csrf-token");
    expect(response.headers.get("access-control-expose-headers")).toBe("x-request-id, x-trace-id");
    expect(response.headers.get("access-control-max-age")).toBe("600");
    expect(response.headers.get("vary")).toBe("Accept-Encoding, origin");
  });

  it("uses wildcard only without credentials and leaves denied responses ungranted", async () => {
    const wildcard = await runCors(
      cors(),
      new Request("http://localhost/", { headers: { origin: allowedOrigin } }),
    );
    expect(wildcard.headers.get("access-control-allow-origin")).toBe("*");
    expect(wildcard.headers.has("access-control-allow-credentials")).toBe(false);
    expect(wildcard.headers.has("vary")).toBe(false);

    const denied = await runGuard(
      cors({ origin: ["https://trusted.example"], credentials: true }),
      new Request("http://localhost/", { headers: { origin: allowedOrigin } }),
    );
    expect(denied.response.status).toBe(403);
    expect(denied.response.headers.has("access-control-allow-origin")).toBe(false);
    expect(denied.response.headers.has("access-control-allow-credentials")).toBe(false);
  });
});
