# Response validation

`responseSchema` is an opt-in guard for checking selected handler responses
against schemas. Register it with the existing `@use` decorator on a class or
method:

```ts
import { responseSchema, use, z } from "rossa";

const output = z.object({ id: z.number(), name: z.string() });

@use(responseSchema({ 200: output, 201: output }))
class UsersController {
  // Return the response through Rossa's normal response helpers.
}
```

The map keys are integer HTTP statuses from 100 through 599. Responses with
statuses absent from the map pass through without inspection. For a matching
status, the guard requires a Rossa-buffered response with a JSON media type
(`application/json` or an `application/*+json` type), parses its body, and
checks the parsed value. Validation is an assertion: a valid response is
returned as the exact original `Response`, preserving its bytes, status,
headers, cookies, and content encoding.

Validation is limited to framework-buffered responses created by Rossa's
response helpers. A custom `new Response(...)` body is not marked buffered and
cannot be validated by this guard. Matching streamed responses, non-JSON
responses, malformed JSON, schema failures, read failures, and oversized
bodies produce a generic 500 response. The failure body does not include the
response payload or schema details. Encoded response bodies other than
`identity` are also rejected because their bytes are not directly parseable as
JSON.

The maximum inspected body size defaults to **1 MiB** when this guard is
configured. Set a positive safe integer with the `maxSize` option to change it:

```ts
@use(responseSchema({ 200: output }, { maxSize: 256 * 1024 }))
class SmallResponseController {}
```

When `responseSchema` is not registered, it adds no response parsing, body
limit, or behavior change.
