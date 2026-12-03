import { createGuard, Methods, Rossa, route, use } from "../../../src/index";
import type { ctx } from "../../../src/http/ctx";
import type { Workload } from "../bun-http-generator";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { getFreePort } from "../../free-port";
import { createPeerFixture, peerWorkloadScenarios, type PeerScenario } from "./peer-fixture";
export type { Workload } from "../bun-http-generator";

export const guardCounts = [0, 1, 5] as const;
export type GuardCount = (typeof guardCounts)[number];
export type FrameworkId = "rossa" | "raw-bun-fetch" | "raw-bun-native" | "elysia" | "hono";
type ExistingScenarioId = "plain-text" | "fixed-json" | "cached-json" | "dynamic-json" | "guarded-json" | "unguarded-json" | "local-guarded-json" | "async-text" | "mixed" | "compression" | "route-count";
export type ScenarioId = ExistingScenarioId | PeerScenario;

export type FixtureConfig = {
  framework: FrameworkId;
  scenario: ScenarioId | string;
  settings?: {
    guardCount?: GuardCount;
    routeCount?: 1 | 10 | 100 | 500;
    position?: "early" | "middle" | "late" | "miss";
    method?: "GET" | "POST";
    overlapMethods?: boolean;
    size?: 512 | 1024 | 2048;
    encoding?: "identity" | "gzip" | "br";
  };
  /** Enable guard trace collection for parity tests; leave unset for measurements. */
  traceGuards?: boolean;
  /** Compatibility shorthand for the architect's original guarded-json seed. */
  guardCount?: GuardCount;
};

export type ListenerFixture = {
  /** Requests and corresponding expectations in deterministic request order. */
  workloads: readonly Workload[];
  /** Optional setup-time trace sink, exposed so parity tests can inspect guard order. */
  guardTrace?: string[];
  listen(): { url: URL; stop(): Promise<void> };
};

export const guardedJsonRequest = {
  path: "/guards",
  method: "GET",
  expectedStatus: 200,
  expectedBody: '{"ok":true,"value":42}',
  expectedContentType: "application/json; charset=utf-8",
} as const satisfies Workload;

const payload = Object.freeze({ ok: true, value: 42 });
const fixedJson = JSON.stringify(payload);
const text = "ok";
/**
 * Mirrors the response builder's default compression threshold. Bodies below
 * this size stay identity when the client allows it, so the raw-Bun control
 * must apply the same policy to remain an equivalent workload. Exported so
 * tests derive compression expectations from the same value.
 */
export const COMPRESSION_FIXTURE_MIN_BYTES = 2048;
const textType = "text/plain;charset=utf-8";
const jsonType = "application/json; charset=utf-8";
const noCompression = "identity";

type GuardTrace = string[];

function makeGuard(trace?: GuardTrace, label = "global") {
  return createGuard<void>(async (_ctx, next) => {
    trace?.push(`${label}:before`);
    const response = await next();
    trace?.push(`${label}:after`);
    return response;
  })();
}

function response(body: string, contentType = textType, headers?: HeadersInit): Response {
  const resultHeaders = new Headers(headers);
  resultHeaders.set("content-type", contentType);
  return new Response(body, { status: 200, headers: resultHeaders });
}

function compressedResponse(body: string, encoding: "identity" | "gzip" | "br"): Response {
  if (encoding === "identity" || body.length < COMPRESSION_FIXTURE_MIN_BYTES) return response(body);
  const raw = new TextEncoder().encode(body);
  const bytes = encoding === "gzip" ? gzipSync(raw) : brotliCompressSync(raw);
  return new Response(bytes, { headers: { "content-type": textType, "content-encoding": encoding, vary: "Accept-Encoding" } });
}

function jsonResponse(): Response {
  // Match Rossa's res.json path: fixed JSON is encoded for each request.
  return response(JSON.stringify(payload), jsonType);
}

