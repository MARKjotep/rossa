import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dir, "../..");
const staging = await mkdtemp(join(tmpdir(), "rossa-package-").replaceAll("\\", "/"));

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
  await mkdir(join(staging, "scripts"), { recursive: true });
  for (const path of ["src", "doc", "scripts/release", "builder.ts", "tsconfig.json", "tsconfig.build.json", "package.json", "bun.lock", ".npmignore", "README.md", "CHANGELOG.md", "SECURITY.md", "LICENSE"]) {
    await cp(join(root, path), join(staging, path), { recursive: true });
  }

  const isolatedCache = join(staging, ".bun-cache");
  await run(["bun", "install", "--frozen-lockfile", `--cache-dir=${isolatedCache}`], staging);
  await run(["bun", "run", "build"], staging);

  const jsPath = join(staging, "dist/index.js");
  const dtsPath = join(staging, "dist/index.d.ts");
  if (!(await Bun.file(jsPath).exists()) || !(await Bun.file(dtsPath).exists())) {
    throw new Error("Staged build is missing the manifest's JavaScript or declaration target.");
  }

  const packageJson = JSON.parse(await readFile(join(staging, "package.json"), "utf8"));
  if (packageJson.main !== "dist/index.js" || packageJson.types !== "dist/index.d.ts") {
    throw new Error("Package manifest targets differ from the checked staged build outputs.");
  }

  const packDir = join(staging, "pack");
  const tarballName = `${packageJson.name.replace(/^@/, "").replaceAll("/", "-")}-${packageJson.version}.tgz`;
  await run(["bun", "pm", "pack", "--destination", packDir], staging);

  const consumer = join(staging, "consumer");
  await mkdir(consumer, { recursive: true });
  await writeFile(join(consumer, "package.json"), '{"private":true,"type":"module"}\n');
  await writeFile(join(consumer, "consumer.ts"), `import { Rossa, route, Methods } from "rossa";\nimport type { RossaOptions } from "rossa";\nconst options: RossaOptions = {};\nvoid [Rossa, route, Methods, options];\n`);
  await run(
    ["bun", "add", join(packDir, tarballName), "typescript@5.9.3", `--cache-dir=${isolatedCache}`],
    consumer,
    { BUN_INSTALL_GLOBAL_DIR: join(staging, ".consumer-global"), BUN_INSTALL_CACHE_DIR: isolatedCache },
  );
  await verifyMarkdownTargets(join(consumer, "node_modules", "rossa"));
  await run(["bun", "./node_modules/typescript/bin/tsc", "--strict", "--noEmit", "--moduleResolution", "bundler", "--module", "esnext", "--target", "esnext", "consumer.ts"], consumer);
  await run(["bun", "-e", 'import { Rossa, route, Methods } from "rossa"; if (!Rossa || !route || !Methods) throw new Error("missing public exports");'], consumer);
  console.log(`Package smoke passed in isolated staging: ${staging}`);
} finally {
  await rm(staging, { recursive: true, force: true });
}
