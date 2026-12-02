import { Rossa, Methods, route, createGuard, errorHandler } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";
import { cpus, hostname, release } from "node:os";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { runHttpGenerator, runGeneratorChildFromArgv, type Workload as GeneratorWorkload } from "./bun-http-generator";

if (process.argv[2] === "--http-generator-child") {
  await runGeneratorChildFromArgv();
  process.exit(0);
}

const warmupRequests = positiveInt("BENCH_HTTP_WARMUP_REQUESTS", 1_000);
const sampleRequests = positiveInt("BENCH_HTTP_SAMPLE_REQUESTS", 5_000);
const concurrency = positiveInt("BENCH_HTTP_CONCURRENCY", 8);
const samples = positiveInt("BENCH_HTTP_SAMPLES", 3);
const generatorTimeoutMs = positiveInt("BENCH_HTTP_GENERATOR_TIMEOUT_MS", 300_000);
if (samples !== 3) throw new Error("This qualification requires exactly 3 samples");
const connectionPolicy = "Connection: close";

const depsDir = resolve(process.env.BENCH_DEPS_DIR ?? "test/load/bench-deps/bun");
const requireFromDeps = createRequire(resolve(depsDir, "package.json"));
const { Elysia } = await import(requireFromDeps.resolve("elysia"));
const { Hono } = await import(requireFromDeps.resolve("hono"));

type Framework = "raw-bun-serve" | "rossa" | "elysia" | "hono";
type Workload = GeneratorWorkload & {
  name: string;
  path: string;
  method: "GET" | "POST";
  body?: string;
  expectedStatus: number;
  expectedBody: string;
  expectedContentType: string;
};
type ServerHandle = { url: string; stop: () => Promise<void> };

const payloadText = JSON.stringify({ id: "item-17", count: 3, active: true });
const assetBytes = new TextEncoder().encode("A".repeat(4 * 1024));
const assetText = new TextDecoder().decode(assetBytes);
const errorBody = "controlled failure";
const workloads: Workload[] = [
  { name: "five-noop-guards", path: "/guards", method: "GET", expectedStatus: 200, expectedBody: "ok", expectedContentType: "text/plain;charset=utf-8" },
  { name: "query-payload-validation", path: "/validate?id=item-17&count=3", method: "POST", body: payloadText, expectedStatus: 200, expectedBody: payloadText, expectedContentType: "application/json" },
  { name: "controlled-error-500", path: "/error", method: "GET", expectedStatus: 500, expectedBody: errorBody, expectedContentType: "text/plain;charset=utf-8" },
  { name: "cached-4k-asset", path: "/asset", method: "GET", expectedStatus: 200, expectedBody: assetText, expectedContentType: "application/octet-stream" },
];

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

function response(status: number, body: string | ArrayBuffer, contentType: string): Response {
  return new Response(body, { status, headers: { "content-type": contentType } });
}

function validateQueryAndPayload(request: Request): Promise<Response> {
  return request.json().then((value: unknown) => {
    const query = new URL(request.url).searchParams;
    const body = value as { id?: unknown; count?: unknown; active?: unknown };
    if (query.get("id") !== "item-17" || query.get("count") !== "3" ||
        body.id !== "item-17" || body.count !== 3 || body.active !== true) {
      return response(400, "invalid request", "text/plain;charset=utf-8");
    }
    return response(200, payloadText, "application/json");
  });
}

function normalizedError(): Response {
  return response(500, errorBody, "text/plain;charset=utf-8");
}

function handle(request: Request): Response | Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path === "/guards") return response(200, "ok", "text/plain;charset=utf-8");
  if (path === "/validate") return validateQueryAndPayload(request);
  if (path === "/error") throw new Error("benchmark controlled error");
  if (path === "/asset") return response(200, assetBytes.slice().buffer, "application/octet-stream");
  return response(404, "Not Found", "text/plain;charset=utf-8");
}

function rawWithFiveNoopMiddleware(request: Request): Response | Promise<Response> {
  let dispatch = () => handle(request);
  for (let index = 0; index < 5; index += 1) {
    const next = dispatch;
    dispatch = () => next();
  }
  try {
    const result = dispatch();
    return result instanceof Promise ? result.catch(() => normalizedError()) : result;
  } catch {
    return normalizedError();
  }
}

function noopGuard() {
  return createGuard<void>(async (_context, next) => await next())();
}

@route("/guards")
class GuardsRoute extends Methods { get(): Response { return handle(new Request("http://localhost/guards")) as Response; } }
@route("/validate")
class ValidateRoute extends Methods { post({ req }: ctx): Promise<Response> { return validateQueryAndPayload(req.request); } }
@route("/error")
class ErrorRoute extends Methods { get(): never { throw new Error("benchmark controlled error"); } }
@route("/asset")
class AssetRoute extends Methods { get(): Response { return response(200, assetBytes.slice().buffer, "application/octet-stream"); } }

