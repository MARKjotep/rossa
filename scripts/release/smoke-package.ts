import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dir, "../..");
const consumerTypeScriptVersion = process.argv[2] ?? "5.9.3";
const publicApi = JSON.parse(await readFile(join(import.meta.dir, "public-api-0.2.0.json"), "utf8")) as {
  schemaVersion: number;
  runtime: string[];
  types: string[];
};

if (publicApi.schemaVersion !== 1) throw new Error("Unsupported public API manifest schema.");

if (!/^\d+\.\d+\.\d+$/.test(consumerTypeScriptVersion)) {
  throw new Error("Pass the consumer TypeScript version as an exact x.y.z version.");
}

const staging = await mkdtemp(join(tmpdir(), "rossa-package-").replaceAll("\\", "/"));
const suppliedTarball = process.env.ROSSA_PACKAGE_TARBALL ? resolve(process.env.ROSSA_PACKAGE_TARBALL) : undefined;

async function run(args: string[], cwd: string, env?: Record<string, string>): Promise<void> {
  const child = Bun.spawn(args, { cwd, env: { ...process.env, ...env }, stdout: "inherit", stderr: "inherit" });
  const code = await child.exited;
  if (code !== 0) throw new Error(`${args.join(" ")} failed in ${cwd} (exit ${code})`);
}

async function markdownFiles(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await markdownFiles(path));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) files.push(path);
  }
  return files;
}

