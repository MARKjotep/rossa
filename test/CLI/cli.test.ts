import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonicalJson, loadProjectApp, writeNewFiles } from "../../src/cli/project";
import { scaffoldFiles } from "../../src/cli/scaffold";

const main = resolve(import.meta.dir, "../../src/cli/main.ts");
const fixture = resolve(import.meta.dir, "fixtures/app.ts");
const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "rossa-cli-test-"));
  tempDirs.push(path);
  return path;
}

function run(cwd: string, ...args: string[]) {
  return Bun.spawnSync(["bun", main, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe("Rossa CLI", () => {
  test("help and scaffold generation use current controller grammar", async () => {
    const cwd = await tempDir();
    const help = run(cwd, "help");
    expect(help.exitCode).toBe(0);
    expect(help.stdout.toString()).toContain("diagnostics --entry");

    const generated = run(cwd, "generate", "controller", "Hello", "--out", "app");
    expect(generated.exitCode).toBe(0);
    const source = await readFile(join(cwd, "app/src/HelloController.ts"), "utf8");
    expect(source).toContain('@route("/hello")');
    expect(source).toContain("extends Methods");
    expect(await readFile(join(cwd, "app/test/HelloController.test.ts"), "utf8")).toContain("app.register(HelloController)");

    const duplicate = run(cwd, "generate", "controller", "Hello", "--out", "app");
    expect(duplicate.exitCode).toBe(1);
    expect(duplicate.stderr.toString()).toContain("Refusing to overwrite");
    expect(run(cwd, "generate", "resource", "Note").exitCode).toBe(0);
    expect(scaffoldFiles("resource", "Note")["src/NoteResource.ts"]).toContain("res.status(501).json");
  });

  test("project commands require explicit entry and introspect without starting app", async () => {
    const cwd = await tempDir();
    const noEntry = run(cwd, "routes");
    expect(noEntry.exitCode).toBe(1);
    expect(noEntry.stderr.toString()).toContain("--entry");

    const routes = run(cwd, "routes", "--entry", fixture);
    expect(routes.exitCode).toBe(0);
    expect(routes.stdout.toString()).toContain("GET");
    expect(routes.stdout.toString()).toContain("/cli-fixture");

    const diagnostics = run(cwd, "diagnostics", "--entry", fixture);
    expect(diagnostics.exitCode).toBe(0);
    expect(diagnostics.stdout.toString()).toContain('"schemaVersion": 1');
    expect(diagnostics.stdout.toString()).not.toContain("secret");

    const contracts = run(cwd, "contracts", "--entry", fixture, "--out", "api");
    expect(contracts.exitCode).toBe(0);
    expect(await readFile(join(cwd, "api/openapi.json"), "utf8")).toContain("/cli-fixture");
    expect(await readFile(join(cwd, "api/fetch-client.ts"), "utf8")).toContain("create");
  });

  test("output is deterministic, rejects traversal and refuses symlink escapes", async () => {
    const cwd = await tempDir();
    const original = { z: 1, a: { y: true, b: [2, 1] } };
    expect(canonicalJson(original)).toBe(canonicalJson(original));
    await expect(writeNewFiles({ "../escape.ts": "unsafe" })).rejects.toThrow("Unsafe output path");
    const outside = await tempDir();
    await symlink(outside, join(cwd, "linked"));
    // Check symlink ancestors before creating the first output, without changing cwd.
    const previous = process.cwd();
    try {
      process.chdir(cwd);
      await expect(writeNewFiles({ "linked/file.ts": "unsafe" })).rejects.toThrow("Unsafe output path through symlink");
    } finally {
      process.chdir(previous);
    }
    await mkdir(join(cwd, "src"), { recursive: true });
    await writeFile(join(cwd, "src/existing.ts"), "user data");
    const previous2 = process.cwd();
    try {
      process.chdir(cwd);
      await expect(writeNewFiles({ "src/existing.ts": "replacement" })).rejects.toThrow("Refusing to overwrite");
    } finally {
      process.chdir(previous2);
    }
    expect(await readFile(join(cwd, "src/existing.ts"), "utf8")).toBe("user data");
  });

  test("entry loader requires exported Rossa app", async () => {
    const app = await loadProjectApp({ entry: fixture });
    expect(app.getDiagnostics().routes[0]?.path).toBe("/cli-fixture");
  });
});
