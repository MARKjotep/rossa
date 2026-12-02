import { describe, expect, it } from "bun:test";
import { McpController, McpServer, Rossa, mcp, z } from "../../src/index";
import { json } from "../../src/guard/json.guard";
import { urlencoded } from "../../src/guard/urlencoded.guard";
import { runGuard } from "../helpers";

// Fixed corpus seed and indexed cases make every failure directly replayable.
const CORPUS_SEED = 0x233_07;
const caseLabel = (surface: string, index: number, input: unknown) =>
  `seed=${CORPUS_SEED} ${surface} case=${index} input=${JSON.stringify(input)}`;

const FORM_CASES = [
  { body: "name=Ada&tag=one&tag=two", expected: { status: 200, value: { name: "Ada", tag: ["one", "two"] } } },
  { body: "bad=%ZZ", expected: { status: 400 } },
  { body: "bare=%", expected: { status: 400 } },
  { body: "nul=%00x", expected: { status: 400 } },
] as const;

const JSON_CASES = [
  { body: '{"name":"Ada"}', expected: 200 },
  { body: "", expected: 400 },
  { body: "{\"name\":", expected: 400 },
  { body: "42", expected: 400 },
  { body: "null", expected: 400 },
] as const;

const MCP_HEADERS = {
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
  "mcp-protocol-version": "2025-06-18",
};

@mcp("/mcp-malformed-corpus")
class MalformedCorpusController extends McpController {
  build(_server: McpServer) {}
}

describe("deterministic malformed input corpus", () => {
  it("keeps strict form parsing outcomes stable across malformed and boundary cases", async () => {
    for (const [index, testCase] of FORM_CASES.entries()) {
      const request = new Request("http://localhost/form", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: testCase.body,
      });
      const result = await runGuard(urlencoded({ strict: true }), request);
      const label = caseLabel("urlencoded", index, testCase.body);
      expect(result.response.status, label).toBe(testCase.expected.status);
      if ("value" in testCase.expected) {
        expect(result.context.form, label).toEqual(testCase.expected.value);
        expect(result.nextCalls, label).toBe(1);
      } else {
        expect(result.nextCalls, label).toBe(0);
        expect(await result.response.json(), label).toEqual({
          success: false,
          error: "Invalid URL-encoded form data",
        });
      }
    }
  });

  it("returns bounded response outcomes for malformed JSON parser inputs", async () => {
    const schema = z.object({ name: z.string() });
    for (const [index, testCase] of JSON_CASES.entries()) {
      const request = new Request("http://localhost/json", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: testCase.body,
      });
      const result = await runGuard(json(schema), request);
      const label = caseLabel("json", index, testCase.body);
      expect(result.response.status, label).toBe(testCase.expected);
      expect(result.nextCalls, label).toBe(testCase.expected === 200 ? 1 : 0);
      if (testCase.expected === 200) {
        expect(await result.response.text(), label).toBe("next");
        expect(result.context.body, label).toEqual({ name: "Ada" });
      } else {
        expect(await result.response.json(), label).toHaveProperty("success", false);
      }
    }
  });

  it("keeps schema boundary failures deterministic and reports stable issue codes", () => {
    const schema = z.object({
      name: z.string().min(1).max(4),
      count: z.number().int().min(0).max(2),
    });
    const cases = [
      { input: { name: "A", count: 0 }, success: true },
      { input: { name: "Four", count: 2 }, success: true },
      { input: { name: "", count: 0 }, success: false, code: "too_small" },
      { input: { name: "Five!", count: 0 }, success: false, code: "too_big" },
      { input: { name: "A", count: 1.5 }, success: false, code: "invalid_number" },
      { input: { name: "A", count: -1 }, success: false, code: "too_small" },
    ] as const;

    for (const [index, testCase] of cases.entries()) {
      const result = schema.safeParse(testCase.input);
      const label = caseLabel("schema", index, testCase.input);
      expect(result.success, label).toBe(testCase.success);
      if (!testCase.success && !result.success) {
        expect(result.error.issues[0]?.code, label).toBe(testCase.code);
      }
    }
  });

  it("contains malformed MCP JSON-RPC envelopes as HTTP outcomes", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.registerMCP(MalformedCorpusController);
    const rawCases = ["{", "null", "[]", JSON.stringify({ jsonrpc: "1.0", id: 1, method: "tools/list" }), JSON.stringify({ jsonrpc: "2.0", id: 2 })];

    for (const [index, body] of rawCases.entries()) {
      const response = await app.test(new Request("http://localhost/mcp-malformed-corpus", {
        method: "POST",
        headers: MCP_HEADERS,
        body,
      }));
      const label = caseLabel("mcp", index, body);
      // Malformed JSON-RPC requests return the SDK's HTTP 400 protocol-error
      // response; assert its envelope without pinning version-specific wording.
      expect(response.status, label).toBeGreaterThanOrEqual(200);
      expect(response.status, label).toBeLessThan(600);
      const text = await response.text();
      expect(response.status, label).toBe(400);
      expect(text.length, label).toBeGreaterThan(0);
      const parse = () => JSON.parse(text) as Record<string, any>;
      expect(parse, label).not.toThrow();
      const parsed = parse();
      expect(parsed, label).toMatchObject({ jsonrpc: "2.0" });
      expect(parsed.error, label).toBeDefined();
      expect(typeof parsed.error.code, label).toBe("number");
      expect(typeof parsed.error.message, label).toBe("string");
      expect(parsed.error.message.length, label).toBeGreaterThan(0);
      expect(parsed.id, label).toBe(index === 3 ? 1 : null);
    }
  });
});
