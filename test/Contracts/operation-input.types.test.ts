import { expect, test } from "bun:test";
import { operationInput, z } from "../../src/index";
import type { OperationInput, OperationOutput, OperationSpec, OperationValidator } from "../../src/index";

const native = z.string();
const asyncOnly = {
  "~standard": {
    version: 1 as const,
    vendor: "fixture",
    validate: async (value: unknown) => typeof value === "string"
      ? { value: value.toUpperCase() }
      : { issues: [{ message: "invalid" }] },
  },
} satisfies OperationValidator<string>;

const nativeOutput: OperationOutput<typeof native> = "native";
const asyncOutput: OperationOutput<typeof asyncOnly> = "ASYNC";

const spec = {
  operationId: "typedInput",
  params: { schema: z.object({ id: z.string() }) },
  body: {
    required: false,
    content: {
      "application/json": { codec: "json", schema: z.object({ title: z.string() }) },
      "application/octet-stream": { codec: "bytes" },
      "application/x-stream": { codec: "stream" },
    },
  },
  responses: { "200": { description: "ok" } },
  security: [],
} as const satisfies OperationSpec;

const input: OperationInput<typeof spec> = {
  params: { id: "1" },
  body: { contentType: "application/json", value: { title: "hello" } },
};
const absentBody: OperationInput<typeof spec> = { params: { id: "2" }, body: undefined };
// @ts-expect-error a declared optional body remains a present member whose value may be undefined
const missingOptionalBodyMember: OperationInput<typeof spec> = { params: { id: "3" } };
const widenedInput: OperationInput<OperationSpec> = {};

test("operation input type fixtures preserve native, async, and media-specific outputs", () => {
  expect([nativeOutput, asyncOutput, input.body?.contentType, absentBody.body, widenedInput.params, missingOptionalBodyMember.params.id]).toEqual([
    "native", "ASYNC", "application/json", undefined, undefined, "3",
  ]);
  // The public helper's result is the inferred declaration-specific shape.
  const retrieve = operationInput<typeof spec>;
  expect(typeof retrieve).toBe("function");
});