function addConnectionId(responseValue: Response, enabled: boolean, address: { address: string; port: number } | null): Response {
  if (!enabled || !address) return responseValue;
  const headers = new Headers(responseValue.headers);
  headers.set("x-fixture-connection-id", JSON.stringify([address.address, address.port]));
  return new Response(responseValue.body, { status: responseValue.status, statusText: responseValue.statusText, headers });
}

function connectionIdGuard() {
  return createGuard<void>(async (context, next) => {
    const result = await next();
    return addConnectionId(result, context.req.header("x-fixture-connection-id") === "1", context.req.ip);
  })();
}

export function createGuardedJsonApp(guardCount: GuardCount, trace?: GuardTrace): Rossa {
  const app = new Rossa({ Encoding: "none" });
  app.use(...Array.from({ length: guardCount }, (_, index) => makeGuard(trace, `global-${index + 1}`)));
  app.register(GuardedJsonRoute);
  return app;
}

@route(guardedJsonRequest.path)
class GuardedJsonRoute extends Methods {
  get({ res }: ctx): Response {
    return res.json(payload);
  }
}

function routeWorkloads(count: 1 | 10 | 100 | 500, method: "GET" | "POST", overlap: boolean, selectedPosition?: "early" | "middle" | "late" | "miss"): Workload[] {
  const target = (position: "early" | "middle" | "late" | "miss") => {
    if (position === "miss") return `/routes/${count}/missing`;
    const index = position === "early" ? 0 : position === "middle" ? Math.floor((count - 1) / 2) : count - 1;
    return `/routes/${count}/${index}`;
  };
  return (selectedPosition ? [selectedPosition] : ["early", "middle", "late", "miss"] as const).flatMap((position) =>
    (overlap ? [method, method === "GET" ? "POST" : "GET"] as const : [method] as const).map((selectedMethod) => ({
      path: target(position), method: selectedMethod,
      expectedStatus: position === "miss" ? 404 : 200,
      expectedBody: position === "miss" ? "" : "route",
      ...(position === "miss" ? {} : { expectedContentType: textType }),
    })),
  );
}

function selected(config: FixtureConfig): { count: GuardCount; routeCount: 1 | 10 | 100 | 500; method: "GET" | "POST"; size: 512 | 1024 | 2048; encoding: "identity" | "gzip" | "br" } {
  const settings = config.settings ?? {};
  return {
    count: settings.guardCount ?? config.guardCount ?? 0,
    routeCount: settings.routeCount ?? 10,
    method: settings.method ?? "GET",
    size: settings.size ?? 2048,
    encoding: settings.encoding ?? "identity",
  };
}

/** Valid framework/scenario pairs live here so startup errors are explicit and stable. */
export const supportedScenarios: Readonly<Record<FrameworkId, readonly ScenarioId[]>> = Object.freeze({
  rossa: ["plain-text", "fixed-json", "cached-json", "dynamic-json", "guarded-json", "unguarded-json", "local-guarded-json", "async-text", "mixed", "compression", "route-count", ...Object.values(peerWorkloadScenarios)],
  "raw-bun-fetch": ["plain-text", "fixed-json", "cached-json", "dynamic-json", "guarded-json", "unguarded-json", "local-guarded-json", "async-text", "mixed", "compression", "route-count", ...Object.values(peerWorkloadScenarios)],
  "raw-bun-native": ["plain-text", "fixed-json", "cached-json", "dynamic-json", "guarded-json", "local-guarded-json", "async-text", "mixed", "compression", "route-count", ...Object.values(peerWorkloadScenarios)],
  // Their lifecycle hooks do not implement the same before/after next() guard
  // chain as Rossa; reject guarded workloads rather than score different work.
  elysia: ["plain-text", "fixed-json", "cached-json", "dynamic-json", "async-text", "compression", "route-count", ...Object.values(peerWorkloadScenarios)],
  hono: ["plain-text", "fixed-json", "cached-json", "dynamic-json", "async-text", "compression", "route-count", ...Object.values(peerWorkloadScenarios)],
});

