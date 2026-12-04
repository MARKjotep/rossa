import { rename, rm } from "node:fs/promises";
import { rollup } from "rollup";
import dts from "rollup-plugin-dts";

const output = new URL("./dist/", import.meta.url);

// Remove any prior build first so a failed build cannot leave publishable stale files.
await rm(output, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: ["./src/index.ts"],
  outdir: "./dist",
  target: "bun",
  splitting: false,
  minify: false,
  packages: "bundle",
  external: ["bun", "reflect-metadata", "@modelcontextprotocol/server"],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("Bun bundling failed; refusing to produce package artifacts.");
}

const cli = await Bun.build({
  entrypoints: ["./src/cli/main.ts"],
  outdir: "./dist",
  naming: "cli.js",
  target: "bun",
  splitting: false,
  minify: false,
  packages: "bundle",
  external: ["bun", "reflect-metadata", "@modelcontextprotocol/server"],
});
if (!cli.success) {
  for (const log of cli.logs) console.error(log);
  throw new Error("Bun CLI bundling failed; refusing to produce package artifacts.");
}

const typecheck = Bun.spawnSync(
  ["./node_modules/.bin/tsc", "--project", "tsconfig.build.json"],
  { stdout: "inherit", stderr: "inherit" },
);
if (typecheck.exitCode !== 0) {
  throw new Error(`Declaration generation failed with exit code ${typecheck.exitCode}.`);
}

const declarations = await rollup({
  input: "./dist/index.d.ts",
  plugins: [dts({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./dist/*"] } } })],
});
try {
  await declarations.write({ file: "./dist/index.bundle.d.ts", format: "es" });
} finally {
  await declarations.close();
}
await rename("./dist/index.bundle.d.ts", "./dist/index.d.ts");

for (const path of ["./dist/index.js", "./dist/index.d.ts", "./dist/cli.js"]) {
  if (!(await Bun.file(path).exists())) {
    throw new Error(`Build did not produce required package target: ${path}`);
  }
}
