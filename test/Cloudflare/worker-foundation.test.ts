import { expect, test } from "bun:test";
import { createWorkerHandler, type WorkerInvocation } from "../../src/cloudflare/worker";

const worker = createWorkerHandler((request) => {
  if (request.method === "GET" && new URL(request.url).pathname === "/health") {
    return Response.json({ status: "ok" });
  }
  return new Response(null, { status: 404 });
});

test("passes each native invocation through without rebuilding its response", async () => {
  type Invocation = WorkerInvocation<{ label: string }, { id: number }>;
  const response = new Response("accepted", { status: 201 });
  const invocations: { request: Request; invocation: Invocation }[] = [];
  const handler = createWorkerHandler(async (request, invocation: Invocation) => {
    await Promise.resolve();
    invocations.push({ request, invocation });
    return response;
  });
  const first = new Request("https://example.test/first", { signal: new AbortController().signal });
  const second = new Request("https://example.test/second");
  const bindings = { label: "first" };
  const executionContext = { id: 1 };

  const responses = await Promise.all([
    handler.fetch(first, bindings, executionContext),
    handler.fetch(second, { label: "second" }, { id: 2 }),
  ]);

  expect(responses[0]).toBe(response);
  expect(responses[1]).toBe(response);
  expect(invocations[0]?.request).toBe(first);
  expect(invocations[0]?.invocation.bindings).toBe(bindings);
  expect(invocations[0]?.invocation.executionContext).toBe(executionContext);
  expect(invocations[1]?.request).toBe(second);
  expect(invocations[1]?.invocation.bindings.label).toBe("second");
  expect(invocations[1]?.invocation.executionContext.id).toBe(2);
});

test("serves the account-free health fixture and returns 404 for other paths", async () => {
  const health = await worker.fetch(new Request("https://example.test/health"), {}, {});
  expect(health.status).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });

  const missing = await worker.fetch(new Request("https://example.test/missing"), {}, {});
  expect(missing.status).toBe(404);
});
