#!/usr/bin/env bun
import { generateFetchClient } from "../contracts/client-generator";
import { generateOpenAPIDocument } from "../contracts/openapi";
import { loadProjectApp, canonicalJson, writeNewFiles } from "./project";
import { scaffoldFiles, type ScaffoldKind } from "./scaffold";

const HELP = `Rossa project tooling

Usage:
  rossa help
  rossa generate <controller|resource> <Name> [--out <directory>]
  rossa routes --entry <file> [--export <name>]
  rossa contracts --entry <file> [--export <name>] [--out <directory>] [--title <title>] [--version <version>]
  rossa diagnostics --entry <file> [--export <name>]

Project commands import the specified entry and read its exported Rossa app.
Export the configured app as \`app\`; commands never call app.start() or app.serve().
Plugin registration remains explicit through app.usePlugin(...).
`;

interface Parsed {
  readonly positionals: string[];
  readonly options: Map<string, string>;
}

function parse(args: string[]): Parsed {
  const positionals: string[] = [];
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index++) {
    const value = args[index]!;
    if (!value.startsWith("--")) {
      positionals.push(value);
      continue;
    }
    const key = value.slice(2);
    if (!["entry", "export", "out", "title", "version"].includes(key)) throw new Error(`Unknown option: ${value}`);
    const setting = args[++index];
    if (!setting || setting.startsWith("--")) throw new Error(`Option ${value} requires a value.`);
    if (options.has(key)) throw new Error(`Option ${value} may be supplied only once.`);
    options.set(key, setting);
  }
  return { positionals, options };
}

function option(parsed: Parsed, name: string, fallback?: string): string {
  const value = parsed.options.get(name) ?? fallback;
  if (!value) throw new Error(`Missing required option --${name}.`);
  return value;
}

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    if (rest.length) throw new Error("Help does not accept additional arguments.");
    console.log(HELP);
    return;
  }
  const parsed = parse(rest);
  if (command === "generate") {
    const [kindValue, name] = parsed.positionals;
    if ((kindValue !== "controller" && kindValue !== "resource") || !name || parsed.positionals.length !== 2) {
      throw new Error("Usage: rossa generate <controller|resource> <Name> [--out <directory>].");
    }
    const kind = kindValue as ScaffoldKind;
    const root = option(parsed, "out", ".");
    const files = Object.fromEntries(Object.entries(scaffoldFiles(kind, name)).map(([path, content]) => [`${root.replace(/\/$/, "")}/${path}`, content]));
    const created = await writeNewFiles(files);
    console.log(`Generated ${created.join(", ")}`);
    return;
  }
  if (parsed.positionals.length) throw new Error(`Unexpected argument: ${parsed.positionals[0]}`);
  if (!["routes", "contracts", "diagnostics"].includes(command)) throw new Error(`Unknown command: ${command}. Run 'rossa help'.`);
  const app = await loadProjectApp({ entry: option(parsed, "entry"), exportName: option(parsed, "export", "app") });
  if (command === "routes") {
    const routes = app.getDiagnostics().routes;
    console.log(routes.length ? routes.map((route) => `${route.methods.join(", ").padEnd(16)} ${route.transport.padEnd(10)} ${route.path}`).join("\n") : "No routes registered.");
    return;
  }
  if (command === "diagnostics") {
    console.log(canonicalJson(app.getDiagnostics()));
    return;
  }
  if (command === "contracts") {
    const snapshot = app.getOpenAPISnapshot();
    const title = option(parsed, "title", "Rossa API");
    const version = option(parsed, "version", "0.0.0");
    const document = generateOpenAPIDocument(snapshot, { title, version });
    const client = generateFetchClient(snapshot);
    const out = option(parsed, "out", "generated").replace(/\/$/, "");
    const created = await writeNewFiles({ [`${out}/openapi.json`]: canonicalJson(document), [`${out}/fetch-client.ts`]: `${client.replace(/\s*$/, "")}\n` });
    console.log(`Generated ${created.join(", ")}`);
    return;
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : "CLI command failed."}`);
  process.exitCode = 1;
}