function makeFetchApp(framework: "elysia" | "hono") {
  if (framework === "elysia") {
    let app = new Elysia().onError(() => normalizedError());
    for (let index = 0; index < 5; index += 1) app = app.onBeforeHandle(() => undefined);
    return app
      .get("/guards", () => response(200, "ok", "text/plain;charset=utf-8"))
      .post("/validate", ({ request }: { request: Request }) => validateQueryAndPayload(request))
      .get("/error", () => { throw new Error("benchmark controlled error"); })
      .get("/asset", () => response(200, assetBytes.slice().buffer, "application/octet-stream"))
      .fetch;
  }
  const app = new Hono();
  for (let index = 0; index < 5; index += 1) app.use("*", async (_context: any, next: () => Promise<void>) => { await next(); });
  app.get("/guards", (c: any) => c.body("ok", 200, { "content-type": "text/plain;charset=utf-8" }));
  app.post("/validate", (c: any) => validateQueryAndPayload(c.req.raw));
  app.onError(() => normalizedError());
  app.get("/error", () => { throw new Error("benchmark controlled error"); });
  app.get("/asset", () => response(200, assetBytes.slice().buffer, "application/octet-stream"));
  return app.fetch;
}

async function makeServer(framework: Framework): Promise<ServerHandle> {
  const port = await getFreePort();
  if (framework === "rossa") {
    const app = new Rossa({ Encoding: "none" });
    app.use(errorHandler({ onError: async () => normalizedError() }), noopGuard(), noopGuard(), noopGuard(), noopGuard(), noopGuard());
    app.register(GuardsRoute, ValidateRoute, ErrorRoute, AssetRoute);
    const server = app.serve({ hostname: "127.0.0.1", port });
    return { url: server.url.href, stop: async () => { await server.stop(true); } };
  }
  const fetch = framework === "raw-bun-serve" ? rawWithFiveNoopMiddleware : makeFetchApp(framework);
  const server = Bun.serve({ hostname: "127.0.0.1", port, fetch });
  return { url: server.url.href, stop: async () => { await server.stop(true); } };
}

async function runRequests(url: string, workload: Workload, total: number) {
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  const result = await runHttpGenerator(url, workload, total, concurrency, generatorTimeoutMs);
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;
  return {
    ...result,
    parentServerCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
    parentServerRssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
    parentServerRssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
  };
}

async function packageVersion(name: string): Promise<string> {
  const packagePath = resolve(depsDir, "node_modules", name, "package.json");
  const pkg = JSON.parse(await readFile(packagePath, "utf8"));
  return pkg.version;
}

const rootPackage = JSON.parse(await readFile(resolve(import.meta.dir, "../../package.json"), "utf8"));
const versions = { elysia: await packageVersion("elysia"), hono: await packageVersion("hono") };
const reports = [];
for (const framework of ["raw-bun-serve", "rossa", "elysia", "hono"] as const) {
  for (const workload of workloads) {
    const trialResults = [];
    let startupMs = 0;
    for (let sample = 0; sample < samples; sample += 1) {
      const startupStarted = performance.now();
      const server = await makeServer(framework);
      startupMs += performance.now() - startupStarted;
      try {
        const warmup = await runRequests(server.url, workload, warmupRequests);
        const measured = await runRequests(server.url, workload, sampleRequests);
        trialResults.push({ ...measured, warmupErrors: warmup.errors, warmup });
      } finally {
        await server.stop();
      }
    }
    reports.push({
      framework,
      workload: workload.name,
      expected: { status: workload.expectedStatus, bodyBytes: new TextEncoder().encode(workload.expectedBody).byteLength, contentType: workload.expectedContentType },
      configuration: { warmupRequests, requestsPerSample: sampleRequests, samples, concurrency, generatorTimeoutMs, serverPerSample: true, connectionPolicy },
      startupMsMean: Number((startupMs / samples).toFixed(3)),
      results: trialResults,
    });
  }
}

console.log(JSON.stringify({
  metadata: {
    benchmarkSchemaVersion: 2,
    commit: Bun.spawnSync(["git", "rev-parse", "HEAD"], { stdout: "pipe" }).stdout.toString().trim(),
    bun: Bun.version,
    rossa: rootPackage.version,
    frameworks: versions,
    os: `${process.platform}-${process.arch} ${release()}`,
    host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported",
    logicalCpuCount: cpus().length,
    resourceMeasurement: "Server runs in the parent process; each warm-up and measured localhost client batch runs in a separate Bun child. parentServer CPU/RSS describe the parent process during the batch; generator CPU/RSS describe the client child. Elysia and Hono use Bun.serve as the common HTTP server wrapper.",
    assetQualification: "Cached in-memory 4 KiB response with fixed bytes/content type; this does not qualify disk I/O or framework static-file APIs.",
    guardQualification: "Five no-op middleware/guard steps are installed globally and therefore run on every workload path.",
  },
  reports,
}, null, 2));

if (reports.length !== 16 || reports.some((report) => report.results.length !== 3 || report.results.some((result) => result.errors > 0 || result.warmupErrors > 0))) process.exitCode = 1;
