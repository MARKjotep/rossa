# Validated operation inputs

Use `@operation(spec)` to describe the wire inputs a handler accepts. After the route's existing guards call through, Rossa decodes those inputs and validates them with Standard Schema. Read the validated values with `operationInput(context, spec)` inside that handler.

```ts
const createItem = {
  operationId: "createItem",
  params: { schema: z.object({ id: z.string() }) },
  query: {
    schema: z.object({ tag: z.array(z.string()).optional() }),
    fields: { tag: "repeat" },
  },
  body: {
    content: {
      "application/json": {
        codec: "json",
        schema: z.object({ name: z.string().default("draft") }),
        wireSchema: {
          type: "object",
          properties: { name: { type: "string" } },
        },
      },
    },
  },
  responses: { "201": { description: "Created" } },
  security: [],
} as const;

@route("/items/:id")
class Items extends Methods {
  @operation(createItem)
  post(context: ctx) {
    const input = operationInput(context, createItem);
    // input.params.id and input.body.value.name are validated outputs.
    return context.res.json(input);
  }
}
```

`params`, `query`, `headers`, and `body` are the only declared input locations. Undeclared query and header keys are ignored. Query `fields` declares whether a URL key is scalar or repeated; duplicate scalar keys fail. Header field names are lowercase. Path parameters are decoded once for operation input while legacy `context.params` keeps its raw captures.

For JSON, text, bytes, and stream request bodies, declare a canonical lowercase media key and select its codec explicitly. JSON and text entries require a validator and may provide separate `wireSchema` and `outputSchema` projections. `bytes` provides the original `Uint8Array`; `stream` transfers the request stream and leaves size enforcement to the handler. Buffered bodies default to the shared 1 MiB cap; set `maxBytes` to choose a positive safe integer limit.

When migrating an annotated handler, remove the request guards that repeat the same parameter, query, header, or body validation. Keep authorization and independent policy guards. A guard that reads a buffered body must use Rossa's exact-byte body readers so the operation and guard can share the original payload. Guards still run before operation input validation and can reject without calling through.

Input errors return a redacted `{ success: false, error }` JSON envelope with status 400, 413, or 415. Validator exceptions and unsafe stream ownership conflicts follow the framework's 500 path. `operationInput` is only valid with the exact spec object while its matching handler is running.
