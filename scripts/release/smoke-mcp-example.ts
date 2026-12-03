import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const root = resolve(import.meta.dir, "../..");
const staging = await mkdtemp(join(tmpdir(), "rossa-mcp-example-"));
const protocolVersion = "2025-06-18";

async function run(args: string[], cwd: string, env?: Record<string, string>): Promise<void> {
  const child = Bun.spawn(args, {
    cwd,
    env: { ...process.env, ...env },
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) throw new Error(`${args.join(" ")} failed in staging (exit ${code})`);
}

async function reservePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not reserve a loopback port");
  const { port } = address;
  await new Promise<void>((resolveClose, reject) =>
    server.close((error) => error ? reject(error) : resolveClose()),
  );
  return port;
}

async function readRpc(response: Response): Promise<Record<string, any>> {
  const body = await response.text();
  const payload = response.headers.get("content-type")?.includes("text/event-stream")
    ? body.split("\n").find((line) => line.startsWith("data: "))?.slice("data: ".length)
    : body;
  if (!payload) throw new Error(`MCP returned no JSON-RPC payload (HTTP ${response.status})`);
  return JSON.parse(payload);
}

try {
  const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  const cache = join(staging, ".bun-cache");
  const suppliedTarball = process.env.ROSSA_PACKAGE_TARBALL;
  let tarball: string;
  if (suppliedTarball) {
    tarball = resolve(suppliedTarball);
  } else {
    const source = join(staging, "source");
    await mkdir(source, { recursive: true });
    for (const path of ["src", "builder.ts", "tsconfig.json", "tsconfig.build.json", "package.json", "bun.lock", ".npmignore"]) {
      await cp(join(root, path), join(source, path), { recursive: true });
    }
    await run(["bun", "install", "--frozen-lockfile", `--cache-dir=${cache}`], source);
    await run(["bun", "run", "build"], source);
    const packDir = join(staging, "pack");
    await mkdir(packDir, { recursive: true });
    await run(["bun", "pm", "pack", "--destination", packDir], source);
    const tarballName = `${packageJson.name.replace(/^@/, "").replaceAll("/", "-")}-${packageJson.version}.tgz`;
    tarball = join(packDir, tarballName);
  }
  if (!(await Bun.file(tarball).exists())) throw new Error(`Package archive not found: ${tarball}`);

  const consumer = join(staging, "consumer");
  await mkdir(consumer, { recursive: true });
  await writeFile(join(consumer, "package.json"), '{"private":true,"type":"module"}\n');
  await run(
    ["bun", "add", tarball, `--cache-dir=${cache}`],
    consumer,
    { BUN_INSTALL_GLOBAL_DIR: join(staging, ".consumer-global"), BUN_INSTALL_CACHE_DIR: cache },
  );
  await run(
    ["bun", "add", "@modelcontextprotocol/client@2.4.0", `--cache-dir=${cache}`],
    consumer,
    { BUN_INSTALL_GLOBAL_DIR: join(staging, ".consumer-global"), BUN_INSTALL_CACHE_DIR: cache },
  );

  const example = await readFile(join(root, "examples/mcp/server.ts"), "utf8");
  const packageExample = example
    .replaceAll('from "../../src/index"', 'from "rossa"');
  if (packageExample === example || packageExample.includes("../../src/index")) {
    throw new Error("Could not redirect the MCP example imports to the installed package");
  }
  const serverPath = join(consumer, "mcp-server.ts");
  await writeFile(serverPath, packageExample);
  const clientPath = join(consumer, "mcp-client.ts");
  await writeFile(clientPath, `
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const url = new URL(process.env.MCP_URL!);
const alpha = new Client({ name: "rossa-independent-client-smoke", version: "1.0.0" });
await alpha.connect(new StreamableHTTPClientTransport(url, {
  requestInit: { headers: { authorization: "Bearer " + process.env.MCP_TENANT_ALPHA_TOKEN! } },
}));
try {
  const { tools } = await alpha.listTools();
  if (!["add-note", "list-notes", "search-notes"].every(name => tools.some(tool => tool.name === name))) {
    throw new Error("Official MCP client did not discover the expected tools");
  }
  const added = await alpha.callTool({ name: "add-note", arguments: { text: "official-client-smoke" } });
  if (added.isError || !added.content.some(part => part.type === "text" && part.text.includes("Added note #"))) {
    throw new Error("Official MCP client could not invoke add-note");
  }
  const searched = await alpha.callTool({ name: "search-notes", arguments: { query: "official-client-smoke" } });
  if (searched.isError || !searched.content.some(part => part.type === "text" && part.text.includes("official-client-smoke"))) {
    throw new Error("Official MCP client could not invoke search-notes");
  }
} finally {
  await alpha.close();
}

const beta = new Client({ name: "rossa-independent-client-smoke", version: "1.0.0" });
await beta.connect(new StreamableHTTPClientTransport(url, {
  requestInit: { headers: { authorization: "Bearer " + process.env.MCP_TENANT_BETA_TOKEN! } },
}));
try {
  const result = await beta.callTool({ name: "list-notes", arguments: {} });
  if (result.isError || result.content.some(part => part.type === "text" && part.text.includes("official-client-smoke"))) {
    throw new Error("Tenant beta could read tenant alpha's note through the official client");
  }
} finally {
  await beta.close();
}
console.log("Official MCP client passed initialize, tools/list, add-note, search-notes, and tenant isolation.");
`);

  const alphaToken = randomUUID();
  const betaToken = randomUUID();
  const port = await reservePort();
  const server = Bun.spawn(["bun", serverPath], {
    cwd: consumer,
    env: {
      ...process.env,
      PORT: String(port),
      MCP_TENANT_ALPHA_TOKEN: alphaToken,
      MCP_TENANT_BETA_TOKEN: betaToken,
    },
    stdout: "pipe",
    stderr: "inherit",
  });
  const serverOutput: string[] = [];
  const outputPump = (async () => {
    const reader = server.stdout.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        serverOutput.push(decoder.decode(value, { stream: true }));
      }
    } finally {
      reader.releaseLock();
    }
  })();
  const serverExit = server.exited;
  const url = `http://127.0.0.1:${port}/mcp`;
  let clientSmokePassed = false;
  const headers = (token?: string) => ({
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": protocolVersion,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  });
  let serverReady = false;
  try {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (server.exitCode !== null) throw new Error(`MCP example server exited early (${server.exitCode})`);
      try {
        await fetch(url, { method: "GET", signal: AbortSignal.timeout(500) });
        serverReady = true;
        break;
      } catch {
        await Bun.sleep(100);
      }
    }
    if (!serverReady) throw new Error("MCP example server did not become ready on loopback");

    const health = await fetch(`http://127.0.0.1:${port}/health`);
    const healthBody = await health.json() as { status?: string };
    if (health.status !== 200 || healthBody.status !== "ok") {
      throw new Error(`Ordinary HTTP health route returned an unexpected response (${health.status})`);
    }

    const unauthenticated = await fetch(url, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {
        protocolVersion, capabilities: {}, clientInfo: { name: "rossa-package-smoke", version: "1" },
      } }),
    });
    if (unauthenticated.status !== 401) {
      throw new Error(`Unauthenticated MCP initialize returned HTTP ${unauthenticated.status}, expected 401`);
    }

    const initialized = await fetch(url, {
      method: "POST",
      headers: headers(alphaToken),
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "initialize", params: {
        protocolVersion, capabilities: {}, clientInfo: { name: "rossa-package-smoke", version: "1" },
      } }),
    });
    if (initialized.status !== 200 || (await readRpc(initialized)).result?.protocolVersion !== protocolVersion) {
      throw new Error("Authenticated MCP initialize failed or negotiated an unexpected protocol revision");
    }

    const listed = await fetch(url, {
      method: "POST",
      headers: headers(alphaToken),
      body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }),
    });
    const tools = (await readRpc(listed)).result?.tools?.map((tool: { name: string }) => tool.name) ?? [];
    if (listed.status !== 200 || !["add-note", "list-notes", "search-notes"].every((name) => tools.includes(name))) {
      throw new Error(`Authenticated MCP tools/list returned an unexpected tool set: ${tools.join(", ")}`);
    }

    const called = await fetch(url, {
      method: "POST",
      headers: headers(alphaToken),
      body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: {
        name: "add-note", arguments: { text: "packed-example-smoke" },
      } }),
    });
    const callResult = await readRpc(called);
    if (called.status !== 200 || !callResult.result?.content?.some((part: { text?: string }) => part.text?.includes("Added note #"))) {
      throw new Error("Authenticated tenant add-note call did not persist a note");
    }

    const betaList = await fetch(url, {
      method: "POST",
      headers: headers(betaToken),
      body: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/call", params: {
        name: "list-notes", arguments: {},
      } }),
    });
    const betaResult = await readRpc(betaList);
    if (betaList.status !== 200 || betaResult.result?.content?.some((part: { text?: string }) => part.text?.includes("packed-example-smoke"))) {
      throw new Error("Tenant beta could read tenant alpha's note");
    }

    const clientSmoke = Bun.spawn(["bun", clientPath], {
      cwd: consumer,
      env: {
        ...process.env,
        MCP_URL: url,
        MCP_TENANT_ALPHA_TOKEN: alphaToken,
        MCP_TENANT_BETA_TOKEN: betaToken,
      },
      stdout: "inherit",
      stderr: "inherit",
    });
    const clientExit = await clientSmoke.exited;
    if (clientExit !== 0) throw new Error(`Independent MCP client smoke failed (exit ${clientExit})`);
    clientSmokePassed = true;
  } finally {
    server.kill();
    await serverExit;
    await outputPump;
  }

  if (!clientSmokePassed) throw new Error("Independent MCP client smoke did not complete");
  const allTelemetry = serverOutput.join("").split("\n")
    .filter((line) => line.startsWith("MCP_TOOL_OUTCOME "))
    .map((line) => JSON.parse(line.slice("MCP_TOOL_OUTCOME ".length)));
  const telemetry = allTelemetry.filter((event) => event.type === "mcp.tool.outcome");
  if (telemetry.length < 4 || !["add-note", "list-notes", "search-notes"].every((name) => telemetry.some((event) => event.toolName === name))) {
    throw new Error(`Packed example did not emit expected MCP tool outcomes: ${JSON.stringify(allTelemetry)}`);
  }
  for (const event of telemetry) {
    const keys = Object.keys(event).sort().join(",");
    if (keys !== "correlationId,durationMs,outcome,routeId,toolName,type" || event.routeId !== "/mcp" || !event.correlationId) {
      throw new Error(`Packed MCP telemetry has an unexpected event shape: ${JSON.stringify(event)}`);
    }
  }
  console.log("Packaged HTTP/MCP example smoke passed: HTTP health, MCP wire checks, add-note, list-notes, search-notes, telemetry, and tenant isolation.");
} finally {
  await rm(staging, { recursive: true, force: true });
}
