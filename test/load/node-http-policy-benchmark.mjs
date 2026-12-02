import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cpus, hostname, release } from "node:os";
import { runHttpGenerator } from "./node-http-generator.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const depsDir = resolve(process.env.BENCH_DEPS_DIR ?? join(here, "bench-deps/node"));
const require = createRequire(join(depsDir, "package.json"));

// Resolve framework dependencies from the isolated benchmark prefix only.
const fastify = require("fastify");
const { Controller, Get, HttpCode, Module, Post, Req, Res } = require("@nestjs/common");
require("reflect-metadata");
const { NestFactory } = require("@nestjs/core");

const warmupRequests = positiveInt("BENCH_HTTP_WARMUP_REQUESTS", 1_000);
const sampleRequests = positiveInt("BENCH_HTTP_SAMPLE_REQUESTS", 5_000);
const concurrency = positiveInt("BENCH_HTTP_CONCURRENCY", 8);
const samples = positiveInt("BENCH_HTTP_SAMPLES", 3);
if (samples < 3) throw new Error("BENCH_HTTP_SAMPLES must be at least 3");
const httpConnectionPolicy = {
  requestHeader: "Connection: close",
  reuse: false,
  profile: "reproducibility; not production-representative",
};

const validatorQuery = "id=item-17&count=3";
const validatorPayload = { id: "item-17", count: 3, active: true };
const validatorPayloadText = JSON.stringify(validatorPayload);
const controlledErrorBody = "controlled failure";
const asset = Buffer.from("A".repeat(4 * 1024));
const assetContentType = "application/octet-stream";
const textContentType = "text/plain; charset=utf-8";
const jsonContentType = "application/json; charset=utf-8";

function validateRequest(query, body) {
  return query.id === "item-17" && query.count === "3" &&
    body?.id === "item-17" && body?.count === 3 && body?.active === true;
}

function noOpMiddleware(_request, _response, next) {
  next();
}

const noOpGuard = (_request, _reply, done) => done();
const workloads = [
  { name: "five-noop-guards", path: "/policy/guard", method: "GET", expectedStatus: 200, expected: "ok", expectedContentType: textContentType },
  {
    name: "query-payload-validation",
    path: `/policy/validate?${validatorQuery}`,
    method: "POST",
    body: validatorPayloadText,
    expectedStatus: 200,
    expected: validatorPayloadText,
    expectedContentType: jsonContentType,
  },
  {
    name: "controlled-error-500",
    path: "/policy/error",
    method: "GET",
    expectedStatus: 500,
    expected: controlledErrorBody,
    expectedContentType: textContentType,
  },
  {
    name: "cached-4k-asset",
    path: "/policy/asset",
    method: "GET",
    expectedStatus: 200,
    expected: asset,
    expectedContentType: assetContentType,
  },
];

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

async function freePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not determine an available TCP port");
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return address.port;
}

async function makeFastifyServer() {
  const app = fastify({ logger: false });
  for (let step = 0; step < 5; step += 1) app.addHook("onRequest", noOpGuard);
  app.setErrorHandler((_error, _request, reply) => reply.code(500).header("content-type", textContentType).send(controlledErrorBody));
  app.get("/policy/guard", async (_request, reply) => reply.header("content-type", textContentType).send("ok"));
  app.post("/policy/validate", async (request, reply) => {
    if (!validateRequest(request.query, request.body)) return reply.code(400).send("invalid request");
    return reply.header("content-type", jsonContentType).send(validatorPayloadText);
  });
  app.get("/policy/error", async () => { throw new Error("controlled benchmark error"); });
  app.get("/policy/asset", async (_request, reply) => reply.type(assetContentType).send(asset));
  const port = await freePort();
  await app.listen({ host: "127.0.0.1", port });
  return { url: `http://127.0.0.1:${port}`, stop: () => app.close() };
}

class NestController {
  guard(_request, response) { response.setHeader("content-type", textContentType).send("ok"); }
  validate(request, response) {
    if (!validateRequest(request.query, request.body)) return response.status(400).send("invalid request");
    return response.setHeader("content-type", jsonContentType).send(validatorPayloadText);
  }
  error() { throw new Error("controlled benchmark error"); }
  asset(_request, response) { response.setHeader("content-type", assetContentType).send(asset); }
}
Controller()(NestController);
for (const [method, path] of [
  ["guard", "policy/guard"],
  ["validate", "policy/validate"],
  ["error", "policy/error"],
  ["asset", "policy/asset"],
]) {
  const descriptor = Object.getOwnPropertyDescriptor(NestController.prototype, method);
  (method === "validate" ? Post(path) : Get(path))(NestController.prototype, method, descriptor);
  if (method === "validate") HttpCode(200)(NestController.prototype, method, descriptor);
}
Req()(NestController.prototype, "guard", 0);
Res()(NestController.prototype, "guard", 1);
Req()(NestController.prototype, "validate", 0);
Res()(NestController.prototype, "validate", 1);
Req()(NestController.prototype, "asset", 0);
Res()(NestController.prototype, "asset", 1);

