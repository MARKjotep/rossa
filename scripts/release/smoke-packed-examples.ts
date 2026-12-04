import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");
const archive = process.argv[2] ?? process.env.ROSSA_PACKAGE_TARBALL;
if (!archive) throw new Error("Pass the tested Rossa tarball path or set ROSSA_PACKAGE_TARBALL.");
const tarball = resolve(archive);
if (!(await Bun.file(tarball).exists())) throw new Error(`Packed candidate archive does not exist: ${tarball}`);
const staging = await mkdtemp(join(tmpdir(), "rossa-packed-examples-"));
const consumer = join(staging, "consumer");

async function reserveLoopbackPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not reserve an isolated loopback port");
  const { port } = address;
  await new Promise<void>((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

const inventory = [
  ["REST guards", "examples/guards/server.ts"],
  ["layered guards", "examples/guard-layers/server.ts"],
  ["session authentication", "examples/login/session-login.ts"],
  ["JWT authentication", "examples/login/jwt-login.ts"],
  ["SQLite retry reference", "examples/sqlite-retry/read.ts"],
  ["basic plugin", "examples/plugins/basic.ts"],
  ["SQLite plugin", "examples/plugins/sqlite.ts"],
  ["request metrics plugin", "examples/plugins/metrics.ts"],
  ["Redis rate-limit plugin", "examples/plugins/redis-rate-limit.ts"],
  ["WebSocket direct-message app", "examples/ws-direct-message/server.ts"],
  ["WebSocket group-chat app", "examples/ws-group-chat/server.ts"],
  ["WSS controller reference", "examples/wss/group-chat.ts"],
  ["SSE feature contract", "test/Examples/packed-sse.ts"],
  ["SQLite stack comparison", "examples/stack-comparison/rossa/server.ts"],
  ["official-client MCP", "examples/mcp/server.ts"],
] as const;

async function run(args: string[], cwd: string, env?: Record<string, string>): Promise<void> {
  const child = Bun.spawn(args, { cwd, env: { ...process.env, ...env }, stdout: "inherit", stderr: "inherit" });
  const code = await child.exited;
  if (code !== 0) throw new Error(`${args.join(" ")} failed (exit ${code})`);
}

async function executeEntry(label: string, source: string, local: string): Promise<void> {
  if (source === "test/Examples/packed-sse.ts" || source === "examples/sqlite-retry/read.ts") {
    const child = Bun.spawn(["bun", local], {
      cwd: consumer,
      env: { ...process.env, ROSSA_SQLITE_FILE: join(staging, "packed-retry.sqlite") },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [code, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    const expected = source.endsWith("packed-sse.ts") ? "Packed SSE stream passed." : "ready";
    if (code !== 0 || !stdout.includes(expected)) {
      throw new Error(`${label} packed runtime fixture failed (exit ${code}): ${stderr || stdout}`);
    }
    console.log(`Packed runtime behavior verified: ${label} (${source})`);
    return;
  }

  // These are reference modules rather than servers. Import them in the same
  // isolated package consumer and assert their advertised factory exports.
  if (source === "examples/wss/group-chat.ts") {
    const fixture = join(consumer, "packed-wss-reference.ts");
    await writeFile(fixture, `import { createConnection } from "node:net";
import { createGroupChatController } from "./examples/wss/group-chat.ts";
import { Rossa } from "rossa";
const controller = createGroupChatController({
  async userFromSession() { return null; },
  async isConversationMember() { return false; },
  async createMessage() { throw new Error("unauthorized reference fixture must not persist"); },
});
const app = new Rossa();
app.registerWSS(controller);
const server = app.serve({ hostname: "127.0.0.1", port: 0 });
try {
  const port = Number(server.port);
  const wsKey = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const status = await new Promise<string>((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port }, () => socket.write([
      "GET /chat HTTP/1.1", "Host: 127.0.0.1:" + port, "Upgrade: websocket", "Connection: Upgrade",
      "Sec-WebSocket-Key: " + wsKey, "Sec-WebSocket-Version: 13", "", "",
    ].join("\\r\\n")));
    let data = "";
    const timeout = setTimeout(() => { socket.destroy(); reject(new Error("Packed WSS auth probe timed out")); }, 2000);
    socket.on("data", (chunk) => {
      data += chunk.toString();
      if (!data.includes("\\r\\n\\r\\n")) return;
      clearTimeout(timeout);
      socket.destroy();
      resolve(data.split("\\r\\n")[0] ?? "");
    });
    socket.on("error", (error) => { clearTimeout(timeout); reject(error); });
  });
  if (!status.includes(" 401 ")) throw new Error("Packed WSS reference returned unexpected handshake status: " + status);
} finally { await server.stop(true); }
console.log("Packed WSS reference controller runtime behavior passed.");\n`);
    await run(["bun", fixture], consumer);
    return;
  }

  // Server examples are launched as real Bun entrypoints from the copied
  // consumer tree. Their regular package imports must resolve at runtime.
  const db = join(staging, `${source.replaceAll(/[^a-z0-9]/gi, "-")}.sqlite`);
  const env: Record<string, string> = {
    PORT: "0",
    AUTH_SECRET: "packed-example-test-secret-at-least-32-characters",
    DATABASE_URL: `sqlite://${db}`,
    ROSSA_EXAMPLE_DATABASE_URL: `sqlite://${db}`,
    ROSSA_EXAMPLE_DATA_DIR: staging,
    ROSSA_SQLITE_FILE: db,
    DB_FILE: db,
    MCP_TENANT_ALPHA_TOKEN: "packed-alpha-test-token",
    MCP_TENANT_BETA_TOKEN: "packed-beta-test-token",
  };
  // The MCP sample logs its configured port, so use an unused loopback port
  // instead of port 0 to obtain a probeable address from its readiness line.
  if (source === "examples/mcp/server.ts") env.PORT = String(await reserveLoopbackPort());
  if (source === "examples/plugins/redis-rate-limit.ts") {
    env.REDIS_URL = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
  }
  const child = Bun.spawn(["bun", local], {
    cwd: consumer,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout: string[] = [];
  const stderr: string[] = [];
  const drain = async (stream: ReadableStream<Uint8Array>, chunks: string[]) => {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(decoder.decode(value, { stream: true }));
      }
    } finally {
      reader.releaseLock();
    }
  };
  const stdoutPump = drain(child.stdout, stdout);
  const stderrPump = drain(child.stderr, stderr);
  const exited = child.exited;
  let ready = false;
  let behaviorChecked = false;
  let signalRequested = false;
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (/listening|mcp endpoint/i.test(stdout.join(""))) {
        ready = true;
        break;
      }
      if (child.exitCode !== null) break;
      await Bun.sleep(100);
    }
    if (!ready) {
      child.kill("SIGTERM");
      const code = await exited;
      await Promise.all([stdoutPump, stderrPump]);
      throw new Error(`${label} packed entrypoint did not reach its ready message (exit ${code}): ${stderr.join("") || stdout.join("")}`);
    }
    const address = stdout.join("").match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+/i)?.[0];
    if (!address) throw new Error(`${label} packed entrypoint reported readiness without a loopback address`);
    const path = ({
      "examples/guards/server.ts": "/",
      "examples/guard-layers/server.ts": "/",
      "examples/login/session-login.ts": "/auth/me",
      "examples/login/jwt-login.ts": "/auth/me",
      "examples/plugins/basic.ts": "/hello",
      "examples/plugins/sqlite.ts": "/notes",
      "examples/plugins/metrics.ts": "/metrics",
      "examples/plugins/redis-rate-limit.ts": "/limited",
      "examples/ws-direct-message/server.ts": "/",
      "examples/ws-group-chat/server.ts": "/",
      "examples/stack-comparison/rossa/server.ts": "/notes",
      "examples/mcp/server.ts": "/health",
    } as Record<string, string>)[source];
    const expectedStatus = source.includes("/login/") ? 401 : 200;
    if (!path) throw new Error(`${label} has no runtime behavior probe configured`);
    const response = await fetch(new URL(path, address), { signal: AbortSignal.timeout(3_000) });
    if (response.status !== expectedStatus) {
      throw new Error(`${label} runtime probe ${path} returned ${response.status}, expected ${expectedStatus}`);
    }
    await response.body?.cancel();
    behaviorChecked = true;
  } finally {
    if (child.exitCode === null) {
      signalRequested = true;
      child.kill("SIGTERM");
    }
    const code = await Promise.race([exited, Bun.sleep(5_000).then(() => undefined)]);
    if (code === undefined) {
      child.kill("SIGKILL");
      await exited;
      throw new Error(`${label} packed entrypoint did not stop after SIGTERM`);
    }
    await Promise.all([stdoutPump, stderrPump]);
    // Most examples do not install process signal handlers, so SIGTERM's
    // default POSIX exit status (128 + 15) is an expected clean stop here.
    if (code !== 0 && !(signalRequested && code === 143)) {
      throw new Error(`${label} packed entrypoint exited during cleanup (${code}): ${stderr.join("")}`);
    }
  }
  if (!behaviorChecked) throw new Error(`${label} advertised behavior was not exercised`);
  console.log(`Packed entrypoint started and stopped: ${label} (${source})`);
}

async function copyExampleTree(from: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true });
  for (const entry of await readdir(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const destination = join(to, entry.name);
    if (entry.isDirectory()) await copyExampleTree(source, destination);
    else if (entry.isFile() && entry.name.endsWith(".ts")) {
      const original = await readFile(source, "utf8");
      let packageResolved = original.replaceAll(/(["'])\.\.?\/\.\.?\/src(?:\/[^"']*)?\1/g, '"rossa"');
      if (source.endsWith("/examples/plugins/basic.ts")) {
        packageResolved = packageResolved.replace("port: 3000", 'port: Number(process.env.PORT ?? "3000")');
      }
      await writeFile(destination, packageResolved);
    } else if (entry.isFile()) await cp(source, destination);
  }
}

try {
  await mkdir(consumer, { recursive: true });
  await writeFile(join(consumer, "package.json"), '{"private":true,"type":"module"}\n');
  await run(["bun", "add", tarball], consumer, {
    BUN_INSTALL_GLOBAL_DIR: join(staging, ".consumer-global"),
    BUN_INSTALL_CACHE_DIR: join(staging, ".bun-cache"),
  });
  const consumerResolve = await Bun.$`bun -e ${'console.log(import.meta.resolve("rossa"))'}`.cwd(consumer).text();
  if (!consumerResolve.trim().includes("node_modules/rossa/")) {
    throw new Error(`Consumer did not resolve Rossa from the installed archive: ${consumerResolve.trim()}`);
  }

  const examplesSource = join(consumer, "examples");
  await copyExampleTree(join(root, "examples"), examplesSource);
  await mkdir(join(consumer, "tests"), { recursive: true });
  await cp(join(root, "test/Examples/packed-sse.ts"), join(consumer, "tests/packed-sse.ts"));

  for (const [label, source] of inventory) {
    const local = source.startsWith("examples/")
      ? join(examplesSource, source.slice("examples/".length))
      : join(consumer, "tests/packed-sse.ts");
    if (!(await Bun.file(local).exists())) throw new Error(`${label} inventory source is missing: ${source}`);
    const packageResolution = await Bun.$`bun -e ${'console.log(import.meta.resolve("rossa"))'}`.cwd(consumer).text();
    if (!packageResolution.trim().includes("node_modules/rossa/")) {
      throw new Error(`${label} consumer resolves Rossa outside the supplied archive: ${packageResolution.trim()}`);
    }
    await executeEntry(label, source, local);
  }

  const fixture = join(consumer, "packed-runtime.ts");
  await writeFile(fixture, `import { createGuard, createPlugin, createServiceToken, createSqliteDatabase, healthPlugin, JwtEngine, Methods, Rossa, route, use, wss, Websocket, z } from "rossa";
import type { ctx } from "rossa";

const token = createServiceToken<{ label: string }>("packed-example");
const plugin = createPlugin((context) => { context.provide(token, { label: "packed" }); }, { id: "packed-example" });
const guard = createGuard(async (context, next) => { context.data.packedGuard = true; return await next(); })();
const jwt = new JwtEngine<{ sub: string }>("packed-example-secret");
if (jwt.verify(jwt.sign({ sub: "packed-user" }))?.sub !== "packed-user") throw new Error("Packed JWT example failed.");
@route("/packed-example")
@use(guard)
class PackedExample extends Methods {
  get({ res, data }: ctx): Response { return res.json({ ok: data.packedGuard === true, valid: z.string().safeParse("package").success }); }
}
@wss("/packed-wss")
class PackedSocket extends Websocket {
  override open() { this.send = JSON.stringify({ package: "rossa", ready: true }); }
}
const app = new Rossa().usePlugin(plugin(), healthPlugin());
app.register(PackedExample);
app.registerWSS(PackedSocket);
const response = await app.test(new Request("http://localhost/packed-example"));
const body = await response.json() as { ok?: boolean; valid?: boolean };
if (response.status !== 200 || body.ok !== true || body.valid !== true) throw new Error("Packed guards/plugins/schema example failed.");
if (typeof app.getMetrics !== "function") throw new Error("Packed observability surface is unavailable.");
const database = await createSqliteDatabase(":memory:");
try {
  await database.db\`CREATE TABLE packed_notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL)\`;
  await database.db\`INSERT INTO packed_notes (body) VALUES ('packed sqlite')\`;
  const rows = await database.db<{ body: string }[]>\`SELECT body FROM packed_notes\`;
  if (rows[0]?.body !== "packed sqlite") throw new Error("Packed SQLite example failed.");
} finally { await database.close(); }
const server = await app.start({ hostname: "127.0.0.1", port: 0 });
try {
  const socket = new WebSocket(server.url.origin.replace(/^http/, "ws") + "/packed-wss");
  const message = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Packed WSS host timed out.")), 5000);
    socket.addEventListener("message", (event) => { clearTimeout(timer); resolve(String(event.data)); }, { once: true });
    socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Packed WSS host failed.")); }, { once: true });
  });
  socket.close();
  if (JSON.parse(message).ready !== true) throw new Error("Packed WSS message was unexpected.");
} finally { await app.lifecycle.shutdown(); }
console.log("Packed guard/plugin/schema runtime fixture passed.");
`);
  await run(["bun", fixture], consumer);
  await run(["bun", join(consumer, "tests/packed-sse.ts")], consumer);
  const notesProcess = Bun.spawn(["bun", "run", "examples/stack-comparison/rossa/server.ts"], {
    cwd: consumer,
    env: { ...process.env, DB_FILE: join(staging, "packed-notes.sqlite"), PORT: "0" },
    stdout: "pipe",
    stderr: "inherit",
  });
  let readyOutput = "";
  const reader = notesProcess.stdout.getReader();
  try {
    while (!/listening at http:\/\/127\.0\.0\.1:\d+/i.test(readyOutput)) {
      if (notesProcess.exitCode !== null) throw new Error(`Packed SQLite app exited before ready (${notesProcess.exitCode}).`);
      const next = await Promise.race([reader.read(), Bun.sleep(10_000).then(() => { throw new Error("Packed SQLite app did not become ready."); })]);
      if (next.done) throw new Error("Packed SQLite app closed its output before readiness.");
      readyOutput += new TextDecoder().decode(next.value);
    }
  } finally { reader.releaseLock(); }
  const notesUrl = readyOutput.match(/(http:\/\/127\.0\.0\.1:\d+)/i)?.[1];
  if (!notesUrl) throw new Error("Could not parse the packed SQLite app URL.");
  try {
    const created = await fetch(`${notesUrl}/notes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "packed archive" }),
    });
    const result = await created.json() as { note?: { title?: string } };
    if (created.status !== 201 || result.note?.title !== "packed archive") throw new Error("Packed SQLite app did not persist a note.");
  } finally {
    notesProcess.kill("SIGTERM");
    const exitCode = await notesProcess.exited;
    if (exitCode !== 0) throw new Error(`Packed SQLite app did not shut down cleanly (${exitCode}).`);
  }
  console.log(`Packed example inventory passed for ${inventory.length} entrypoints using ${tarball}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
