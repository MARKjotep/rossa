import { Rossa, Methods, route } from "../../src/index";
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
if (samples < 3) throw new Error("BENCH_HTTP_SAMPLES must be at least 3");

const depsDir = resolve(process.env.BENCH_DEPS_DIR ?? "test/load/bench-deps/bun");
const requireFromDeps = createRequire(resolve(depsDir, "package.json"));
const { Elysia } = await import(requireFromDeps.resolve("elysia"));
const { Hono } = await import(requireFromDeps.resolve("hono"));

const payload = { ok: true, id: "123", value: 42 };
const payloadText = JSON.stringify(payload);
const connectionPolicy = "Connection: close";
@route("/plain")
class PlainRoute extends Methods {
  get({ res }: ctx): Response { return res.text("ok"); }
}

@route("/json")
class JsonRoute extends Methods {
  get({ res }: ctx): Response { return res.json(payload); }
}

@route("/items/:id")
class DynamicRoute extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ id: params.id, value: 42 });
  }
}

type Workload = GeneratorWorkload & { name: string; expected: string };
const workloads: Workload[] = [
  { name: "plain-text", path: "/plain", expected: "ok" },
  { name: "json-fixed-route", path: "/json", expected: payloadText },
  { name: "dynamic-json-route", path: "/items/123", expected: '{"id":"123","value":42}' },
];

type Framework = "raw-bun-serve" | "rossa" | "elysia" | "hono";
type ServerHandle = { url: string; stop: () => Promise<void> };

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

async function frameworkFetch(framework: Framework): Promise<((request: Request) => Response | Promise<Response>) | undefined> {
  if (framework === "elysia") {
    const app = new Elysia()
      .get("/plain", () => "ok")
      .get("/json", () => payload)
      .get("/items/:id", ({ params }: { params: { id: string } }) => ({ id: params.id, value: 42 }));
    return app.fetch;
  }
  if (framework === "hono") {
    const app = new Hono()
      .get("/plain", (c: any) => c.text("ok"))
      .get("/json", (c: any) => c.json(payload))
      .get("/items/:id", (c: any) => c.json({ id: c.req.param("id"), value: 42 }));
    return app.fetch;
  }
  return undefined;
}

async function makeServer(framework: Framework): Promise<ServerHandle> {
  const port = await getFreePort();
  if (framework === "rossa") {
    const app = new Rossa({ Encoding: "none" });
    app.register(PlainRoute, JsonRoute, DynamicRoute);
    const server = app.serve({ hostname: "127.0.0.1", port });
    return { url: server.url.href, stop: async () => { await server.stop(true); } };
  }

  const fetchHandler = framework === "raw-bun-serve" ? undefined : await frameworkFetch(framework);
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    fetch: fetchHandler ?? ((request) => {
      const url = new URL(request.url);
      if (url.pathname === "/plain") return new Response("ok", { headers: { "content-type": "text/plain;charset=utf-8" } });
      if (url.pathname === "/json") return Response.json(payload);
      const item = /^\/items\/([^/]+)$/.exec(url.pathname);
      if (item) return Response.json({ id: item[1], value: 42 });
      return new Response("Not Found", { status: 404 });
    }),
  });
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
        trialResults.push({
          ...(await runRequests(server.url, workload, sampleRequests)),
          warmup,
        });
      } finally {
        await server.stop();
      }
    }
    reports.push({
      framework,
      workload: workload.name,
      configuration: { warmupRequests, requestsPerSample: sampleRequests, samples, concurrency, generatorTimeoutMs, connectionPolicy },
      startupMsMean: Number((startupMs / samples).toFixed(3)),
      results: trialResults,
    });
  }
}

const rootPackage = JSON.parse(await readFile(resolve(import.meta.dir, "../../package.json"), "utf8"));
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
    resourceMeasurement: "Server runs in the parent process; each warm-up and measured localhost client batch runs in a separate Bun child. parentServer CPU/RSS describe the parent process during the batch; generator CPU/RSS describe the client child. Frameworks use Bun.serve as the common HTTP server wrapper.",
    runtimeNote: "Short-lived benchmark requests send Connection: close to disable connection reuse. This reproducibility profile is not production-representative.",
  },
  reports,
}, null, 2));

if (reports.some((report) => report.results.some((result) => result.errors > 0 || result.warmup.errors > 0))) process.exitCode = 1;
