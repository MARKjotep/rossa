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

// Resolve all framework dependencies from the isolated benchmark prefix only.
const fastify = require("fastify");
const { Controller, Get, Module, Param } = require("@nestjs/common");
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

const payload = { ok: true, id: "123", value: 42 };
const payloadText = JSON.stringify(payload);
const workloads = [
  { name: "plain-text", path: "/plain", expected: "ok" },
  { name: "json-fixed-route", path: "/json", expected: payloadText },
  { name: "dynamic-json-route", path: "/items/123", expected: '{"id":"123","value":42}' },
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
  app.get("/plain", async (_request, reply) => reply.type("text/plain; charset=utf-8").send("ok"));
  app.get("/json", async () => payload);
  app.get("/items/:id", async (request) => ({ id: request.params.id, value: 42 }));
  const port = await freePort();
  await app.listen({ host: "127.0.0.1", port });
  return { url: `http://127.0.0.1:${port}`, stop: () => app.close() };
}

class NestController {
  plain() { return "ok"; }
  json() { return payload; }
  item(id) { return { id, value: 42 }; }
}
Controller()(NestController);
for (const method of ["plain", "json", "item"]) {
  const descriptor = Object.getOwnPropertyDescriptor(NestController.prototype, method);
  Get(method === "plain" ? "plain" : method === "json" ? "json" : "items/:id")(
    NestController.prototype,
    method,
    descriptor,
  );
}
Param("id")(NestController.prototype, "item", 0);
Reflect.defineMetadata("design:paramtypes", [String], NestController.prototype, "item");

class NestBenchmarkModule {}
Module({ controllers: [NestController] })(NestBenchmarkModule);

async function makeNestServer() {
  const app = await NestFactory.create(NestBenchmarkModule, { logger: false });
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
        trialResults.push({
          ...(await runRequests(server.url, workload, sampleRequests)),
          warmup: { requests: warmup.requests, errors: warmup.errors, clientRecords: warmup.clientRecords },
        });
      } finally {
        await server.stop();
      }
    }
    reports.push({
      framework,
      workload: workload.name,
      configuration: { warmupRequests, requestsPerSample: sampleRequests, samples, concurrency, httpConnectionPolicy },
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
    measurementVersion: 2,
    measurement: "Each warm-up and measured localhost client batch runs in a child process; request latency records and CPU/RSS cover the generator child only. Parent/server CPU and RSS are not measured.",
    parentServerMetrics: { measured: false, note: "Framework server remains in the parent process; startup time is reported separately." },
    runtimeNote: "Node.js HTTP stack results (Fastify and NestJS default Express adapter) are reported separately from Bun-run comparisons. Cross-runtime equivalence is not claimed.",
    fetchNote: "Each short-lived request sends Connection: close; connection reuse is disabled. This is a reproducibility profile, not production-representative.",
    httpConnectionPolicy,
  },
  reports,
}, null, 2));

if (reports.some((report) => report.results.some((result) => result.errors > 0 || result.warmup.errors > 0))) process.exitCode = 1;
