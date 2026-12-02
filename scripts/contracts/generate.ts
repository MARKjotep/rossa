import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { generateFetchClient } from "../../src/contracts/client-generator";
import { generateOpenAPIDocument } from "../../src/contracts/openapi";
import { clientOptions, documentOptions, snapshot } from "./sample-snapshot";

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

function canonicalJson(value: unknown): string {
  const normalize = (input: unknown): JsonValue => {
    if (Array.isArray(input)) return input.map(normalize);
    if (input !== null && typeof input === "object") {
      const output: Record<string, JsonValue> = {};
      for (const key of Object.keys(input).sort()) output[key] = normalize((input as Record<string, unknown>)[key]);
      return output;
    }
    if (input === null || typeof input === "string" || typeof input === "boolean" || typeof input === "number") return input;
    throw new TypeError(`Cannot serialize contract output value of type ${typeof input}.`);
  };
  return `${JSON.stringify(normalize(value), null, 2)}\n`;
}

const outputFiles = [
  {
    path: resolve("test/Contracts/generated/openapi.json"),
    content: canonicalJson(generateOpenAPIDocument(snapshot, documentOptions)),
  },
  {
    path: resolve("test/Contracts/generated/fetch-client.ts"),
    content: `${generateFetchClient(snapshot, clientOptions).replace(/\s*$/, "")}\n`,
  },
];

const mode = process.argv[2];
if (mode !== "--write" && mode !== "--check") {
  throw new Error("Usage: bun run scripts/contracts/generate.ts --write|--check");
}

if (mode === "--write") {
  for (const file of outputFiles) {
    await mkdir(dirname(file.path), { recursive: true });
    await writeFile(file.path, file.content, "utf8");
    console.log(`Generated ${file.path}`);
  }
} else {
  let stale = false;
  for (const file of outputFiles) {
    let current: string;
    try {
      current = await readFile(file.path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      current = "";
    }
    if (current !== file.content) {
      stale = true;
      console.error(`Stale generated contract output: ${file.path}. Run bun run contracts:generate to refresh it.`);
    }
  }
  if (stale) process.exitCode = 1;
  else console.log("Generated contract outputs are up to date.");
}
