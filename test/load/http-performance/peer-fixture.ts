import { Methods, Rossa, route } from "../../../src/index";
import type { ctx } from "../../../src/http/ctx";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { getFreePort } from "../../free-port";
import type { Workload } from "../bun-http-generator";

export const peerWorkloadScenarios = {
  plain: "peer-plain-text",
  fixed: "peer-fixed-json",
  dynamic: "peer-dynamic-json",
} as const;

export type PeerScenario = (typeof peerWorkloadScenarios)[keyof typeof peerWorkloadScenarios];
export type PeerFramework = "rossa" | "raw-bun-fetch" | "raw-bun-native" | "elysia" | "hono";

const connectionHeader = "x-fixture-connection-id";
const fixedPayload = Object.freeze({ ok: true, id: "123", value: 42 });
const responseText = "ok";

const workloads: Record<PeerScenario, Workload> = {
  [peerWorkloadScenarios.plain]: {
    path: "/plain",
    method: "GET",
    expectedStatus: 200,
    expectedBody: responseText,
    expectedContentType: "text/plain",
  },
  [peerWorkloadScenarios.fixed]: {
    path: "/json",
    method: "GET",
    expectedStatus: 200,
    expectedBody: JSON.stringify(fixedPayload),
    expectedContentType: "application/json",
  },
  [peerWorkloadScenarios.dynamic]: {
    path: "/items/123",
    method: "GET",
    expectedStatus: 200,
    expectedBody: '{"id":"123","value":42}',
    expectedContentType: "application/json",
  },
};

function connectionId(address: { address: string; port: number }): string {
  return JSON.stringify([address.address, address.port]);
}

@route("/plain")
class PlainRoute extends Methods {
  get({ req, res }: ctx): Response {
    sampleRossaConnection(req, res);
    return res.text(responseText);
  }
}

@route("/json")
class FixedJsonRoute extends Methods {
  get({ req, res }: ctx): Response {
    sampleRossaConnection(req, res);
    return res.json(fixedPayload);
  }
}

@route("/items/:id")
class DynamicJsonRoute extends Methods {
  get({ params, req, res }: ctx): Response {
    sampleRossaConnection(req, res);
    return res.json({ id: params.id, value: 42 });
  }
}

function sampleRossaConnection(request: ctx["req"], response: ctx["res"]): void {
  if (request.headers.get(connectionHeader) !== "1") return;
  const address = request.ip;
  if (address) response.header({ [connectionHeader]: connectionId(address) });
}

function peerResponse(request: Request, server: Bun.Server<unknown>): Response {
  if (request.method !== "GET") return new Response(null, { status: 404 });
  const { pathname } = new URL(request.url);
  let response: Response;
  if (pathname === "/plain") {
    response = new Response(responseText, {
      headers: { "content-type": "text/plain;charset=utf-8" },
    });
  }
  else if (pathname === "/json") response = Response.json(fixedPayload);
  else {
    const match = /^\/items\/([^/]+)$/.exec(pathname);
    if (!match) return new Response(null, { status: 404 });
    response = Response.json({ id: match[1], value: 42 });
  }
  return addSampledConnection(request, response, server);
}

function addSampledConnection(
  request: Request,
  response: Response,
  server: Bun.Server<unknown>,
): Response {
  if (request.headers.get(connectionHeader) !== "1") return response;
  const address = server.requestIP(request);
  if (!address) return response;
  const headers = new Headers(response.headers);
  if (new URL(request.url).pathname === "/plain") {
    headers.set("content-type", "text/plain;charset=utf-8");
  }
  headers.set(connectionHeader, connectionId(address));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

type PeerHandler = (request: Request, server: Bun.Server<unknown>) => Response | Promise<Response>;

async function createPeerFetch(framework: PeerFramework): Promise<PeerHandler | undefined> {
  if (framework === "rossa") return undefined;
  if (framework === "raw-bun-fetch") return peerResponse;
  if (framework === "raw-bun-native") {
    return peerResponse;
  }

  const dependencies = createRequire(resolve("test/load/bench-deps/bun/package.json"));
  if (framework === "elysia") {
    const { Elysia } = await import(dependencies.resolve("elysia"));
    const app = new Elysia()
      .get("/plain", () => responseText)
      .get("/json", () => fixedPayload)
      .get("/items/:id", ({ params }: { params: { id: string } }) => ({
        id: params.id,
        value: 42,
      }));
    return async (request, server) =>
      addSampledConnection(request, await app.fetch(request), server);
  }

  const { Hono } = await import(dependencies.resolve("hono"));
  const app = new Hono()
    .get("/plain", (context: { text(body: string): Response }) => context.text(responseText))
    .get("/json", (context: { json(body: unknown): Response }) => context.json(fixedPayload))
    .get("/items/:id", (context: { req: { param(name: string): string }; json(body: unknown): Response }) =>
      context.json({ id: context.req.param("id"), value: 42 }));
  return async (request, server) =>
    addSampledConnection(request, await app.fetch(request), server);
}

export async function createPeerFixture(framework: PeerFramework, scenario: PeerScenario) {
  const port = await getFreePort();
  const options = { hostname: "127.0.0.1", port };
  const app = framework === "rossa" ? new Rossa({ Encoding: "none" }) : undefined;
  app?.register(PlainRoute, FixedJsonRoute, DynamicJsonRoute);
  const handler = await createPeerFetch(framework);

  return {
    workloads: [workloads[scenario]],
    listen() {
      const routes = framework === "raw-bun-native"
        ? {
            "/plain": { GET: peerResponse },
            "/json": { GET: peerResponse },
            "/items/:id": { GET: peerResponse },
          }
        : undefined;
      const server = app
        ? app.serve({ ...options, fn() {} })
        : Bun.serve({
            ...options,
            ...(routes ? { routes } : {}),
            fetch: handler ?? peerResponse,
          });
      return { url: server.url, async stop() { await server.stop(true); } };
    },
  };
}