function makeWorkloads(scenario: ExistingScenarioId, config: FixtureConfig): Workload[] {
  const { count, routeCount, method, size, encoding } = selected(config);
  switch (scenario) {
    case "plain-text": return [{ path: "/plain", method: "GET", expectedStatus: 200, expectedBody: text, expectedContentType: textType }];
    case "fixed-json": return [{ path: "/json", method: "GET", expectedStatus: 200, expectedBody: fixedJson, expectedContentType: jsonType }];
    case "cached-json": return [{ path: "/json-cached", method: "GET", expectedStatus: 200, expectedBody: fixedJson, expectedContentType: jsonType }];
    case "dynamic-json": return [{ path: "/items/item-17", method: "GET", expectedStatus: 200, expectedBody: '{"id":"item-17"}', expectedContentType: jsonType }];
    case "guarded-json": return [{ ...guardedJsonRequest, path: "/guards", expectedHeaders: { "x-guard-count": String(count) } }];
    case "unguarded-json": return [{ path: "/unguarded", method: "GET", expectedStatus: 200, expectedBody: fixedJson, expectedContentType: jsonType }];
    case "local-guarded-json": return [{ ...guardedJsonRequest, path: "/local-guards", expectedHeaders: { "x-guard-count": String(count) } }];
    case "async-text": return [{ path: "/async", method: "GET", expectedStatus: 200, expectedBody: "async", expectedContentType: textType }];
    case "mixed": return [
      { path: "/plain", method: "GET", expectedStatus: 200, expectedBody: text, expectedContentType: textType },
      { path: "/json", method: "GET", expectedStatus: 200, expectedBody: fixedJson, expectedContentType: jsonType },
      { path: "/items/item-17", method: "GET", expectedStatus: 200, expectedBody: '{"id":"item-17"}', expectedContentType: jsonType },
      { ...guardedJsonRequest, path: "/guards", expectedHeaders: { "x-guard-count": "1" } },
      { path: "/async", method: "GET", expectedStatus: 200, expectedBody: "async", expectedContentType: textType },
    ];
    case "compression": {
      const body = "x".repeat(size);
      // The default policy keeps bodies below ~2 KiB identity when the client
      // allows it, so the expectation follows the size, not just the request.
      const compressed = encoding !== "identity" && body.length >= COMPRESSION_FIXTURE_MIN_BYTES;
      return [{ path: `/compression/${size}`, method: "GET", requestHeaders: { "accept-encoding": encoding }, expectedStatus: 200, expectedBody: body,
        expectedContentType: "text/plain;charset=utf-8", expectedHeaders: compressed ? { "content-encoding": encoding } : {} }];
    }
    case "route-count": return routeWorkloads(routeCount, method, config.settings?.overlapMethods ?? false, config.settings?.position);
  }
}

function routeTerminal(path: string, method: "GET" | "POST", overlap = false) {
  class Terminal extends Methods {}
  const handler = ({ res }: ctx) => res.text("route");
  Object.defineProperty(Terminal.prototype, method.toLowerCase(), { value: handler });
  if (overlap) Object.defineProperty(Terminal.prototype, method === "GET" ? "post" : "get", { value: handler });
  (route(path) as unknown as (target: typeof Terminal, context: { kind: "class" }) => void)(Terminal, { kind: "class" });
  return Terminal;
}