async function verifyMarkdownTargets(packageRoot: string): Promise<void> {
  const docsDir = join(packageRoot, "doc");
  const files = [
    join(packageRoot, "README.md"),
    join(packageRoot, "CHANGELOG.md"),
    join(packageRoot, "SECURITY.md"),
    ...await markdownFiles(docsDir),
    join(packageRoot, "src/db/dialects/README.md"),
  ];
  const packagePrefix = `${packageRoot}${sep}`;

  for (const file of files) {
    if (!(await Bun.file(file).exists())) throw new Error(`Packed documentation is missing ${relative(packageRoot, file)}`);
    const markdown = await readFile(file, "utf8");
    const links = markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g);
    for (const match of links) {
      const raw = match[1]!.trim().replace(/^<|>$/g, "");
      if (!raw || raw.startsWith("#") || /^[a-z][a-z\d+.-]*:/i.test(raw)) continue;
      const path = decodeURIComponent(raw.split(/[?#]/, 1)[0]!);
      if (!path) continue;
      const target = resolve(dirname(file), path);
      if (target !== packageRoot && !target.startsWith(packagePrefix)) {
        throw new Error(`Documentation link escapes the package: ${relative(packageRoot, file)} → ${raw}`);
      }
      if (!(await Bun.file(target).exists())) {
        throw new Error(`Documentation link target is missing: ${relative(packageRoot, file)} → ${raw}`);
      }
    }
  }
}

try {
  const isolatedCache = process.env.ROSSA_BUN_CACHE_DIR
    ? resolve(process.env.ROSSA_BUN_CACHE_DIR)
    : join(staging, ".bun-cache");
  await mkdir(isolatedCache, { recursive: true });
  const packageRoot = join(staging, "package");
  let packageArchive: string;
  if (suppliedTarball) {
    if (!(await Bun.file(suppliedTarball).exists())) throw new Error(`Supplied package archive does not exist: ${suppliedTarball}`);
    await mkdir(packageRoot, { recursive: true });
    await run(["tar", "-xzf", suppliedTarball, "-C", staging], staging);
    packageArchive = suppliedTarball;
  } else {
    await mkdir(join(staging, "scripts"), { recursive: true });
    for (const path of ["src", "doc", "scripts/release", "builder.ts", "tsconfig.json", "tsconfig.build.json", "package.json", "bun.lock", ".npmignore", "README.md", "CHANGELOG.md", "SECURITY.md", "LICENSE"]) {
      await cp(join(root, path), join(staging, path), { recursive: true });
    }
    await run(["bun", "install", "--frozen-lockfile", `--cache-dir=${isolatedCache}`], staging);
    await run(["bun", "run", "build"], staging);
    await mkdir(join(staging, "pack"), { recursive: true });
    await run(["bun", "pm", "pack", "--destination", join(staging, "pack")], staging);
    const sourcePackage = JSON.parse(await readFile(join(staging, "package.json"), "utf8"));
    const sourceArchiveName = `${sourcePackage.name.replace(/^@/, "").replaceAll("/", "-")}-${sourcePackage.version}.tgz`;
    packageArchive = join(staging, "pack", sourceArchiveName);
    if (!(await Bun.file(packageArchive).exists())) throw new Error(`Package pack did not produce the expected archive: ${sourceArchiveName}`);
    await mkdir(packageRoot, { recursive: true });
    await run(["tar", "-xzf", packageArchive, "-C", staging], staging);
  }

  const jsPath = join(packageRoot, "dist/index.js");
  const dtsPath = join(packageRoot, "dist/index.d.ts");
  if (!(await Bun.file(jsPath).exists()) || !(await Bun.file(dtsPath).exists())) {
    throw new Error("Staged build is missing the manifest's JavaScript or declaration target.");
  }

  const packageJson = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8"));
  if (packageJson.main !== "dist/index.js" || packageJson.types !== "dist/index.d.ts") {
    throw new Error("Package manifest targets differ from the checked staged build outputs.");
  }

  let redoclyBinary = join(staging, "node_modules", ".bin", "redocly");
  if (!(await Bun.file(redoclyBinary).exists())) {
    const tooling = join(staging, "redocly-tooling");
    await mkdir(tooling, { recursive: true });
    await writeFile(join(tooling, "package.json"), '{"private":true,"type":"module"}\n');
    await run(["bun", "add", "@redocly/cli@2.82.0", `--cache-dir=${isolatedCache}`], tooling, {
      BUN_INSTALL_GLOBAL_DIR: join(staging, ".tooling-global"), BUN_INSTALL_CACHE_DIR: isolatedCache,
    });
    redoclyBinary = join(tooling, "node_modules", ".bin", "redocly");
  }

  const tarballName = `${packageJson.name.replace(/^@/, "").replaceAll("/", "-")}-${packageJson.version}.tgz`;
  const artifactDir = process.env.ROSSA_PACKAGE_ARTIFACT_DIR;
  if (artifactDir && !suppliedTarball) {
    const output = resolve(artifactDir);
    await mkdir(output, { recursive: true });
    const archiveOutput = join(output, tarballName);
    await cp(packageArchive, archiveOutput);
    const sha256 = new Bun.CryptoHasher("sha256").update(await readFile(archiveOutput)).digest("hex");
    await writeFile(join(output, `${tarballName}.sha256`), `${sha256}  ${tarballName}\n`);
    await writeFile(join(output, "build-info.json"), `${JSON.stringify({
      schemaVersion: 1,
      package: packageJson.name,
      version: packageJson.version,
      archive: tarballName,
      sha256,
      source: {
        repository: process.env.GITHUB_REPOSITORY ?? null,
        revision: process.env.GITHUB_SHA ?? null,
        pullRequestHeadRevision: process.env.ROSSA_PR_HEAD_SHA ?? null,
      },
      workflow: {
        runId: process.env.GITHUB_RUN_ID ?? null,
        runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
      },
      toolchain: { bun: Bun.version, consumerTypeScript: consumerTypeScriptVersion },
      platform: { os: process.platform, architecture: process.arch },
    }, null, 2)}\n`);
  }

  const consumer = join(staging, "consumer");
  await mkdir(consumer, { recursive: true });
  await writeFile(join(consumer, "package.json"), '{"private":true,"type":"module"}\n');
  const publicApiFixture = `import * as api from "rossa";
import type { ${publicApi.types.map(name => `${name} as PublicType_${name}`).join(", ")} } from "rossa";

const expectedRuntimeExports = ${JSON.stringify(publicApi.runtime)} as const;
const missingRuntimeExports = expectedRuntimeExports.filter(name => !(name in api));
if (missingRuntimeExports.length > 0) {
  throw new Error("The package is missing API exports from the 0.2.0 compatibility baseline: " + missingRuntimeExports.join(", "));
}
const runtimeExportTypes: Record<(typeof expectedRuntimeExports)[number], unknown> = api;
void runtimeExportTypes;
const adapterEnvelope = api.validateBroadcastEnvelope<{ kind: string }>({
  version: api.BROADCAST_ENVELOPE_VERSION,
  messageId: "packed-message",
  sourceInstanceId: "packed-instance",
  tenantId: "packed-tenant",
  payload: { kind: "smoke" },
});
if (adapterEnvelope.version !== 1 || adapterEnvelope.payload.kind !== "smoke") {
  throw new Error("Packed shared-state envelope validation did not preserve a valid version-1 payload.");
}
const adapterError = new api.AdapterBackendUnavailableError("rate-limit");
if (adapterError.name !== "AdapterBackendUnavailableError" || adapterError.capability !== "rate-limit") {
  throw new Error("Packed shared-state backend error did not preserve its capability.");
}
`;
  await writeFile(join(consumer, "public-api.ts"), publicApiFixture);
  await writeFile(join(consumer, "plugin-api.types.ts"), `import { Rossa, createPlugin, createRedisBroadcastTransport, createRedisClient, createRedisPresenceStore, createRedisRateLimitStore, healthPlugin, rateLimit, requestLoggingPlugin } from "rossa";
import type { AtomicRateLimitStore, BroadcastTransport, PresenceStore, RateLimitOptions, RedisBroadcastTransportOptions, RedisConnection, RedisConnectionOptions, RossaPlugin, RossaPluginContext, RossaServiceToken } from "rossa";
import type { RedisClient } from "bun";

interface Logger { info(message: string): void }
declare const loggerToken: RossaServiceToken<Logger>;
const plugin: RossaPlugin = {
  id: "packed-plugin-contract",
  dependencies: [],
  async initialize(context: RossaPluginContext) {
    context.provide(loggerToken, { info: (message) => { void message; } });
    const logger: Logger = context.require(loggerToken);
    logger.info("packed plugin API typecheck");
    return async () => {};
  },
};
type Assert<T extends true> = T;
type App = InstanceType<typeof Rossa>;
type UsePluginReturnsApp = Assert<ReturnType<App["usePlugin"]> extends App ? true : false>;
type HasOneRegistrationAPI = Assert<"registerPlugin" extends keyof App ? false : true>;
type StartReturnsPromise = Assert<ReturnType<App["start"]> extends Promise<unknown> ? true : false>;
const configuredPlugin = createPlugin<{ label: string }>((_context, options) => {
  const label: string = options.label;
  void label;
}, { id: "configured-plugin" });
const app = new Rossa().usePlugin(plugin, configuredPlugin({ label: "packed" }), healthPlugin(), requestLoggingPlugin());
void app;
// @ts-expect-error A factory with required options must receive them.
configuredPlugin();
// @ts-expect-error Service tokens must be created through the public token helper.
const forgedToken: RossaServiceToken<Logger> = { description: "forged" };
void forgedToken;
const redisOptions: RedisConnectionOptions = { autoReconnect: false, connectionTimeout: 1000 };
type RedisConnectionResult = Assert<Awaited<ReturnType<typeof createRedisClient>> extends RedisConnection ? true : false>;
type RedisRateLimitStoreResult = Assert<ReturnType<typeof createRedisRateLimitStore> extends AtomicRateLimitStore ? true : false>;
type RedisPresenceStoreResult = Assert<ReturnType<typeof createRedisPresenceStore> extends PresenceStore ? true : false>;
type RedisBroadcastTransportResult = Assert<ReturnType<typeof createRedisBroadcastTransport> extends BroadcastTransport ? true : false>;
declare const redisCommandClient: RedisClient;
const presenceStore = createRedisPresenceStore(redisCommandClient, "tenant-presence");
const broadcastOptions: RedisBroadcastTransportOptions = { maxEnvelopeBytes: 8192, duplicateWindowMs: 5000 };
const broadcastTransport = createRedisBroadcastTransport(redisCommandClient, redisCommandClient, broadcastOptions);
void presenceStore;
void broadcastTransport;
const sharedRateLimitStore: AtomicRateLimitStore = {
  async consume() { return { allowed: true, remaining: 0, resetAtMs: Date.now() + 60_000 }; },
};
const sharedRateLimitOptions: RateLimitOptions = { store: sharedRateLimitStore };
void rateLimit(sharedRateLimitOptions);
void redisOptions;
void (null as unknown as RedisConnectionResult);
void (null as unknown as RedisRateLimitStoreResult);
void (null as unknown as RedisPresenceStoreResult);
void (null as unknown as RedisBroadcastTransportResult);
void plugin;
`);
  await writeFile(join(consumer, "consumer.ts"), `import { Rossa, route, Methods, SessionAuthInterface, session } from "rossa";
import type { ctx, RossaOptions, AuthConfig, SessionStore, SessionStoreMutation, DbRepository } from "rossa";
type SessionData = { userId?: string };
const options: RossaOptions = {};
const config: AuthConfig = { COOKIE_SECURE: true };
const store: SessionStore<SessionData> = { load: async () => undefined, commit: async (_command: SessionStoreMutation<SessionData>) => "conflict" };
const auth = new SessionAuthInterface<SessionData>(config, "package-smoke-secret", store);

@route("/package-smoke/:id")
class PackageSmokeController extends Methods {
  get({ params, res }: ctx<{ id: string }>): Response {
    return res.json({ id: params.id });
  }
}

const app = new Rossa(options);
app.register(PackageSmokeController);
const response = await app.test(new Request("http://localhost/package-smoke/item-7"));
if (response.status !== 200 || (await response.json() as { id?: string }).id !== "item-7") {
  throw new Error("Packed decorated route did not extract and return its route parameter.");
}
type BatchRepository = DbRepository<{ id: number; name: string }>;
type ReadonlyBatch = readonly Partial<{ id: number; name: string }>[];
type Assert<T extends true> = T;
type InsertManyAcceptsReadonlyBatch = Assert<
  ReadonlyBatch extends Parameters<BatchRepository["insertMany"]>[0] ? true : false
>;
type InsertManyReturnsNumber = Assert<
  Awaited<ReturnType<BatchRepository["insertMany"]>> extends number ? true : false
>;
void [route, Methods, session(auth)];
`);
  await writeFile(join(consumer, "mcp-observability.ts"), `import { Rossa, observeMcpTool } from "rossa";
import type { ctx, McpToolOutcomeEvent, ObservabilityEvent, ObservabilityOptions, ObservabilitySink, RossaOptions } from "rossa";

const sink: ObservabilitySink = (event: ObservabilityEvent) => {
  if (event.type !== "mcp.tool.outcome") return;
  const outcomeEvent: McpToolOutcomeEvent = event;
  const eventType: "mcp.tool.outcome" = outcomeEvent.type;
  void eventType;
};
const observability: ObservabilityOptions = { sink, trustIncomingCorrelationId: true };
const options: RossaOptions = { observability };
const app = new Rossa(options);
declare const context: ctx;
const callback = () => ({ content: [{ type: "text" as const, text: "packed-mcp-observability" }] });
const result: Promise<ReturnType<typeof callback>> = observeMcpTool(
  context,
  "packed-tool",
  callback,
  new AbortController().signal,
);
const outcome: McpToolOutcomeEvent["outcome"] = "input_required";
void [app, result, outcome];
`);
  await writeFile(join(consumer, "contract-client-smoke.ts"), `import { Methods, Rossa, generateFetchClient, generateOpenAPIDocument, operation, route, z } from "rossa";
import type { ctx } from "rossa";

const packedItem = z.object({ id: z.string(), name: z.string() });
@route("/contract-items/:id")
class ContractItemController extends Methods {
  @operation({
    operationId: "readPackedItem",
    params: { schema: z.object({ id: z.string() }) },
    responses: {
      "200": { description: "Packed item", content: { "application/json": { schema: packedItem } } },
      "404": { description: "Not found" },
    },
    security: [],
    summary: "Read an item from the packed smoke application",
  })
  get({ params, res }: ctx<{ id: string }>): Response {
    return res.json({ id: params.id, name: "packed-contract-smoke" });
  }
}

const app = new Rossa();
app.register(ContractItemController);
const snapshot = app.getOpenAPISnapshot();
const document = generateOpenAPIDocument(snapshot, {
  title: "Packed contract smoke",
  version: "1.0.0",
  servers: [{ url: "https://api.example.test" }],
});
if (document.openapi !== "3.1.0" || !("/contract-items/{id}" in (document.paths as Record<string, unknown>))) {
  throw new Error("Packed OpenAPI generation did not include the registered HTTP operation.");
}
const lintDocument = {
  ...document,
  info: { ...document.info, license: { name: "MIT", identifier: "MIT" } },
};
await Bun.write(import.meta.dir + "/generated-openapi.json", JSON.stringify(lintDocument, null, 2) + "\\n");
const generatedSource = generateFetchClient(snapshot);
await Bun.write(import.meta.dir + "/generated-client.ts", generatedSource);

const server = app.serve({ hostname: "127.0.0.1", port: 0 });
try {
  const generated = await import(new URL("./generated-client.ts", import.meta.url).href) as {
    createClient(options: { baseUrl: string }): unknown;
    readPackedItem(client: unknown, input: { params: { id: string } }): Promise<{ kind: string; status?: number; data?: { id?: string; name?: string } }>;
  };
  const client = generated.createClient({ baseUrl: server.url.origin });
  const result = await generated.readPackedItem(client, { params: { id: "packed-item" } });
  if (result.kind !== "response" || result.status !== 200 || result.data?.id !== "packed-item" || result.data.name !== "packed-contract-smoke") {
    throw new Error("Generated packed Fetch client did not round-trip the live decorated route.");
  }
  console.log("Packed OpenAPI/client smoke passed generation, declared types and a live HTTP round trip.");
} finally {
  server.stop(true);
}
`);
  await run(
    ["bun", "add", packageArchive, `typescript@${consumerTypeScriptVersion}`, "@types/bun@1.4.5", `--cache-dir=${isolatedCache}`],
    consumer,
    { BUN_INSTALL_GLOBAL_DIR: join(staging, ".consumer-global"), BUN_INSTALL_CACHE_DIR: isolatedCache },
  );
  await writeFile(join(consumer, "shared-identity.ts"), `import { Methods as NativeMethods, route as nativeRoute, Rossa } from "rossa";
import { Methods, route } from "rossa/core";
if (Methods !== NativeMethods || route !== nativeRoute) throw Error("Package entry points do not share route identity");
@route("/shared") class Shared extends Methods { get() { return new Response("shared"); } }
class Fallback extends NativeMethods { get() { return new Response("fallback", { status: 404 }); } }
const app = new Rossa(); app.register(Shared); app.registerFallback(Fallback);
if (await (await app.test(new Request("http://localhost/shared"))).text() !== "shared") throw Error("Shared decorated route failed");
if (await (await app.test(new Request("http://localhost/missing"))).text() !== "fallback") throw Error("Shared fallback failed");
`);
  await run(["bun", "shared-identity.ts"], consumer);
  await verifyMarkdownTargets(join(consumer, "node_modules", "rossa"));
  await run(["bun", "x", "rossa", "help"], consumer);
  await run(["bun", "x", "rossa", "generate", "controller", "PackedSmoke", "--out", "cli-generated"], consumer);
  await run(["bun", "x", "rossa", "generate", "resource", "PackedItem", "--out", "cli-generated"], consumer);
  if (!(await Bun.file(join(consumer, "cli-generated/src/PackedSmokeController.ts")).exists())
    || !(await Bun.file(join(consumer, "cli-generated/src/PackedItemResource.ts")).exists())) {
    throw new Error("The installed package CLI did not create its controller and resource files.");
  }
  await run(["bun", "contract-client-smoke.ts"], consumer);
  await run([
    redoclyBinary,
    "lint",
    join(consumer, "generated-openapi.json"),
  ], staging);
  const ignoreStagingConfig = Number(consumerTypeScriptVersion.split(".")[0]) >= 7
    ? ["--ignoreConfig"]
    : [];
  await run([
    "bun",
    "./node_modules/typescript/bin/tsc",
    ...ignoreStagingConfig,
    "--strict",
    "--noEmit",
    "--moduleResolution",
    "bundler",
    "--module",
    "esnext",
    "--target",
    "esnext",
    "consumer.ts",
  ], consumer);
  await run([
    "bun",
    "./node_modules/typescript/bin/tsc",
    ...ignoreStagingConfig,
    "--strict",
    "--noEmit",
    "--moduleResolution",
    "bundler",
    "--module",
    "esnext",
    "--target",
    "esnext",
    "plugin-api.types.ts",
  ], consumer);
  await run([
    "bun",
    "./node_modules/typescript/bin/tsc",
    ...ignoreStagingConfig,
    "--strict",
    "--noEmit",
    "--moduleResolution",
    "bundler",
    "--module",
    "esnext",
    "--target",
    "esnext",
    "mcp-observability.ts",
  ], consumer);
  await run([
    "bun",
    "./node_modules/typescript/bin/tsc",
    ...ignoreStagingConfig,
    "--strict",
    "--noEmit",
    "--moduleResolution",
    "bundler",
    "--module",
    "esnext",
    "--target",
    "esnext",
    "public-api.ts",
  ], consumer);
  await run([
    "bun",
    "./node_modules/typescript/bin/tsc",
    ...ignoreStagingConfig,
    "--strict",
    "--exactOptionalPropertyTypes",
    "--noEmit",
    "--moduleResolution",
    "bundler",
    "--module",
    "esnext",
    "--target",
    "esnext",
    "--lib",
    "ES2022,DOM",
    "generated-client.ts",
  ], consumer);
  await run(["bun", "consumer.ts"], consumer);
  await run(["bun", "public-api.ts"], consumer);
  console.log(`Package smoke passed with TypeScript ${consumerTypeScriptVersion} in isolated staging: ${staging}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
