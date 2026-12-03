#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

type PackageInfo = { name: string; version: string; root: string; sha256: string; exports: Set<string>; declaration: string; readme: string; changelog: string };

async function unpack(archive: string, into: string): Promise<void> {
  await mkdir(into, { recursive: true });
  const child = Bun.spawn(["tar", "-xzf", archive, "-C", into], { stdout: "ignore", stderr: "pipe" });
  const error = await new Response(child.stderr).text();
  const code = await child.exited;
  if (code !== 0) throw new Error(`tar failed for ${archive}: ${error}`);
}

function exportedNames(declaration: string): Set<string> {
  const names = new Set<string>();
  for (const line of declaration.split("\n")) {
    if (!/^export(?: type)? \{/.test(line)) continue;
    const body = line.slice(line.indexOf("{") + 1, line.lastIndexOf("}"));
    for (const item of body.split(",")) {
      const parts = item.trim().split(/\s+as\s+/);
      const name = parts.at(-1)?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

async function loadPackage(archive: string, root: string): Promise<PackageInfo> {
  await unpack(archive, root);
  const packageRoot = join(root, "package");
  const manifest = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8")) as { name: string; version: string };
  const declaration = await readFile(join(packageRoot, "dist/index.d.ts"), "utf8");
  const [readme, changelog, bytes] = await Promise.all([
    readFile(join(packageRoot, "README.md"), "utf8"),
    readFile(join(packageRoot, "CHANGELOG.md"), "utf8"),
    readFile(archive),
  ]);
  return { ...manifest, root: packageRoot, sha256: createHash("sha256").update(bytes).digest("hex"), exports: exportedNames(declaration), declaration, readme, changelog };
}

const [baselineArchive, candidateArchive] = Bun.argv.slice(2);
if (!baselineArchive || !candidateArchive) {
  console.error("Usage: bun run scripts/release/compare-0.1.7.ts <rossa-0.1.7.tgz> <candidate.tgz>");
  process.exit(2);
}

const scratch = await mkdtemp(join(tmpdir(), "rossa-release-compare-"));
try {
  const baseline = await loadPackage(baselineArchive, join(scratch, "baseline"));
  const candidate = await loadPackage(candidateArchive, join(scratch, "candidate"));
  if (baseline.name !== "rossa" || baseline.version !== "0.1.7") throw new Error(`Expected rossa@0.1.7 baseline, got ${baseline.name}@${baseline.version}`);
  const removed = [...baseline.exports].filter((name) => !candidate.exports.has(name)).sort();
  const added = [...candidate.exports].filter((name) => !baseline.exports.has(name)).sort();
  const oldSession = baseline.declaration.match(/constructor\(config: AuthConfig, salt\?: string\)[\s\S]{0,700}?abstract deleteSession\(session: ServerSide, headers: Headers\): Promise<void>;/)?.[0];
  const newSession = candidate.declaration.match(/constructor\(config: AuthConfig, salt: string, store: SessionStore<TData>\)[\s\S]{0,500}?openSession\(/)?.[0];
  const legacyMcp = baseline.declaration.match(/registerMCP\([^\n]+/);
  const currentMcp = candidate.declaration.match(/registerMCP\([^\n]+/);

  console.log(`# Published API comparison: ${baseline.name}@${baseline.version} → ${candidate.name}@${candidate.version}`);
  console.log(`baseline sha256: ${baseline.sha256}`);
  console.log(`candidate sha256: ${candidate.sha256}`);
  console.log(`baseline root exports: ${baseline.exports.size}; candidate root exports: ${candidate.exports.size}`);
  console.log(`removed root exports (${removed.length}): ${removed.join(", ") || "none"}`);
  console.log(`added root exports (${added.length}): ${added.join(", ") || "none"}`);
  console.log(`legacy session constructor/abstract hooks detected: ${Boolean(oldSession)}`);
  console.log(`versioned session constructor detected: ${Boolean(newSession)}`);
  console.log(`legacy MCP declaration: ${legacyMcp?.[0] ?? "not found"}`);
  console.log(`candidate MCP declaration: ${currentMcp?.[0] ?? "not found"}`);
  console.log(`baseline README MCP references: ${baseline.readme.includes("MCP")}; candidate README MCP references: ${candidate.readme.includes("MCP")}`);
  console.log(`baseline and candidate changelogs present: ${Boolean(baseline.changelog && candidate.changelog)}`);
  if (!oldSession || !newSession) throw new Error("Expected session API signatures were not found; inspect declaration layout before accepting this comparison.");
} finally {
  await rm(scratch, { recursive: true, force: true });
}
