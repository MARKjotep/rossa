export type ScaffoldKind = "controller" | "resource";

const isIdentifier = (name: string): boolean => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)
  && !new Set(["await", "break", "case", "catch", "class", "const", "default", "delete", "do", "else", "enum", "export", "extends", "false", "finally", "for", "function", "if", "import", "in", "instanceof", "let", "new", "null", "return", "super", "switch", "this", "throw", "true", "try", "typeof", "var", "void", "while", "with"]).has(name);

function className(name: string, kind: ScaffoldKind): string {
  const normalized = name.replace(/(^|[-_\s])([a-z])/g, (_all, _sep: string, letter: string) => letter.toUpperCase());
  const result = normalized.endsWith(kind === "controller" ? "Controller" : "Resource")
    ? normalized
    : `${normalized}${kind === "controller" ? "Controller" : "Resource"}`;
  if (!isIdentifier(result)) throw new Error(`Invalid ${kind} name: use a TypeScript identifier or kebab-case name.`);
  return result;
}

function routePath(name: string): string {
  return `/${name.replace(/(?:Controller|Resource)$/i, "").replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
}

export function scaffoldFiles(kind: ScaffoldKind, name: string): Readonly<Record<string, string>> {
  const typeName = className(name, kind);
  const url = routePath(typeName);
  const classSource = kind === "controller"
    ? `import { Methods, route } from "rossa";\nimport type { ctx } from "rossa";\n\n@route("${url}")\nexport class ${typeName} extends Methods {\n  get({ res }: ctx): Response {\n    return res.json({ message: "${typeName} is ready" });\n  }\n}\n`
    : `import { Methods, route } from "rossa";\nimport type { ctx } from "rossa";\n\n@route("${url}")\nexport class ${typeName} extends Methods {\n  get({ res }: ctx): Response {\n    return res.json({ items: [] });\n  }\n\n  post({ res }: ctx): Response {\n    return res.status(501).json({ message: "Implement ${typeName} creation" });\n  }\n}\n`;
  const testSource = `import { expect, test } from "bun:test";\nimport { Rossa } from "rossa";\nimport { ${typeName} } from "../src/${typeName}";\n\ntest("${typeName} registers its route", () => {\n  const app = new Rossa();\n  app.register(${typeName});\n  expect(app.getPaths()).toEqual(["${url}"]);\n});\n`;
  return Object.freeze({ [`src/${typeName}.ts`]: classSource, [`test/${typeName}.test.ts`]: testSource });
}
