#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { cpus, hostname, release } from "node:os";
import { mkdtemp, mkdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const args = new Map<string, string>();
for (let i = 2; i < Bun.argv.length; i++) {
  if (Bun.argv[i] === "--smoke") args.set("smoke", "1");
  else if (Bun.argv[i]?.startsWith("--")) args.set(Bun.argv[i]!.slice(2), Bun.argv[++i] ?? "");
}
const archive = resolve(args.get("archive") ?? process.env.ROSSA_CANDIDATE_TARBALL ?? "");
const output = resolve(args.get("output") ?? "");
const smoke = args.has("smoke");
const firstImplementation = process.env.PRACTICAL_FIRST_IMPLEMENTATION ?? "rossa";
if (firstImplementation !== "rossa" && firstImplementation !== "hono") {
  throw new Error("PRACTICAL_FIRST_IMPLEMENTATION must be rossa or hono");
}
const implementationOrder = firstImplementation === "rossa" ? ["rossa", "hono"] as const : ["hono", "rossa"] as const;
if (!archive || !output || !await Bun.file(archive).exists()) {
  console.error("Usage: bun run scripts/bench/practical/run.ts --archive <rossa.tgz> --output <new-directory> [--smoke]");
  process.exit(2);
}
if (await stat(output).then(() => true, () => false)) throw new Error(`Output already exists: ${output}`);
await mkdir(output, { recursive: true });
const workspace = await mkdtemp("/private/tmp/rossa-practical-");
const databaseDir = join(workspace, "db");
await mkdir(databaseDir);
let child: ReturnType<typeof Bun.spawn> | undefined;
let stdout = "";
let childStderr = "";

try {
  const packageDir = join(workspace, "package");
  await mkdir(packageDir);
  const tar = Bun.spawnSync(["tar", "-xzf", archive, "-C", packageDir]);
  if (tar.exitCode !== 0) throw new Error(`Unable to extract candidate archive: ${tar.stderr.toString()}`);
  const packedRoot = join(packageDir, "package");
  const nodeModules = join(packedRoot, "node_modules");
  await mkdir(nodeModules);
  await symlink(packedRoot, join(nodeModules, "rossa"));
  for (const dependency of ["reflect-metadata", "@modelcontextprotocol", "hono", "@hono", "zod"]) {
    const target = dependency === "hono" || dependency === "@hono" || dependency === "zod"
      ? resolve("examples/stack-comparison/hono/node_modules", dependency)
      : resolve("node_modules", dependency);
    if (await Bun.file(target).exists() || await import("node:fs/promises").then(fs => fs.stat(target).then(() => true).catch(() => false))) {
      await symlink(target, join(nodeModules, dependency), "dir").catch(error => { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; });
    }
  }
  const fixtureDir = join(packedRoot, "test/load/http-performance/practical");
  await mkdir(fixtureDir, { recursive: true });
  const server = join(fixtureDir, "server.ts");
  await Bun.write(server, await Bun.file("test/load/http-performance/practical/server.ts").text());
  const lockFiles = ["bun.lock", "examples/stack-comparison/rossa/bun.lock"];
  const hashFile = async (path: string) => createHash("sha256").update(await readFile(path)).digest("hex");
  const manifest = {
    createdAt: new Date().toISOString(), candidateTarball: archive, candidateTarballSha256: await hashFile(archive),
    packageJavaScriptSha256: await hashFile(join(packedRoot, "dist/index.js")),
    configuration: { mode: smoke ? "smoke" : "timed", warmupRequests: smoke ? 0 : 1000, measuredRequests: smoke ? 48 : 50000, concurrency: smoke ? 4 : 8, seedRows: 16, connection: "HTTP keep-alive; same-origin fetch pool", sqlite: "journal_mode=DELETE; synchronous=FULL; foreign_keys=ON", implementationOrder },
    configurationSha256: "written-after-config", fixtureSha256: await hashFile("test/load/http-performance/practical/server.ts"),
    peerPackageManifestSha256: await hashFile("examples/stack-comparison/hono/package.json"),
    runnerSha256: await hashFile("scripts/bench/practical/run.ts"),
    lockfiles: Object.fromEntries(await Promise.all(lockFiles.map(async path => [path, await hashFile(path)]))),
    tools: { bun: Bun.version, node: Bun.spawnSync(["node", "--version"], { stdout: "pipe" }).stdout.toString().trim() },
    host: { hostname: hostname(), platform: process.platform, arch: process.arch, release: release(), cpu: cpus()[0]?.model ?? "unknown", logicalCpuCount: cpus().length },
  };
  const configPath = join(output, "practical-config.json");
  await writeFile(configPath, JSON.stringify(manifest.configuration, null, 2) + "\n");
  manifest.configurationSha256 = await hashFile(configPath);
  await writeFile(join(output, "run-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  const runs = [];
  for (const implementation of implementationOrder) {
    const db = join(databaseDir, `${implementation}.sqlite`);
    const port = await freePort();
    child = Bun.spawn(["bun", "run", server], { cwd: workspace, env: { ...process.env, IMPLEMENTATION: implementation, DB_FILE: db, PORT: String(port), SEED_ROWS: "16" }, stdout: "pipe", stderr: "pipe" });
    const started = await readUntil(child, /PRACTICAL_READY (\{[^\n]+\})/);
    stdout += started.output;
    const baseUrl = JSON.parse(started.match[1]!).url as string;
    const failures: string[] = [];
    const latencies: number[] = [];
    const connectionIds = new Set<string>();
    const check = async (path: string, init?: RequestInit, expectedStatus = 200, expectedBody?: unknown) => {
      const startedAt = performance.now();
      const response = await fetch(new URL(path, baseUrl), init);
      const elapsed = performance.now() - startedAt;
      const text = await response.text();
      const contentType = response.headers.get("content-type") ?? "";
      const conn = response.headers.get("x-practical-connection");
      if (conn) connectionIds.add(conn);
      let body: unknown;
      try { body = JSON.parse(text); } catch { body = text; }
      if (response.status !== expectedStatus) failures.push(`${path}: status ${response.status}, expected ${expectedStatus}`);
      if (expectedBody !== undefined && JSON.stringify(body) !== JSON.stringify(expectedBody)) failures.push(`${path}: body mismatch (${text})`);
      if (path !== "/__metrics" && !contentType.includes("application/json")) failures.push(`${path}: missing JSON content-type`);
      return { status: response.status, body, elapsed };
    };
    const guardOk = await check("/guarded", { method: "POST", headers: { "content-type": "application/json" }, body: '{"value":42}' }, 200, { ok: true, value: 42 });
    const guardBad = await check("/guarded", { method: "POST", headers: { "content-type": "application/json" }, body: '{"value":-1}' }, 400);
    const expectedSeed = { notes: Array.from({ length: 16 }, (_, i) => ({ id: i + 1, title: `seed-${String(i + 1).padStart(3, "0")}` })) };
    const expectedAfterWrite = { notes: [...expectedSeed.notes, { id: 17, title: "smoke note" }] };
    const seedRead = await check("/notes", undefined, 200, expectedSeed);
    const created = await check("/notes", { method: "POST", headers: { "content-type": "application/json" }, body: '{"title":"  smoke note  "}' }, 201, { note: { id: 17, title: "smoke note" } });
    const persisted = await check("/notes", undefined, 200, { notes: [...expectedSeed.notes, { id: 17, title: "smoke note" }] });
    const measured = smoke ? 48 : 50000;
    const concurrency = smoke ? 4 : 8;
    const warmup = smoke ? [] : Array.from({ length: 1000 }, (_, i) => i % 2 === 0
      ? check("/guarded", { method: "POST", headers: { "content-type": "application/json" }, body: '{"value":42}' }, 200, { ok: true, value: 42 })
      : check("/notes", undefined, 200, expectedAfterWrite));
    await Promise.all(warmup);
    connectionIds.clear();
    const reuseBefore = connectionIds.size;
    const metricBefore = await (await fetch(new URL("/__metrics", baseUrl))).json() as Metrics;
    const measuredStarted = performance.now();
    const workers = Array.from({ length: concurrency }, async (_, worker) => {
      const requests = Array.from({ length: Math.floor(measured / concurrency) + (worker < measured % concurrency ? 1 : 0) }, () => worker % 2 === 0 ? ["/guarded", { method: "POST", headers: { "content-type": "application/json" }, body: '{"value":42}' }, 200, { ok: true, value: 42 }] as const : ["/notes", undefined, 200, expectedAfterWrite] as const);
      for (const [path, init, status, body] of requests) {
        const result = await check(path, init, status, body);
        latencies.push(result.elapsed);
      }
    });
    await Promise.all(workers);
    const wallMs = performance.now() - measuredStarted;
    const metricAfter = await (await fetch(new URL("/__metrics", baseUrl))).json() as Metrics;
    const allMetrics = await Promise.all(["/guarded", "/notes"].map(path => check(path, path === "/guarded" ? { method: "POST", headers: { "content-type": "application/json" }, body: '{"value":42}' } : undefined, 200)));
    const sorted = [...latencies].sort((a, b) => a - b);
    runs.push({ implementation, smoke, requests: latencies.length, completed: latencies.length, failed: failures.length, dropped: 0, unfinished: 0, durationMs: Number(wallMs.toFixed(3)), rps: Number((latencies.length / (wallMs / 1000)).toFixed(2)), latencyMs: { p50: percentile(sorted, .5), p95: percentile(sorted, .95), p99: percentile(sorted, .99) }, server: { cpuUserMicros: metricAfter.cpuUserMicros - metricBefore.cpuUserMicros, cpuSystemMicros: metricAfter.cpuSystemMicros - metricBefore.cpuSystemMicros, rssBeforeBytes: metricBefore.rssBytes, rssAfterBytes: metricAfter.rssBytes }, connectionReuse: { verified: connectionIds.size > 0 && connectionIds.size < latencies.length, uniqueConnections: connectionIds.size, responses: latencies.length, before: reuseBefore }, parity: { guardedOk: guardOk.status === 200, invalidStatus: guardBad.status, seededQuery: seedRead.status === 200, persistedWrite: created.status === 201 && persisted.status === 200, failures }, notes: smoke ? "Reduced smoke; no timing claim." : "Local timed diagnostic only; score only after T479 qualification rules." });
    child.kill("SIGTERM");
    const exitCode = await child.exited;
    childStderr = await new Response(child.stderr as ReadableStream<Uint8Array>).text();
    if (exitCode !== 0) throw new Error(`${implementation} exited ${exitCode}: ${childStderr}`);
    if (failures.length || latencies.length !== measured || connectionIds.size === 0 || connectionIds.size >= latencies.length) throw new Error(`${implementation} acceptance failed: ${JSON.stringify(runs.at(-1))}`);
    await rm(db, { force: true });
    child = undefined;
  }
  await writeFile(join(output, "results.json"), JSON.stringify({ status: "complete", scored: false, runs }, null, 2) + "\n");
  console.log(`${smoke ? "SMOKE" : "TIMED DIAGNOSTIC"} complete: ${JSON.stringify(runs.map(({ implementation, requests, failed, connectionReuse }) => ({ implementation, requests, failed, connectionReuse })))}`);
} catch (error) {
  let stderr = childStderr;
  if (child) {
    if (child.exitCode === null) { child.kill("SIGTERM"); await child.exited.catch(() => {}); }
    if (!stderr) stderr = await new Response(child.stderr as ReadableStream<Uint8Array>).text().catch(() => "");
  }
  await writeFile(join(output, "failure.txt"), `${String(error)}\n${stdout}\n${stderr}`);
  throw error;
} finally {
  await rm(workspace, { recursive: true, force: true });
}

type Metrics = { cpuUserMicros: number; cpuSystemMicros: number; rssBytes: number };
async function readUntil(child: ReturnType<typeof Bun.spawn>, pattern: RegExp): Promise<{ output: string; match: RegExpMatchArray }> {
  const reader = (child.stdout as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let output = "";
  const timeout = setTimeout(() => child.kill("SIGKILL"), 15000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
      const match = output.match(pattern);
      if (match) { clearTimeout(timeout); reader.releaseLock(); return { output, match }; }
    }
  } finally { clearTimeout(timeout); }
  const stderr = await new Response(child.stderr as ReadableStream<Uint8Array>).text();
  throw new Error(`Practical server failed to start: ${output}\n${stderr}`);
}
function percentile(sorted: number[], p: number) { return Number((sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0).toFixed(3)); }
async function freePort(): Promise<number> {
  const socket = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {}, close() {}, error() {} } });
  const port = socket.port;
  socket.stop(true);
  return port;
}
