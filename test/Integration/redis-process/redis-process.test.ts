import { afterAll, describe, expect, it } from "bun:test";
import { createServer, connect, type Server, type Socket } from "node:net";
import { createRedisClient } from "../../../src/db";
import { createRedisRateLimitStore } from "../../../src/adapters";

const children: ReturnType<typeof Bun.spawn>[] = [];
let redis: ReturnType<typeof Bun.spawn> | undefined;
let redisUrl: string | undefined;
let redisDir: string | undefined;
let redisPort: number | undefined;
const auxiliaryServers: Server[] = [];

function startRedis(port: number, dir: string) {
  return Bun.spawn([
    "redis-server", "--bind", "127.0.0.1", "--port", String(port), "--save", "", "--appendonly", "no",
    "--dir", dir, "--protected-mode", "yes",
  ], { stdout: "ignore", stderr: "ignore" });
}

async function freePort(): Promise<number> {
  const server = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { open() {}, close() {}, error() {}, data() {} } });
  const port = server.port;
  server.stop(true);
  return port;
}

async function waitForRedis(url: string, timeoutMs = 5_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const probe = Bun.spawn(["redis-cli", "-u", url, "PING"], { stdout: "pipe", stderr: "ignore" });
    const output = await new Response(probe.stdout).text();
    const code = await probe.exited;
    if (code === 0 && output.trim() === "PONG") return output.trim();
    await Bun.sleep(50);
  }
  throw new Error("disposable Redis did not become ready within 5 seconds");
}

async function runBunTest(command: string[]): Promise<string> {
  const child = Bun.spawn(["bun", "test", ...command], { stdout: "pipe", stderr: "pipe", env: { ...process.env, REDIS_URL: redisUrl } });
  children.push(child);
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const output = `${stdout}\n${stderr}`;
  if (code !== 0) throw new Error(`bun test ${command.join(" ")} failed (exit ${code})\n${output}`);
  return output;
}

afterAll(async () => {
  for (const child of children) {
    if (child.exitCode === null) child.kill();
    await child.exited;
  }
  if (redis) {
    redis.kill();
    await redis.exited;
  }
  if (redisDir) await Bun.$`rm -rf ${redisDir}`.quiet();
  for (const server of auxiliaryServers) server.close();
});

describe("Redis independent-process release gate", () => {
  it("starts a disposable loopback Redis and records its version", async () => {
    const port = await freePort();
    redisPort = port;
    const directory = await Bun.$`mktemp -d`.text().then(value => value.trim());
    const url = `redis://127.0.0.1:${port}/0`;
    redisDir = directory;
    redisUrl = url;
    redis = startRedis(port, directory);
    expect(await waitForRedis(url)).toBe("PONG");
    const version = await Bun.$`redis-cli -u ${url} INFO server`.text();
    const match = version.match(/redis_version:([^\r\n]+)/);
    expect(match?.[1]).toBeTruthy();
    console.log(`T469 disposable Redis version: ${match![1]}; endpoint: 127.0.0.1:${port}; process pid: ${redis.pid}`);
  }, 10_000);

  it("fails closed during outage and reconnects the same client after explicit service restart", async () => {
    expect(redisUrl && redisPort !== undefined && redisDir).toBeTruthy();
    const connection = await createRedisClient(redisUrl!, { autoReconnect: false });
    const store = createRedisRateLimitStore(connection.client, `restart-${crypto.randomUUID()}`);
    expect((await store.consume("same-key", 1, 10_000)).allowed).toBe(true);
    redis!.kill("SIGKILL");
    await redis!.exited;
    redis = undefined;
    await expect(store.consume("same-key", 1, 10_000)).rejects.toThrow();
    connection.close();

    redis = startRedis(redisPort!, redisDir!);
    expect(await waitForRedis(redisUrl!)).toBe("PONG");
    await connection.client.connect();
    const afterRestart = createRedisRateLimitStore(connection.client, `restart-${crypto.randomUUID()}`);
    expect((await afterRestart.consume("same-key", 1, 10_000)).allowed).toBe(true);
    connection.close();
  }, 15_000);

  it("records an applied INCR whose reply is deterministically dropped, then observes explicit retry", async () => {
    expect(redisPort !== undefined).toBe(true);
    const key = `lost-reply-${crypto.randomUUID()}`;
    let applied!: () => void;
    const replyDropped = new Promise<void>(resolve => { applied = resolve; });
    let dropped = false;
    const proxy = createServer((client: Socket) => {
      const upstream = connect(redisPort!, "127.0.0.1");
      let targetCommandSeen = false;
      client.on("data", chunk => {
        if (chunk.toString().includes(key)) targetCommandSeen = true;
      });
      client.pipe(upstream);
      upstream.on("data", chunk => {
        if (!targetCommandSeen || dropped) {
          // Connection setup's PING reply must reach createRedisClient.
          client.write(chunk);
          return;
        }
        dropped = true;
        applied();
        client.destroy();
        upstream.destroy();
      });
      client.on("error", () => upstream.destroy());
      upstream.on("error", () => client.destroy());
    });
    auxiliaryServers.push(proxy);
    await new Promise<void>(resolve => proxy.listen(0, "127.0.0.1", resolve));
    const address = proxy.address();
    if (!address || typeof address === "string") throw new Error("fault proxy did not bind");
    const connection = await createRedisClient(`redis://127.0.0.1:${address.port}/0`, { autoReconnect: false });
    try {
      const mutation = connection.client.incr(key);
      const callerResult = await Promise.race([
        mutation.then(value => ({ kind: "resolved" as const, value }), error => ({ kind: "rejected" as const, error })),
        Bun.sleep(3_000).then(() => ({ kind: "timeout" as const })),
      ]);
      await replyDropped;
      const appliedValue = await Bun.$`redis-cli -u ${redisUrl!} GET ${key}`.text();
      expect(callerResult.kind).toBe("rejected");
      expect(appliedValue.trim()).toBe("1");
      console.log(`Lost-reply INCR: caller=${callerResult.kind}; Redis after dropped reply=${appliedValue.trim()}`);
    } finally {
      connection.close();
      proxy.close();
    }
    const retry = await createRedisClient(redisUrl!, { autoReconnect: false });
    try {
      const retryValue = await retry.client.incr(key);
      const finalValue = await Bun.$`redis-cli -u ${redisUrl!} GET ${key}`.text();
      expect(retryValue).toBe(2);
      expect(finalValue.trim()).toBe("2");
      console.log(`Explicit retry: caller=${retryValue}; Redis final state=${finalValue.trim()}; library replay observed=false`);
    } finally { retry.close(); }
  }, 10_000);

  it("runs existing Redis contracts with independent process coverage against the disposable service", async () => {
    expect(redisUrl).toBeTruthy();
    const output = await runBunTest([
      "test/Adapters", "test/Auth/session-store-contract.test.ts", "test/WSS Security/redis-shared-wss.test.ts",
      "test/Security/rate-limit-contract.test.ts",
    ]);
    expect(output).toContain("pass");
    console.log("T469 validation command: bun test test/Adapters test/Auth/session-store-contract.test.ts 'test/WSS Security/redis-shared-wss.test.ts' test/Security/rate-limit-contract.test.ts");
    console.log(output);
  }, 120_000);
});