function createRossa(config: FixtureConfig, scenario: ScenarioId, workloads: Workload[], trace?: GuardTrace): Rossa {
  const settings = selected(config);
  const encoding = scenario === "compression" ? settings.encoding === "identity" ? "none" : settings.encoding : "none";
  const app = new Rossa({ Encoding: encoding });
  // The unguarded scenario must exercise C2's zero-global-guard fast path, so
  // it also skips the connection-id guard used only by the harness.
  if (scenario !== "unguarded-json") app.use(connectionIdGuard());
  const count = scenario === "guarded-json" || scenario === "local-guarded-json" ? settings.count : scenario === "mixed" ? 1 : 0;
  if (scenario !== "local-guarded-json") app.use(...Array.from({ length: count }, (_, index) => makeGuard(trace, `global-${index + 1}`)));

  if (scenario === "route-count") {
    const controllers = Array.from({ length: settings.routeCount }, (_, index) => routeTerminal(`/routes/${settings.routeCount}/${index}`, settings.method, config.settings?.overlapMethods));
    app.register(...controllers);
  } else {
    const localCount = scenario === "local-guarded-json" ? settings.count : 0;
    const routes: (typeof Methods)[] = [];
    const custom = (path: string, method: "GET" | "POST", handler: (context: ctx) => Response | Promise<Response>) => {
      class Custom extends Methods {}
      Object.defineProperty(Custom.prototype, method.toLowerCase(), { value: handler });
      (route(path) as unknown as (target: typeof Custom, context: { kind: "class" }) => void)(Custom, { kind: "class" });
      if (scenario === "local-guarded-json" && localCount) (use(...Array.from({ length: localCount }, (_, index) => makeGuard(trace, `local-${index + 1}`))) as unknown as (target: typeof Custom, context: { kind: "class" }) => void)(Custom, { kind: "class" });
      routes.push(Custom);
    };
    for (const workload of workloads) {
      const path = workload.path.replace(/^\/items\/[^/]+$/, "/items/:id");
      if (path.startsWith("/compression/")) custom(path, "GET", ({ req, res }) => {
        const output = res.text("x".repeat(settings.size));
        return output;
      });
      else if (path === "/unguarded") custom(path, "GET", ({ res }) => res.json(payload));
      else if (path === "/guards" || path === "/local-guards") custom(path, "GET", ({ res }) => res.header({ "x-guard-count": String(count) }).json(payload));
      else if (path === "/json") custom(path, "GET", ({ res }) => res.json(payload));
      else if (path === "/json-cached") custom(path, "GET", () => new Response(fixedJson, { headers: { "content-type": jsonType } }));
      else if (path === "/items/:id") custom(path, "GET", ({ params, res }) => res.json({ id: params.id }));
      else if (path === "/async") custom(path, "GET", async ({ res }) => { await Promise.resolve(); return res.text("async"); });
      else if (path === "/plain") custom(path, "GET", ({ res }) => res.text("ok"));
    }
    app.register(...routes);
  }
  return app;
}

function requestPath(path: string, url: URL): string {
  const pathname = path.replace(/^\/items\/[^/]+$/, "/items/:id");
  return pathname.replace(":id", url.pathname.split("/").at(-1) ?? "");
}

