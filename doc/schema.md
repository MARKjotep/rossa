# Schema validation

Rossa includes a small, synchronous validation library with a Zod-inspired
`z` namespace. Import it from the package entry point:

```ts
import { z } from "rossa";

const userSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().email(),
  age: z.coerce.number().int().min(0).optional(),
  role: z.string().default("member"),
  address: z.object({ city: z.string() }).nullable(),
});

type User = z.infer<typeof userSchema>;

const user = userSchema.parse({
  name: " Ada ",
  email: "ada@example.com",
  address: { city: "Paris" },
  age: "36",
});
// user.name is "Ada"; user.age is 36; user.role is "member".
```

`z.infer<typeof userSchema>` is the parsed output type. Optional properties are
optional in that type; fields with defaults are present in the output type.
Rossa's API is Zod-like, but it is not a full Zod implementation. Use the
factories and methods listed below.

This `z` namespace validates application data; it does not create SQL tables.
For database columns and automatic table creation with SQLite WAL, use
[`DbSchema` and `DbRepository`](db.md).

## `z` namespace

| Factory | Available rules |
| --- | --- |
| `z.string()` | `.min(length)`, `.max(length)`, `.email()`, `.trim()` |
| `z.number()` | `.min(value)`, `.max(value)`, `.int()` |
| `z.boolean()` | No type-specific rules |
| `z.array(itemSchema)` | `.min(length)`, `.max(length)` |
| `z.object(shape)` | A fixed set of named fields; unknown keys are stripped from parsed output |
| `z.union([schema, ...])` | A non-empty list of schemas; branches are tried in order |

Union parsing returns the transformed output from the first branch that
succeeds. If every branch fails, issues are listed in branch order and each
message identifies its zero-based branch index; issue paths still point to the
failing input field or array item. `z.infer` for a union is the union of its
branch output types.

All schema types support these modifiers:

| Modifier | Behavior |
| --- | --- |
| `.optional()` | Accepts `undefined`; an object field using it is not required. |
| `.nullable()` | Accepts `null`; it does not make an object field optional. |
| `.default(value)` | Uses `value` when input is `undefined`, including when an object field is missing. |

Modifiers and validation rules return new schema instances, so you can reuse a
base schema in separate chains without changing it:

```ts
const baseName = z.string().trim();
const requiredName = baseName.min(1);
const optionalName = baseName.max(40).optional();
```

Object schemas parse only fields declared in their shape. Unknown input keys
are stripped, including in nested objects; there is no strict or passthrough
mode.

## Parse and handle issues

Use `.parse(value)` when invalid input should throw. It returns the parsed value
or throws `SchemaError`. Use `.safeParse(value)` when you want to branch on the
result instead:

```ts
const result = userSchema.safeParse(input);

if (result.success) {
  return result.data;
}

for (const issue of result.error.issues) {
  console.error(issue.path, issue.message);
}
```

Each built-in issue has a stable `code`, a `path` array, and a readable
`message`. Paths identify nested fields and array indices, for example
`["address", "city"]` or `["items", 2, "name"]`. Built-in codes are:

| Code | Meaning |
| --- | --- |
| `required` | A required value is missing. |
| `invalid_type` | A value has the wrong type, or is `null` where null is not allowed. |
| `too_small` | A string, number, or array is below its minimum. |
| `too_big` | A string, number, or array exceeds its maximum. |
| `invalid_string` | A string does not satisfy the email rule. |
| `invalid_number` | A number does not satisfy the integer rule. |
| `invalid_union` | Every union branch failed. |

`SchemaError` exposes these issues and a joined message. For source
compatibility, callers may still construct an `Issue` without `code`; a
`SchemaError` normalizes such legacy issues to code `custom`. Standard Schema
validation keeps its standard `{ message, path }` issue shape and omits Rossa
codes. Issues contain no rejected input values.

## Coercion for query and form values

Raw request readers and validated context fields have different contracts.
`req.text()` returns the original decoded text, and `req.json()` parses JSON
without validating its shape; its default TypeScript result is `unknown`.
`req.autoBody()` also leaves JSON values unknown by default. Passing a type
argument such as `req.json<MyShape>()` or `req.autoBody<MyShape>()` is only a
caller assertion and does not validate the request. Use `json(schema)`,
`validateQuery(schema)`, or `validateForm(schema)` to validate data before
reading parsed output from `ctx.body`, `ctx.query`, or `ctx.form`.

Query parameters and form fields arrive as strings. Use `z.coerce` to convert
the supported primitive values before applying the rest of the schema rules:

| Coercer | Accepted conversion |
| --- | --- |
| `z.coerce.string()` | Converts numbers, booleans, and bigints to strings. |
| `z.coerce.number()` | Converts a non-empty numeric string with `Number()`; rejects non-finite results. |
| `z.coerce.boolean()` | Converts `"true"`/`"1"` to `true` and `"false"`/`"0"` to `false`, case-insensitively. |

Non-string inputs still have to match the underlying type, except that the
string coercer also converts numbers, booleans, and bigints. For example:

```ts
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  archived: z.coerce.boolean().default(false),
});
```

Pass schemas to [`validateQuery()`](guards.md#request-data-and-validation) or
`validateForm()` to validate and coerce request values into `ctx.query` or
`ctx.form`. Pass a schema to `json()` to validate a JSON request body into
`ctx.body`:

```ts
import { json, use, z } from "rossa";

const createUserSchema = z.object({
  name: z.string().trim().min(1),
});

@use(json(createUserSchema))
class CreateUserController {}
```

See [request data and validation](guards.md#request-data-and-validation) for
request handling and error responses.

## JSON Schema and MCP

Every schema has `.toJSONSchema()` for generating the supported JSON Schema
shape. The current output covers primitive types, constraints, object fields,
defaults, nullability, and stripped unknown keys. The accepted `target` option
does not currently change the emitted subset. Coercing schemas advertise their
underlying output type; for example, `z.coerce.number()` emits a number schema
even though its parser also accepts numeric strings.

Rossa schemas also implement the
[Standard Schema](https://standardschema.dev/) and Standard JSON Schema
interfaces. The MCP SDK can consume them directly as tool input schemas; see
the [MCP schema example](features.md#mcp-model-context-protocol).

This is a small schema subset, not a full Zod implementation. Tuple schemas,
record schemas, and custom refinements are not available. JSON Schema
conversion emits the same supported subset for input and output: it describes
union branches with `anyOf`, but cannot express parsing transforms such as
coercion or trimming. The accepted target option does not change the emitted
subset, and conversion does not add tuple, record, or refinement support.
