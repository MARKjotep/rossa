import { rename, rm } from "node:fs/promises";
import { rollup } from "rollup";
import dts from "rollup-plugin-dts";

const output = new URL("./dist/", import.meta.url);

// Remove any prior build first so a failed build cannot leave publishable stale files.
await rm(output, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: ["./src/index.ts", "./src/core.ts", "./src/cloudflare.ts"],
  outdir: "./dist",
  target: "bun",
  splitting: true,
  naming: { entry: "[name].js", chunk: "chunk-[hash].js" },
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
  input: { index: "./dist/index.d.ts", core: "./dist/core.d.ts", cloudflare: "./dist/cloudflare.d.ts" },
  plugins: [dts({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./dist/*"] } } })],
});
try { await declarations.write({ dir: "./dist/types-bundle", format: "es", entryFileNames: "[name].d.ts", chunkFileNames: "types-[hash].d.ts" }); }
finally { await declarations.close(); }
for (const file of await (await import("node:fs/promises")).readdir("./dist/types-bundle")) {
  await rename(`./dist/types-bundle/${file}`, `./dist/${file}`);
}
await rm("./dist/types-bundle", { recursive: true, force: true });

for (const path of ["./dist/index.js", "./dist/index.d.ts", "./dist/cli.js", "./dist/core.js", "./dist/core.d.ts", "./dist/cloudflare.js", "./dist/cloudflare.d.ts"]) {
  if (!(await Bun.file(path).exists())) {
    throw new Error(`Build did not produce required package target: ${path}`);
  }
}