function makeFetchHandler(scenario: ScenarioId, config: FixtureConfig, workloads: Workload[]): (request: Request) => Response | Promise<Response> {
  const settings = selected(config);
  const routeCount = scenario === "route-count" ? settings.routeCount : 0;
  const globalCount = scenario === "guarded-json" || scenario === "local-guarded-json" ? settings.count : scenario === "mixed" ? 1 : 0;
  const dispatch = async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname;
    const match = (expected: string) => path === expected || (expected.endsWith(":id") && path.startsWith(expected.slice(0, -3)));
    const work = workloads.find((candidate) => match(requestPath(candidate.path, url)) && (candidate.method ?? "GET") === request.method);
    if (scenario === "route-count") {
      const routePrefix = `/routes/${routeCount}/`;
      const id = path.startsWith(routePrefix) ? Number(path.slice(routePrefix.length)) : -1;
      if (!Number.isInteger(id) || id < 0 || id >= routeCount || (request.method !== settings.method && !config.settings?.overlapMethods)) return new Response(null, { status: 404 });
      return response("route");
    }
    if (!work) return new Response(null, { status: 404 });
    if (scenario === "unguarded-json") return response(JSON.stringify(payload), jsonType);
    if (scenario === "dynamic-json" || (scenario === "mixed" && path.startsWith("/items/"))) return response(JSON.stringify({ id: path.split("/").at(-1) }), jsonType);
    if ((scenario === "guarded-json" && path === "/guards") || (scenario === "local-guarded-json" && path === "/local-guards")) return response(JSON.stringify(payload), jsonType, { "x-guard-count": String(globalCount) });
    if (scenario === "fixed-json" || scenario === "guarded-json" || scenario === "local-guarded-json" || (scenario === "mixed" && path === "/json")) return jsonResponse();
    if (scenario === "cached-json") return new Response(fixedJson, { headers: { "content-type": jsonType } });
    if (scenario === "async-text") { await Promise.resolve(); return response("async"); }
    if (scenario === "compression") return compressedResponse("x".repeat(settings.size), settings.encoding);
    if (path === "/plain") return response("ok");
    if (path === "/guards") return response(JSON.stringify(payload), jsonType, { "x-guard-count": String(globalCount) });
    return response("async");
  };
  const global = scenario !== "local-guarded-json";
  return async (request) => {
    const applies = global || (scenario === "local-guarded-json" && new URL(request.url).pathname === "/local-guards");
    const count = applies ? globalCount : 0;
    let next = () => dispatch(request);
    for (let index = 0; index < count; index += 1) {
      const downstream = next;
      next = async () => { await Promise.resolve(); const result = await downstream(); await Promise.resolve(); return result; };
    }
    return next();
  };
}

async function createPeerHandler(framework: "elysia" | "hono", scenario: ScenarioId, config: FixtureConfig, workloads: Workload[], fetchHandler: (request: Request) => Response | Promise<Response>): Promise<(request: Request) => Response | Promise<Response>> {
  const requireFromDeps = createRequire(resolve("test/load/bench-deps/bun", "package.json"));
  if (framework === "elysia") {
    const { Elysia } = await import(requireFromDeps.resolve("elysia"));
    const app = new Elysia();
    const guardedCount = scenario === "guarded-json" || scenario === "local-guarded-json" ? selected(config).count : scenario === "mixed" ? 1 : 0;
    if (scenario !== "local-guarded-json") for (let index = 0; index < guardedCount; index += 1) app.onBeforeHandle(async () => { await Promise.resolve(); });
    for (const { path, method = "GET" } of routesFor(scenario, config, workloads)) {
      const routeMethod = method.toLowerCase();
      app.route(routeMethod, path, ({ request }: { request: Request }) => fetchHandler(request));
    }
    app.all("/*", ({ request }: { request: Request }) => fetchHandler(request));
    return app.fetch;
  }
  const { Hono } = await import(requireFromDeps.resolve("hono"));
  const app = new Hono();
  const guardedCount = scenario === "guarded-json" || scenario === "local-guarded-json" ? selected(config).count : scenario === "mixed" ? 1 : 0;
  if (scenario !== "local-guarded-json") for (let index = 0; index < guardedCount; index += 1) app.use("*", async (_context: unknown, next: () => Promise<void>) => { await next(); });
  for (const { path, method = "GET" } of routesFor(scenario, config, workloads)) {
    app.on(method, path, (context: { req: { raw: Request } }) => fetchHandler(context.req.raw));
  }
  app.all("*", (context: { req: { raw: Request } }) => fetchHandler(context.req.raw));
  return app.fetch;
}

function routesFor(scenario: ScenarioId, config: FixtureConfig, workloads: Workload[]): Array<{ path: string; method: "GET" | "POST" }> {
  if (scenario === "route-count") {
    const { routeCount, method } = selected(config);
    return Array.from({ length: routeCount }, (_, index) => {
      const path = `/routes/${routeCount}/${index}`;
      return config.settings?.overlapMethods
        ? [{ path, method }, { path, method: method === "GET" ? "POST" as const : "GET" as const }]
        : [{ path, method }];
    }).flat();
  }
  return workloads.map(({ path, method = "GET" }) => ({ path: path.replace(/^\/items\/[^/]+$/, "/items/:id"), method }));
}

