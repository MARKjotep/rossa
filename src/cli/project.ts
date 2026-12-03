import { lstat, mkdir, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Rossa } from "../core/rossa.core";

export interface ProjectOptions {
  readonly entry: string;
  readonly exportName?: string;
}

export async function loadProjectApp(options: ProjectOptions): Promise<Rossa> {
  const entry = resolve(process.cwd(), options.entry);
  let loaded: Record<string, unknown>;
  try {
    loaded = await import(pathToFileURL(entry).href) as Record<string, unknown>;
  } catch {
    throw new Error(`Could not load project entry: ${options.entry}.`);
  }
  const exportName = options.exportName ?? "app";
  const app = loaded[exportName];
  if (app === null || typeof app !== "object"
    || typeof (app as Rossa).getDiagnostics !== "function"
    || typeof (app as Rossa).getOpenAPISnapshot !== "function") {
    throw new Error(`Project entry ${options.entry} must export a Rossa instance as '${exportName}'.`);
  }
  return app as Rossa;
}

function contained(root: string, target: string): boolean {
  const path = relative(root, target);
  return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

/** Create new project files without traversing outside cwd or replacing existing files. */
export async function writeNewFiles(files: Readonly<Record<string, string>>): Promise<string[]> {
  const root = await realpath(process.cwd());
  const destinations = Object.keys(files).map((path) => {
    if (isAbsolute(path)) throw new Error(`Unsafe output path: ${path}`);
    const target = resolve(root, path);
    if (!contained(root, target)) throw new Error(`Unsafe output path: ${path}`);
    return { path, target };
  });
  for (const { path, target } of destinations) {
    try {
      await lstat(target);
      throw new Error(`Refusing to overwrite existing file: ${path}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    let parent = dirname(target);
    while (contained(root, parent)) {
      const physical = await realpath(parent).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return undefined;
        throw error;
      });
      if (physical && !contained(root, physical)) throw new Error(`Unsafe output path through symlink: ${path}`);
      if (parent === root) break;
      parent = dirname(parent);
    }
  }
  const written: string[] = [];
  for (const { path, target } of destinations) {
    await mkdir(dirname(target), { recursive: true });
    // wx makes a concurrent creation non-destructive as well.
    await writeFile(target, files[path]!, { encoding: "utf8", flag: "wx" });
    written.push(path);
  }
  return written;
}

export function canonicalJson(value: unknown): string {
  const sort = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sort);
    if (input !== null && typeof input === "object") {
      return Object.fromEntries(Object.keys(input).sort().map((key) => [key, sort((input as Record<string, unknown>)[key])]));
    }
    return input;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}
