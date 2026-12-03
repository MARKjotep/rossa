import { describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { generateFetchClient } from "../../src/contracts/client-generator";
import type { HttpOperationDescriptor } from "../../src/contracts/operation.contract";
import type { OpenAPIRouterSnapshot } from "../../src/contracts/openapi";
import { getFreePort } from "../helpers";

const operation = (overrides: Partial<HttpOperationDescriptor> = {}): HttpOperationDescriptor => ({
  operationId: "readItem", method: "POST", path: "/items/:id",
  params: { wire: { type: "object", properties: { id: { type: "string" } }, required: ["id"] }, fields: { id: { required: true } } },
  query: { wire: { type: "object", properties: { tag: { type: "array", items: { type: "string" } }, page: { type: "string" } }, required: ["page"] }, fields: { tag: "repeat", page: "scalar" } },
  headers: { wire: { type: "object", properties: { "x-mode": { type: "string" } }, required: ["x-mode"] }, fields: { "x-mode": { required: true } } },
  body: { content: { "application/json": { codec: "json", schema: { wire: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } } }, "text/plain": { codec: "text" }, "application/octet-stream": { codec: "bytes" } }, required: true, maxBytes: 1024 },
  responses: { "200": { description: "ok", content: { "application/json": { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false } } }, "201": { description: "created", content: { "text/plain": { type: "string" } } }, "202": { description: "image", content: { "image/png": { type: "string", format: "binary" } } }, "207": { description: "text binary annotation", content: { "text/plain": { type: "string", format: "binary" } } }, "208": { description: "composition sibling typing", content: { "application/json": { oneOf: [{ type: "object", properties: { flag: { const: true } }, required: ["flag"] }, { type: "object", properties: { other: { const: true } }, required: ["other"] }], type: "object", required: ["name"], properties: { name: { type: "string" } } } } }, "209": { description: "allOf intersection", content: { "application/json": { allOf: [{ type: "object", properties: { left: { type: "string" } }, required: ["left"] }, { type: "object", properties: { right: { type: "number" } }, required: ["right"] }] } } }, "409": { description: "conflict" } },
  security: [["apiKey", "bearer"].reduce((requirement, name) => Object.assign(requirement, { [name]: [] }), {} as Record<string, string[]>)],
  ...overrides,
});

const snapshot = (op = operation()) => ({ operations: [op], routes: [{ path: op.path, methods: [op.method] }] });
const generatorOptions = { securitySchemes: { apiKey: { type: "apiKey", in: "query", name: "key" }, bearer: { type: "http", scheme: "bearer" } } as const };
const typeScriptCompiler = [process.execPath, resolve(import.meta.dir, "../../node_modules/typescript/bin/tsc")];

function reverseObjectMaps(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reverseObjectMaps);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reverseObjectMaps(entry)]));
  }
  return value;
}

