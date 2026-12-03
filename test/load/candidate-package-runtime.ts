import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export interface CandidateRuntimeMetadata {
  benchmarkTarballSha256: string;
  benchmarkRuntimePath: string;
  benchmarkRuntimeSha256: string;
}

export interface BenchmarkRuntime {
  exports: Record<string, any>;
  metadata?: CandidateRuntimeMetadata;
}

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Load the checked-out source by default, or the exact local candidate archive when requested. */
export async function loadBenchmarkRuntime(): Promise<BenchmarkRuntime> {
  const archiveSetting = process.env.ROSSA_CANDIDATE_TARBALL;
  if (!archiveSetting) return { exports: await import("../../src/index") };

  const archivePath = resolve(archiveSetting);
  if (!existsSync(archivePath)) throw new Error(`Candidate tarball does not exist: ${archivePath}`);
  const archiveBytes = readFileSync(archivePath);
  const archiveSha256 = sha256(archiveBytes);
  const temporaryRoot = mkdtempSync(join(tmpdir(), "rossa-candidate-benchmark-"));
  try {
    const nodeModules = join(temporaryRoot, "node_modules");
    const packageDirectory = join(nodeModules, "rossa");
    mkdirSync(packageDirectory, { recursive: true });
    const unpack = Bun.spawnSync(["tar", "-xzf", archivePath, "-C", packageDirectory, "--strip-components=1"], {
      stdout: "pipe", stderr: "pipe",
    });
    if (unpack.exitCode !== 0) {
      throw new Error(`Candidate package extraction failed (${unpack.exitCode}): ${unpack.stderr.toString().trim()}`);
    }
    const packageManifest = JSON.parse(readFileSync(join(packageDirectory, "package.json"), "utf8")) as { name?: string };
    if (packageManifest.name !== "rossa") throw new Error(`Candidate archive contains unexpected package: ${packageManifest.name ?? "unnamed"}`);
    // Reuse the repository's already installed, lockfile-pinned dependencies without network access.
    const repositoryNodeModules = resolve(import.meta.dir, "../../node_modules");
    for (const dependency of ["@modelcontextprotocol", "@xyrah", "reflect-metadata"]) {
      const dependencyPath = join(repositoryNodeModules, dependency);
      if (!existsSync(dependencyPath)) throw new Error(`Required installed benchmark dependency is missing: ${dependencyPath}`);
      const linkPath = join(nodeModules, dependency);
      mkdirSync(dirname(linkPath), { recursive: true });
      symlinkSync(dependencyPath, linkPath, "dir");
    }
    if (sha256(readFileSync(archivePath)) !== archiveSha256) {
      throw new Error("Candidate tarball changed during installation; archive identity is unverified");
    }

    const runtimePath = resolve(packageDirectory, "dist/index.js");
    if (!existsSync(runtimePath)) throw new Error(`Candidate runtime entrypoint is missing: ${runtimePath}`);
    const runtimeBytes = readFileSync(runtimePath);
    const metadata = {
      benchmarkTarballSha256: archiveSha256,
      benchmarkRuntimePath: runtimePath,
      benchmarkRuntimeSha256: sha256(runtimeBytes),
    };
    const exports = await import(runtimePath);

    // Child benchmark processes may import the same module independently; each owns and cleans its install.
    process.once("exit", () => rmSync(temporaryRoot, { recursive: true, force: true }));
    return { exports, metadata };
  } catch (error) {
    rmSync(temporaryRoot, { recursive: true, force: true });
    throw error;
  }
}
