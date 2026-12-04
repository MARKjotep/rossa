import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route } from "../../src";
import type { HttpRequestOutcomeEvent, ObservabilityEvent } from "../../src/observability";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../free-port";

const observedContexts: Array<{ correlationId: string | undefined; traceContext: ctx["traceContext"] }> = [];
@route("/items/:itemId")
class ItemRoute extends Methods {
  get(context: ctx) {
    observedContexts.push({ correlationId: context.correlationId, traceContext: context.traceContext });
    return new Response("ok");
  }
}

@route("/bad")
class BadRoute extends Methods {
  get(): Response { throw new Error("private failure"); }
}

describe("HTTP observability", () => {
  it("records one completion with safe route templates and trusted request correlation", async () => {
    const events: HttpRequestOutcomeEvent[] = [];
    observedContexts.length = 0;
    const app = new Rossa({ observability: { sink: (event: ObservabilityEvent) => { if (event.type === "http.request.outcome") events.push(event); }, trustIncomingCorrelationId: true, trustIncomingTraceContext: true } });
    app.register(ItemRoute, BadRoute);
    const server = app.serve({ port: await getFreePort(), hostname: "127.0.0.1" });
    try {
      const base = server.url;
      const requests = await Promise.all([
        fetch(new URL("/items/secret-a", base), { headers: { "x-request-id": "request-a", traceparent: "00-0123456789abcdef0123456789abcdef-0123456789abcdef-01", tracestate: "vendor=value" } }),
        fetch(new URL("/items/secret-b", base), { headers: { "x-request-id": "request-b" } }),
        fetch(new URL("/missing/secret-c", base), { headers: { "x-request-id": "invalid id" } }),
        fetch(new URL("/bad", base), { headers: { "x-request-id": "request-d" } }),
      ]);
      expect(requests.map((response) => response.status)).toEqual([200, 200, 404, 500]);
      expect(events).toHaveLength(4);
      expect(events[0]).toMatchObject({ correlationId: "request-a", routeId: "/items/:itemId", statusCode: 200, outcome: "success" });
      expect(events[1]).toMatchObject({ correlationId: "request-b", routeId: "/items/:itemId", outcome: "success" });
      expect(events[2]).toMatchObject({ routeId: "<unmatched>", statusCode: 404, outcome: "unmatched_route" });
      expect(events[3]).toMatchObject({ correlationId: "request-d", routeId: "/bad", statusCode: 500, outcome: "error" });
      expect(events[2]!.correlationId).not.toBe("invalid id");
      expect(observedContexts).toHaveLength(2);
      expect(observedContexts[0]).toEqual({ correlationId: "request-a", traceContext: { traceparent: "00-0123456789abcdef0123456789abcdef-0123456789abcdef-01", tracestate: "vendor=value" } });
      expect(observedContexts[1]!.correlationId).toBe("request-b");
      expect(observedContexts[1]!.traceContext).toBeUndefined();
      expect(JSON.stringify(events)).not.toContain("secret-a");
      expect(Object.keys(events[0]!).sort()).toEqual(["correlationId", "durationMs", "outcome", "routeId", "statusCode", "type"]);
    } finally {
      server.stop(true);
    }
  });

  it("does not trust caller IDs by default and leaves responses intact when the sink rejects", async () => {
    const events: HttpRequestOutcomeEvent[] = [];
    const app = new Rossa({ observability: { sink: (event: ObservabilityEvent) => { if (event.type === "http.request.outcome") { events.push(event); return Promise.reject(new Error("sink failure")); } return; } } });
    app.register(ItemRoute);
    const server = app.serve({ port: await getFreePort(), hostname: "127.0.0.1" });
    try {
      const response = await fetch(new URL("/items/private", server.url), { headers: { "x-request-id": "caller-value" } });
      expect(await response.text()).toBe("ok");
      expect(events).toHaveLength(1);
      expect(events[0]!.correlationId).not.toBe("caller-value");
    } finally {
      server.stop(true);
    }
  });
});