describe("standalone Fetch client generation", () => {
  it("is deterministic, emits only web APIs, and diagnoses unsupported schemas", () => {
    const source = generateFetchClient(snapshot(), generatorOptions);
    expect(generateFetchClient(snapshot(), generatorOptions)).toBe(source);
    expect(source).not.toMatch(/from ["'](?:bun|rossa|@xyrah|yvee)/i);
    expect(source).toContain("export type readItemInput");
    expect(source).toContain("UnexpectedStatus");
    expect(source).toContain('readonly status: 202; readonly mediaType: "image/png"; readonly data: Uint8Array');
    expect(source).toContain('readonly status: 207; readonly mediaType: "text/plain"; readonly data: string');
    const badResponse = operation({ responses: { "200": { description: "bad", content: { "application/json": { type: "weird" } } } } });
    expect(() => generateFetchClient(snapshot(badResponse), generatorOptions)).toThrow("operation readItem.responses.200.application/json.type");
    const unsupportedFormat = operation({ responses: { "200": { description: "bad", content: { "application/json": { type: "string", format: "date-time" } } } } });
    expect(() => generateFetchClient(snapshot(unsupportedFormat), generatorOptions)).toThrow("operation readItem.responses.200.application/json.format: only the binary annotation is supported");
    const unsupportedTextFormat = operation({ responses: { "200": { description: "bad", content: { "text/plain": { type: "string", format: "date-time" } } } } });
    expect(() => generateFetchClient(snapshot(unsupportedTextFormat), generatorOptions)).toThrow("operation readItem.responses.200.text/plain.format: only the binary annotation is supported");
    const unsupportedBinaryFormat = operation({ responses: { "200": { description: "bad", content: { "application/pdf": { type: "string", format: "uuid" } } } } });
    expect(() => generateFetchClient(snapshot(unsupportedBinaryFormat), generatorOptions)).toThrow("operation readItem.responses.200.application/pdf.format: only the binary annotation is supported");
    const nestedUnsupported = operation({ responses: { "200": { description: "bad", content: { "application/json": { oneOf: [{ type: "object" }], properties: { nested: { type: "string", format: "date-time" } } } } } } });
    expect(() => generateFetchClient(snapshot(nestedUnsupported), generatorOptions)).toThrow("operation readItem.responses.200.application/json.properties.nested.format: only the binary annotation is supported");
    const incompatibleCodec = operation({ responses: { "200": { description: "bad", content: { "application/pdf": { type: "object", properties: { bad: { type: "string" } } } } } } });
    expect(() => generateFetchClient(snapshot(incompatibleCodec), generatorOptions)).toThrow("operation readItem.responses.200.application/pdf: bytes media requires a string-compatible response schema");
    expect(() => generateFetchClient(snapshot(operation({ operationId: "createClient" })), generatorOptions)).toThrow("operation createClient.operationId: generated identifier createClient conflicts");
    expect(() => generateFetchClient(snapshot(operation({ operationId: "class" })), generatorOptions)).toThrow("operation class.operationId: reserved keyword");
    const optionalGroups = operation({ query: { wire: { type: "object", properties: { tag: { type: "array", items: { type: "string" } } } }, fields: { tag: "repeat" } }, headers: { wire: { type: "object", properties: { "x-mode": { type: "string" } } }, fields: { "x-mode": { required: false } } } });
    expect(generateFetchClient(snapshot(optionalGroups), generatorOptions)).toContain("query?:");
    expect(generateFetchClient(snapshot(optionalGroups), generatorOptions)).toContain("headers?:");
  });

  it("emits byte-identical client source for equivalent reordered snapshots", () => {
    const first = operation();
    const secondBase = operation({ operationId: "writeOther", method: "POST", path: "/other", components: { Other: { type: "object", properties: { alpha: { type: "string" }, beta: { type: "number" } } } }, security: [{ bearer: [] }] });
    const { params: _params, ...second } = secondBase;
    const snapshot: OpenAPIRouterSnapshot = {
      operations: [first, second],
      routes: [{ path: first.path, methods: [first.method] }, { path: second.path, methods: [second.method] }],
    };
    const expected = generateFetchClient(snapshot, generatorOptions);
    const reordered = reverseObjectMaps({ ...snapshot, operations: [...snapshot.operations].reverse(), routes: [...snapshot.routes].reverse() }) as OpenAPIRouterSnapshot;
    const reversedOptions = reverseObjectMaps(generatorOptions) as typeof generatorOptions;
    expect(generateFetchClient(reordered, reversedOptions)).toBe(expected);
  });

  it("resolves shared snapshot components and rejects conflicting declarations", () => {
    const first = operation({ responses: { "200": { description: "shared", content: { "application/json": { $ref: "#/components/schemas/Shared" } } }, "201": { description: "created" }, "202": { description: "image", content: { "image/png": { type: "string", format: "binary" } } }, "409": { description: "conflict" } } });
    const secondBase = operation({ operationId: "writeItem", method: "POST", path: "/items" });
    const { params: _unusedParams, ...withoutParams } = secondBase;
    const second = { ...withoutParams, components: { Shared: { type: "object", properties: { identifier: { type: "string" } }, required: ["identifier"] } } };
    const sharedSnapshot = { operations: [first, second], routes: [{ path: first.path, methods: [first.method] }, { path: second.path, methods: [second.method] }] };
    const source = generateFetchClient(sharedSnapshot, generatorOptions);
    expect(source).toContain('data: { "identifier": string }');
    const firstWithShared = { ...first, components: { Shared: { type: "object", properties: { identifier: { type: "string" } }, required: ["identifier"] } } };
    const conflicting = { ...second, components: { Shared: { type: "object", properties: { identifier: { type: "number" } } } } };
    expect(() => generateFetchClient({ ...sharedSnapshot, operations: [firstWithShared, conflicting] }, generatorOptions)).toThrow("operation writeItem.components.Shared: component conflicts");
  });

  it("deterministically validates JSON Schema structures and text responses", async () => {
    const dir = await mkdtemp(join(tmpdir(), "rossa-client-validation-"));
    try {
      const validationOperation = operation({
        security: [{}],
        components: { Numeric: { type: "number" } },
        responses: {
          "200": { description: "oneOf", content: { "application/json": { oneOf: [{ type: "number" }, { type: "integer" }] } } },
          "201": { description: "additional", content: { "application/json": { type: "object", additionalProperties: { type: "string" } } } },
          "202": { description: "enum", content: { "application/json": { enum: [{ value: 1 }] } } },
          "203": { description: "const", content: { "application/json": { const: [1, 2] } } },
          "204": { description: "ref sibling", content: { "application/json": { $ref: "#/components/schemas/Numeric", minimum: 5 } } },
          "205": { description: "text constraint", content: { "text/plain": { type: "string", minLength: 3, format: "binary" } } },
          "206": { description: "JSON binary annotation", content: { "application/json": { type: "string", format: "binary" } } },
          "207": {
            description: "composition siblings",
            content: { "application/json": { oneOf: [{ type: "object", required: ["flag"], properties: { flag: { const: true } } }, { type: "object", required: ["other"] }], type: "object", required: ["name"], properties: { name: { type: "string" } } } },
          },
          "208": { description: "JSON astral maximum", content: { "application/json": { type: "string", maxLength: 1 } } },
          "209": { description: "JSON astral minimum", content: { "application/json": { type: "string", minLength: 2 } } },
          "210": { description: "text astral maximum", content: { "text/plain": { type: "string", maxLength: 1 } } },
          "211": { description: "text astral minimum", content: { "text/plain": { type: "string", minLength: 2 } } },
          "212": { description: "parameterized JSON media", content: { "Application/JSON; charset=utf-8": { type: "string" } } },
        },
      });
      const source = generateFetchClient(snapshot(validationOperation), generatorOptions);
      expect(source).toContain('readonly status: 206; readonly mediaType: "application/json"; readonly data: string');
      await writeFile(join(dir, "client.ts"), source);
      const { createClient, readItem } = await import(`${join(dir, "client.ts")}?v=${Date.now()}`) as any;
      const candidates = [
        new Response("1", { status: 200, headers: { "content-type": "application/json" } }),
        Response.json({ x: 42 }, { status: 201 }),
        Response.json({ value: 1 }, { status: 202 }),
        Response.json([1, 2], { status: 203 }),
        Response.json(3, { status: 204 }),
        new Response("x", { status: 205, headers: { "content-type": "text/plain" } }),
        Response.json("plain", { status: 206 }),
        Response.json(42, { status: 207 }),
        Response.json({}, { status: 207 }),
        Response.json({ name: "valid", flag: true }, { status: 207 }),
        Response.json("😀", { status: 208 }),
        Response.json("😀", { status: 209 }),
        new Response("😀", { status: 210, headers: { "content-type": "text/plain" } }),
        new Response("😀", { status: 211, headers: { "content-type": "text/plain" } }),
        new Response('"parameterized"', { status: 212, headers: { "content-type": "application/json; charset=utf-8" } }),
      ];
      let index = 0;
      const client = createClient({ baseUrl: "https://example.test", fetch: async () => candidates[index++]! });
      const input = { params: { id: "x" }, query: { page: "1" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "n" } } };
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 200 }); // two matching oneOf branches
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 201 }); // additionalProperties schema
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 202 }); // object enum uses structural equality
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 203 }); // array const uses structural equality
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 204 }); // $ref sibling minimum survives resolution
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 205 }); // text constraints are checked
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 206, data: "plain" }); // JSON media ignores binary format annotation
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 207 }); // composition sibling type rejects a numeric response
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 207 }); // composition sibling requiredness applies
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 207, data: { name: "valid", flag: true } });
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 208, data: "😀" }); // one astral code point meets maxLength 1
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 209 }); // one astral code point fails minLength 2
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 210, data: "😀" }); // text maxLength uses code points
      expect(await readItem(client, input)).toMatchObject({ kind: "decode-error", status: 211 }); // text minLength uses code points
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 212, mediaType: "application/json", data: "parameterized" });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("deterministically allows anonymous security alternatives and separates input, auth, and Fetch failures", async () => {
    const dir = await mkdtemp(join(tmpdir(), "rossa-client-errors-"));
    try {
      const authOperation = operation({ security: [{}, { bearer: [] }] });
      await writeFile(join(dir, "client.ts"), generateFetchClient(snapshot(authOperation), generatorOptions));
      const { createClient, readItem } = await import(`${join(dir, "client.ts")}?v=${Date.now()}`) as any;
      let calls = 0;
      const client = createClient({ baseUrl: "https://example.test", fetch: async () => { calls++; return Response.json({ id: "ok" }); } });
      const input = { params: { id: "x" }, query: { page: "1" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "n" } } };
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 200 });
      expect(calls).toBe(1);
      expect(await readItem(client, { ...input, params: {} })).toMatchObject({ kind: "input-error" });
      const invalidSelection = createClient({ baseUrl: "https://example.test", auth: { wrong: "x" }, fetch: async () => { calls++; return Response.json({ id: "ok" }); } });
      expect(await readItem(invalidSelection, input)).toMatchObject({ kind: "auth-error" });
      const providerFailure = createClient({ baseUrl: "https://example.test", auth: async () => { throw new Error("provider failed"); }, fetch: async () => { calls++; return Response.json({ id: "ok" }); } });
      expect(await readItem(providerFailure, input)).toMatchObject({ kind: "auth-error" });
      const fetchFailure = createClient({ baseUrl: "https://example.test", fetch: async () => { throw new DOMException("cancelled", "AbortError"); } });
      expect(await readItem(fetchFailure, input)).toMatchObject({ kind: "fetch-error", aborted: true });
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it("compiles with DOM types and schema changes alter request and response acceptance", async () => {
    const dir = await mkdtemp(join(tmpdir(), "rossa-client-types-"));
    try {
      const source = generateFetchClient(snapshot(), generatorOptions);
      await writeFile(join(dir, "client.ts"), source);
      await writeFile(join(dir, "consumer.ts"), `import type { readItemInput, readItemResult } from "./client";
const accepted: readItemInput = { params: { id: "x" }, query: { tag: ["red", "blue"], page: "2" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "n" } } };
// @ts-expect-error required query group must be supplied
const missingQuery: readItemInput = { params: { id: "x" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "n" } } };
// @ts-expect-error required header group must be supplied
const missingHeaders: readItemInput = { params: { id: "x" }, query: { page: "2" }, body: { contentType: "application/json", value: { name: "n" } } };
// @ts-expect-error request schema requires name to be a string
const rejectedRequest: readItemInput = { params: { id: "x" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: 42 } } };
// @ts-expect-error repeated wire query fields accept string[], not nested arrays
const rejectedQuery: readItemInput = { params: { id: "x" }, query: { tag: [["red"]] }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "n" } } };
declare const result: readItemResult;
if (result.kind === "response" && result.status === 200 && result.mediaType === "application/json") { const id: string = result.data.id; }
// @ts-expect-error declared response schema exposes id as string
if (result.kind === "response" && result.status === 200 && result.mediaType === "application/json") { const id: number = result.data.id; }
if (result.kind === "response" && result.status === 202 && result.mediaType === "image/png") { const image: Uint8Array = result.data; }
if (result.kind === "response" && result.status === 207 && result.mediaType === "text/plain") { const text: string = result.data; }
if (result.kind === "response" && result.status === 208 && result.mediaType === "application/json") { const name: string = result.data.name; }
// @ts-expect-error composition sibling requiredness is preserved in the response type
const missingComposedName: Extract<readItemResult, { status: 208 }> = { kind: "response", status: 208, mediaType: "application/json", data: { flag: true } };
const validComposedBranch: Extract<readItemResult, { status: 208 }> = { kind: "response", status: 208, mediaType: "application/json", data: { flag: true, name: "ok" } };
// @ts-expect-error allOf keeps both required object properties
const missingAllOfMember: Extract<readItemResult, { status: 209 }> = { kind: "response", status: 209, mediaType: "application/json", data: { left: "ok" } };
void [accepted, missingQuery, missingHeaders, rejectedRequest, rejectedQuery, missingComposedName, validComposedBranch, missingAllOfMember];\n`);
      const check = Bun.spawnSync([...typeScriptCompiler, "--noEmit", "--strict", "--exactOptionalPropertyTypes", "--target", "ES2022", "--module", "ESNext", "--moduleResolution", "Bundler", "--lib", "ES2022,DOM", "client.ts", "consumer.ts"], { cwd: dir, stdout: "pipe", stderr: "pipe" });
      expect(check.exitCode, new TextDecoder().decode(check.stderr) + new TextDecoder().decode(check.stdout)).toBe(0);
      const changedOperation = operation({
        body: { content: { "application/json": { codec: "json", schema: { wire: { type: "object", properties: { name: { type: "number" } }, required: ["name"] } } } }, required: true, maxBytes: 1024 },
        responses: { "200": { description: "ok", content: { "application/json": { type: "object", properties: { id: { type: "number" } }, required: ["id"] } } } },
      });
      const changed = generateFetchClient(snapshot(changedOperation), generatorOptions);
      await writeFile(join(dir, "changed.ts"), changed);
      await writeFile(join(dir, "changed-consumer.ts"), `import type { readItemInput, readItemResult } from "./changed";\n// @ts-expect-error changed descriptor requires a numeric body name\nconst invalid: readItemInput = { params: { id: "x" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "n" } } };\ndeclare const changedResult: readItemResult;\n// @ts-expect-error changed response schema exposes id as number\nif (changedResult.kind === "response" && changedResult.status === 200 && changedResult.mediaType === "application/json") { const id: string = changedResult.data.id; }\nvoid invalid;\n`);
      const changedCheck = Bun.spawnSync([...typeScriptCompiler, "--noEmit", "--strict", "--target", "ES2022", "--module", "ESNext", "--moduleResolution", "Bundler", "--lib", "ES2022,DOM", "changed.ts", "changed-consumer.ts"], { cwd: dir, stdout: "pipe", stderr: "pipe" });
      expect(changedCheck.exitCode, new TextDecoder().decode(changedCheck.stderr) + new TextDecoder().decode(changedCheck.stdout)).toBe(0);
      const optionalGroups = operation({
        query: { wire: { type: "object", properties: { tag: { type: "array", items: { type: "string" } } } }, fields: { tag: "repeat" } },
        headers: { wire: { type: "object", properties: { "x-mode": { type: "string" } } }, fields: { "x-mode": { required: false } } },
      });
      await writeFile(join(dir, "optional.ts"), generateFetchClient(snapshot(optionalGroups), generatorOptions));
      await writeFile(join(dir, "optional-consumer.ts"), `import type { readItemInput } from "./optional";\nconst omittedOptionalGroups: readItemInput = { params: { id: "x" }, body: { contentType: "application/json", value: { name: "n" } } };\nvoid omittedOptionalGroups;\n`);
      const optionalCheck = Bun.spawnSync([...typeScriptCompiler, "--noEmit", "--strict", "--target", "ES2022", "--module", "ESNext", "--moduleResolution", "Bundler", "--lib", "ES2022,DOM", "optional.ts", "optional-consumer.ts"], { cwd: dir, stdout: "pipe", stderr: "pipe" });
      expect(optionalCheck.exitCode, new TextDecoder().decode(optionalCheck.stderr) + new TextDecoder().decode(optionalCheck.stdout)).toBe(0);
    } finally { await rm(dir, { recursive: true, force: true }); }
  }, 30_000);

  it("runs against a loopback server with encoded paths, prefixes, repeated query, headers, media, auth, statuses, and aborts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "rossa-client-runtime-"));
    let requests = 0;
    const port = await getFreePort();
    const server = Bun.serve({ hostname: "127.0.0.1", port, async fetch(request) {
      requests += 1; const url = new URL(request.url);
      if (url.pathname === "/api/items/a%2Fb" && url.searchParams.getAll("tag").join(",") === "red,blue" && url.searchParams.get("key") === "k" && request.headers.get("authorization") === "Bearer t" && request.headers.get("x-mode") === "safe") {
        expect(request.headers.get("content-type")).toBe("application/json");
        expect(await request.json()).toEqual({ name: "sent" });
        return Response.json({ id: "a/b" });
      }
      if (url.pathname === "/api/items/text") { expect(request.headers.get("content-type")).toBe("text/plain"); expect(await request.text()).toBe("plain"); return Response.json({ id: "text" }); }
      if (url.pathname === "/api/items/bytes") { expect(request.headers.get("content-type")).toBe("application/octet-stream"); expect([...new Uint8Array(await request.arrayBuffer())]).toEqual([1, 2, 255]); return Response.json({ id: "bytes" }); }
      if (url.pathname === "/api/items/invalid-json") return Response.json({ id: 42 });
      if (url.pathname === "/api/items/conflict") return new Response("conflict", { status: 409 });
      if (url.pathname === "/api/items/unexpected") return new Response("nope", { status: 418, headers: { "content-type": "text/plain" } });
      if (url.pathname === "/api/items/fail") return new Response("failed", { status: 500 });
      if (url.pathname === "/api/items/slow") return await new Promise<Response>((resolve) => setTimeout(() => resolve(Response.json({ id: "slow" })), 100));
      return new Response("bad request", { status: 400 });
    } });
    try {
      const modulePath = join(dir, "client.ts");
      await writeFile(modulePath, generateFetchClient(snapshot(), generatorOptions));
      const { createClient, readItem } = await import(`${modulePath}?v=${Date.now()}`) as any;
      const client = createClient({ baseUrl: `http://127.0.0.1:${server.port}/api/`, auth: { apiKey: "k", bearer: "t" } });
      const input = { params: { id: "a/b" }, query: { tag: ["red", "blue"], page: "1" }, headers: { "x-mode": "safe" }, body: { contentType: "application/json", value: { name: "sent" } } };
      expect(await readItem(client, input)).toMatchObject({ kind: "response", status: 200, mediaType: "application/json", data: { id: "a/b" } });
      expect(await readItem(client, { ...input, params: { id: "text" }, body: { contentType: "text/plain", value: "plain" } })).toMatchObject({ kind: "response", status: 200 });
      expect(await readItem(client, { ...input, params: { id: "bytes" }, body: { contentType: "application/octet-stream", value: new Uint8Array([1, 2, 255]) } })).toMatchObject({ kind: "response", status: 200 });
      expect(await readItem(client, { ...input, params: { id: "invalid-json" } })).toMatchObject({ kind: "decode-error", status: 200 });
      const beforeAuthCollision = requests;
      expect(await readItem(client, { ...input, query: { tag: ["red", "blue"], page: "1", key: "declared" } })).toMatchObject({ kind: "auth-error", message: expect.stringContaining("query parameter key") });
      expect(requests).toBe(beforeAuthCollision);
      expect(await readItem(client, { ...input, params: { id: "conflict" } })).toMatchObject({ kind: "response", status: 409 });
      expect(await readItem(client, { ...input, params: { id: "unexpected" } })).toMatchObject({ kind: "unexpected-status", status: 418 });
      const beforeFailedMutation = requests;
      expect(await readItem(client, { ...input, params: { id: "fail" } })).toMatchObject({ kind: "unexpected-status", status: 500 });
      expect(requests - beforeFailedMutation).toBe(1);
      let injectedCalls = 0;
      const injected = createClient({ baseUrl: `http://127.0.0.1:${server.port}/api/`, fetch: async (request: RequestInfo | URL, init?: RequestInit) => { injectedCalls++; return fetch(request, init); }, auth: { apiKey: "k", bearer: "t" } });
      await readItem(injected, input); expect(injectedCalls).toBe(1);
      const controller = new AbortController(); controller.abort();
      const aborted = await readItem(client, { ...input, params: { id: "slow" } }, { signal: controller.signal });
      expect(aborted).toMatchObject({ kind: "fetch-error", aborted: true });
      const unauthenticated = createClient({ baseUrl: `http://127.0.0.1:${server.port}/api/` });
      expect(await readItem(unauthenticated, input)).toMatchObject({ kind: "auth-error" });
    } finally { server.stop(true); await rm(dir, { recursive: true, force: true }); }
  });
});