class NestBenchmarkModule {}
Module({ controllers: [NestController] })(NestBenchmarkModule);

async function makeNestServer() {
  const app = await NestFactory.create(NestBenchmarkModule, { logger: false });
  for (let step = 0; step < 5; step += 1) app.use(noOpMiddleware);
  app.useGlobalFilters({
    catch(_error, host) {
      const response = host.switchToHttp().getResponse();
      response.status(500).setHeader("content-type", textContentType).send(controlledErrorBody);
    },
  });
  const port = await freePort();
  await app.listen(port, "127.0.0.1");
  return { url: `http://127.0.0.1:${port}`, stop: () => app.close() };
}

async function makeServer(framework) {
  return framework === "fastify" ? makeFastifyServer() : makeNestServer();
}

async function runRequests(url, workload, total) {
  return runHttpGenerator({ url, workload, total, concurrency });
}

async function packageVersion(name) {
  let directory = dirname(require.resolve(name));
  while (directory !== dirname(directory)) {
    try {
      const manifest = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
      if (manifest.name === name) return manifest.version;
    } catch {
      // Keep walking from the resolved entry point to the owning package root.
    }
    directory = dirname(directory);
  }
  throw new Error(`Could not read installed version for ${name} under ${depsDir}`);
}

const versions = {
  fastify: await packageVersion("fastify"),
  nestCommon: await packageVersion("@nestjs/common"),
  nestCore: await packageVersion("@nestjs/core"),
  nestPlatformExpress: await packageVersion("@nestjs/platform-express"),
  express: await packageVersion("express"),
};

const reports = [];
for (const framework of ["fastify", "nestjs-express"]) {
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
        if (warmup.errors > 0 || measured.errors > 0) {
          throw new Error(`${framework}/${workload.name} sample ${sample + 1} had request errors: ${measured.firstError ?? warmup.firstError ?? "unknown request error"}`);
        }
        trialResults.push({ ...measured, warmupErrors: warmup.errors, warmupClientRecords: warmup.clientRecords });
      } finally {
        await server.stop();
      }
    }
    reports.push({
      framework,
      workload: workload.name,
      expected: {
        status: workload.expectedStatus,
        bodyBytes: Buffer.isBuffer(workload.expected) ? workload.expected.byteLength : Buffer.byteLength(workload.expected),
        contentType: workload.expectedContentType,
      },
      configuration: { warmupRequests, requestsPerSample: sampleRequests, samples, concurrency, serverPerSample: true, httpConnectionPolicy },
      startupMsMean: Number((startupMs / samples).toFixed(3)),
      results: trialResults,
    });
  }
}

let revision = "unavailable";
try {
  const { execFileSync } = await import("node:child_process");
  revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  // Benchmark output remains useful in source archives without .git metadata.
}

console.log(JSON.stringify({
  metadata: {
    commit: revision,
    node: process.version,
    os: `${process.platform}-${process.arch} ${release()}`,
    host: hostname(),
    cpu: cpus()[0]?.model ?? "unreported",
    logicalCpuCount: cpus().length,
    frameworkVersions: versions,
    configuration: { warmupRequests, requestsPerSample: sampleRequests, samples, concurrency, httpConnectionPolicy },
    fetchNote: "Each short-lived request sends Connection: close; connection reuse is disabled. This is a reproducibility profile, not production-representative.",
    workloadDefinitions: {
      "five-noop-guards": "Five empty middleware/hook steps are installed globally and therefore run on every workload path.",
      "query-payload-validation": `POST query ${validatorQuery} and JSON ${validatorPayloadText}; shared predicate returns the same JSON payload only for exact values.`,
      "controlled-error-500": `Deliberate exception normalized to HTTP 500 and exact body ${controlledErrorBody}.`,
      "cached-4k-asset": `In-memory ${asset.length}-byte fixed asset; ${assetContentType}; exact bytes and content type validated. This does not qualify filesystem or framework static-file APIs.`,
    },
    measurementVersion: 2,
    measurement: "Each warm-up and measured localhost client batch runs in a child process; request latency records and CPU/RSS cover the generator child only. Parent/server CPU and RSS are not measured.",
    parentServerMetrics: { measured: false, note: "Framework server remains in the parent process; startup time is reported separately." },
    runtimeNote: "Node.js HTTP stack results (Fastify and NestJS default Express adapter) are reported separately from Bun-run comparisons. Cross-runtime equivalence or identical internal implementation is not claimed.",
  },
  reports,
}, null, 2));

if (reports.length !== 8 || reports.some((report) => report.results.length !== 3 || report.results.some((result) => result.errors > 0 || result.warmupErrors > 0))) {
  process.exitCode = 1;
}
