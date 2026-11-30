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

Each issue has a `path` array and a readable `message`. Paths identify nested
fields and array indices, for example `["address", "city"]` or
`["items", 2, "name"]`. A `SchemaError` also exposes the issues and a joined
message.

## Coercion for query and form values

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
