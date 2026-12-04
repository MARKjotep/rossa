import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, type ChildProcess } from "node:child_process";

const timeoutMs = 15_000;
const root = await mkdtemp(join(tmpdir(), "rossa-cli-watch-"));
const entry = join(root, "server.ts");
const eventsFile = join(root, "events.log");
let child: ChildProcess | undefined;
let output = "";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function waitFor<T>(description: string, read: () => Promise<T | undefined>, accept: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await read();
    if (last !== undefined && accept(last)) return last;
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`watch process exited ${child.exitCode} while waiting for ${description}:\n${output}`);
    }
    await Bun.sleep(50);
  }
  throw new Error(`timed out waiting for ${description}; last value=${String(last)}\n${output}`);
}

async function events(): Promise<string[]> {
  try { return (await readFile(eventsFile, "utf8")).trim().split("\n").filter(Boolean); }
  catch { return []; }
}

async function getVersion(port: number): Promise<string | undefined> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(300) });
    return await response.text();
  } catch { return undefined; }
}

async function waitForExit(process: ChildProcess, ms: number): Promise<boolean> {
  if (process.exitCode !== null) return true;
  return await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    process.once("exit", () => { clearTimeout(timer); resolve(true); });
  });
}

async function writeEntry(version: string, port: number): Promise<void> {
  await writeFile(entry, `
import { appendFileSync } from "node:fs";
const log = (line: string) => appendFileSync(${JSON.stringify(eventsFile)}, line + "\\n");
const version = ${JSON.stringify(version)};
const server = Bun.serve({ port: ${port}, hostname: "127.0.0.1", fetch() { return new Response(version); } });
log("listening " + version);
let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  log("signal " + signal);
  server.stop(true);
  await new Promise((resolve) => setTimeout(resolve, 200));
  log("disposer complete " + version);
  process.exit(0);
};
process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
process.on("SIGINT", () => { void shutdown("SIGINT"); });
`);
}

try {
  // Reserve an ephemeral loopback port, then release it for the watch child.
  const reservation = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const port = reservation.port;
  reservation.stop();
  await writeEntry("v1", port);
  child = spawn("bun", ["--watch", entry], { cwd: root, stdio: ["ignore", "pipe", "pipe"], detached: true });
  child.stdout?.on("data", (chunk) => { output += chunk.toString(); });
  child.stderr?.on("data", (chunk) => { output += chunk.toString(); });

  await waitFor("initial v1 response", () => getVersion(port), (value) => value === "v1");
  await waitFor("initial listener event", events, (lines) => lines.includes("listening v1"));
  await writeEntry("v2", port);
  await waitFor("replacement v2 response after v1 closes", () => getVersion(port), (value) => value === "v2");
  const afterReload = await events();
  assert(afterReload.includes("listening v2"), "replacement listener did not start");
  assert(afterReload.includes("signal SIGTERM"), "watch reload did not deliver SIGTERM to the old app");
  // Reload timing is intentionally not used to qualify async disposer completion.

  child.kill("SIGINT");
  assert(await waitForExit(child, timeoutMs), `watch process did not exit after Ctrl-C:\n${output}`);
  const afterCtrlC = await events();
  assert(afterCtrlC.includes("signal SIGINT"), "Ctrl-C did not reach the final app process");
  assert(afterCtrlC.includes("disposer complete v2"), "Ctrl-C exited before async disposer completion");
  assert((await getVersion(port)) === undefined, "listener remained reachable after Ctrl-C cleanup");
  console.log("CLI watch smoke passed: source restart, old listener release, SIGTERM reload boundary, Ctrl-C disposer completion, and listener shutdown.");
} finally {
  if (child?.pid) {
    // The watch parent can exit before a misbehaving fixture child does.
    try { process.kill(-child.pid, "SIGINT"); } catch {}
    if (child.exitCode === null && !(await waitForExit(child, 1_000))) {
      try { process.kill(-child.pid, "SIGKILL"); } catch {}
    }
    try { process.kill(-child.pid, "SIGKILL"); } catch {}
  }
  await rm(root, { recursive: true, force: true });
}