export async function createListenerFixture(config: FixtureConfig): Promise<ListenerFixture> {
  if (!(config.framework in supportedScenarios) || !supportedScenarios[config.framework as FrameworkId]?.includes(config.scenario as ScenarioId)) {
    throw new Error(`Unsupported HTTP fixture: ${config.framework}/${config.scenario}`);
  }
  const scenario = config.scenario as ScenarioId;
  if ((Object.values(peerWorkloadScenarios) as string[]).includes(scenario)) {
    return createPeerFixture(config.framework, scenario as PeerScenario);
  }
  const workloads = makeWorkloads(scenario as ExistingScenarioId, config);
  const handler = config.framework === "rossa" ? undefined : config.framework === "elysia" || config.framework === "hono"
    ? await createPeerHandler(config.framework, scenario, config, workloads, makeFetchHandler(scenario, config, workloads))
    : makeFetchHandler(scenario, config, workloads);
  const guardTrace = config.framework === "rossa" && config.traceGuards && (scenario === "guarded-json" || scenario === "local-guarded-json" || scenario === "mixed") ? [] : undefined;
  const app = config.framework === "rossa" ? createRossa(config, scenario, workloads, guardTrace) : undefined;
  // Bun 1.4.5 rejects port 0 on macOS, so reserve a free loopback port during
  // async fixture setup and bind the listener synchronously in listen().
  const port = await getFreePort();
  return {
    workloads,
    ...(guardTrace === undefined ? {} : { guardTrace }),
    listen() {
      const options = { hostname: "127.0.0.1", port };
      // The unguarded scenario omits all per-request guard work, including the
      // harness-only connection-id response header, in both frameworks.
      const instrumentConnection = scenario !== "unguarded-json";
      const respond = async (request: Request, server: Bun.Server<unknown>) => instrumentConnection
        ? addConnectionId(await handler!(request), request.headers.get("x-fixture-connection-id") === "1", server.requestIP(request))
        : handler!(request);
      const server = app
        ? app.serve({ ...options, fn() {} })
        : config.framework === "raw-bun-native"
          ? Bun.serve({ ...options, routes: nativeRoutes(scenario, config, workloads, respond), fetch: respond })
          : Bun.serve({ ...options, fetch: respond });
      return { url: server.url, async stop() { await server.stop(true); } };
    },
  };
}

function nativeRoutes(scenario: ScenarioId, config: FixtureConfig, workloads: Workload[], handler: (request: Request, server: Bun.Server<unknown>) => Response | Promise<Response>): Bun.Serve.Routes<unknown, string> {
  type NativeHandler = (request: Request, server?: Bun.Server<unknown>) => Response | Promise<Response>;
  const invoke: NativeHandler = (request, server) => {
    if (!server) throw new Error("Bun route handler did not provide its server instance");
    return handler(request, server);
  };
  const result: Record<string, { GET?: NativeHandler; POST?: NativeHandler }> = {};
  if (scenario === "route-count") {
    const { routeCount, method } = selected(config);
    for (let index = 0; index < routeCount; index += 1) {
      const path = `/routes/${routeCount}/${index}`;
      result[path] = { [method]: invoke };
      if (config.settings?.overlapMethods) result[path]![method === "GET" ? "POST" : "GET"] = invoke;
    }
  } else {
    for (const workload of workloads) {
      const path = workload.path.replace(/^\/items\/[^/]+$/, "/items/item-17");
      const method = workload.method === "POST" ? "POST" : "GET";
      result[path] ??= {};
      result[path]![method] = invoke;
    }
  }
  return result as Bun.Serve.Routes<unknown, string>;
}
