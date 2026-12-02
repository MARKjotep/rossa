# OpenAPI documents

Rossa can build an OpenAPI 3.1 document from the immutable HTTP operation descriptors and the router's ordered path/method facts. Only declared operations become OpenAPI paths. Undocumented and programmatic HTTP routes stay in the snapshot so the generator can catch path conflicts; the snapshot contains no handlers, guards, validators, or request values.

```ts
import { generateOpenAPIDocument, Rossa } from "rossa";

const app = new Rossa();
// Register controllers and programmatic handlers before taking the snapshot.
const document = generateOpenAPIDocument(app.getOpenAPISnapshot(), {
  title: "Example API",
  version: "1.0.0",
  servers: [{ url: "https://api.example.test" }],
  securitySchemes: {
    bearerAuth: { type: "http", scheme: "bearer" },
  },
});
```

Descriptors supply request and response media schemas, concrete response status codes, tags, summaries, descriptions, deprecation, examples, components, and security requirements. Declare each security scheme in `securitySchemes`; an unknown scheme or unresolved/external schema reference throws an error with the operation and field location. JSON Schema projections are emitted as declared. Byte and stream bodies use the OpenAPI binary string format. Query fields declared as repeated use `style: form` and `explode: true`.

Generation rejects unsupported media and projections, template-equivalent routes with different parameter names, and documented path selections that disagree with router dispatch order. Literal/template overlaps are checked against the registered order and OpenAPI's concrete-path precedence. The generated object is deterministic for a given snapshot and options.

The optional UI helper returns an HTML response only; it never registers a route. Supply the OpenAPI document URL and the URL for the UI's JavaScript asset. Mount the returned response on an application-owned route and apply the guards and Content Security Policy required by that application.

```ts
import { openAPIDocsHTML } from "rossa";

const docs = openAPIDocsHTML(
  "https://api.example.test/openapi.json",
  "https://cdn.example.test/redoc.standalone.js",
);
```

Run `bun run openapi:lint` to lint the checked-in generated fixture with the pinned Redocly CLI 2.82.0. The validator is a development dependency and is not loaded by Rossa at runtime.

## Standalone Fetch clients

`generateFetchClient(snapshot, { securitySchemes })` returns deterministic TypeScript source. Write that source into your consumer package and compile it with `ES2022,DOM` (or equivalent web platform types). Generated source imports no Rossa, Bun, runtime schema package, or Yvee modules. Yvee can be used separately by the consumer to define schemas and supply their JSON Schema projections; the generated client intentionally has no Yvee dependency or runtime coupling.

The generator supports JSON Schema primitives, literal `enum` and `const`, objects with properties/required/additional properties, arrays with `items`, unions/intersections (`oneOf`, `anyOf`, `allOf`), and non-recursive local `#/components/schemas/...` references shared across the router snapshot. Conflicting component declarations fail with an operation/location diagnostic. `$ref` siblings and constraints beside composition keywords are retained. Runtime response checks use exact-one semantics for `oneOf`, structural JSON equality for object/array `enum` and `const`, and validate schema-valued `additionalProperties`, plus string length/pattern, numeric min/max, array min/max, and closed objects. Unsupported keywords/formats are checked recursively and fail generation with an operation/location diagnostic; the only accepted `format` annotation is `binary`. Text and byte response media require a string-compatible declared schema. Annotation keywords such as `description` and `default` are retained or ignored as annotations, not runtime assertions.

Each generated operation accepts declared `params`, `query`, `headers`, and a discriminated `{ contentType, value }` body. The outer query or header group is required when its descriptor has any required fields and remains optional when all fields are optional. A repeated query field must have an array wire schema and becomes an array of its item type in the generated input. Path substitutions are percent-encoded as one URI segment. Scalar query fields append once; declared repeated fields append once per value. JSON and text request bodies are encoded as such, while bytes and streams pass through as Fetch bodies. The caller's base URL path is preserved as a prefix.

Declared response status and media combinations become a discriminated `kind: "response"` result. Media type names are matched case-insensitively without parameters. JSON responses use the declared schema type and checks; `text/*` responses decode to strings and check supported string constraints by Unicode code point; other non-JSON media decode to `Uint8Array`. Media determines text/byte decoding, so `format: "binary"` does not override JSON or text media. A status without declared content carries no data. Unexpected HTTP statuses return `kind: "unexpected-status"`; a declared payload with missing/unsupported media or a value outside its declared supported schema returns `kind: "decode-error"`. Malformed local request input returns `kind: "input-error"`; authentication selection/provider problems return `kind: "auth-error"`. Transport exceptions, including aborts, return `kind: "fetch-error"` with an `aborted` flag. The client does not retry: each valid invocation makes one Fetch call.

Supply an injected Fetch implementation and/or default Fetch `credentials` when creating the client. Each call may override credentials and accept an `AbortSignal`. Security alternatives are selected by providing exactly the scheme keys for one declared requirement; multiple keys in one requirement are applied together. An empty security requirement permits anonymous access without an auth provider. Credential values come from `auth` or an `AuthProvider`. Supported schemes are API keys in headers or query parameters and HTTP bearer/basic. Credential placement is explicit, and auth refuses to overwrite an already declared header or query parameter. Browser-managed cookie authentication uses Fetch's `credentials` option. No non-empty alternative is guessed when multiple requirements are declared.

## HTTP client and protocol boundaries

The generated client covers ordinary request/response HTTP operations declared by `@operation`. Each invocation sends one Fetch request and returns a declared status/media result, an unexpected-status result, or a transport/input/auth/decode error. It does not generate WebSocket, MCP, or streaming-event clients.

`Methods.event` and `res.event` serve [Server-Sent Events](sse.md): the server streams events over an open HTTP response. The generated Fetch client currently buffers response bodies, so it is not an SSE reader and does not provide `EventSource` reconnection or event replay behavior. Use the browser's `EventSource` or a streaming Fetch reader for the application protocol.

WebSocket routes perform an HTTP upgrade and then exchange controller-defined application messages. The shared HTTP operation descriptor does not describe message frames, rooms, or reconnect rules. Use the platform [WebSocket API and the WebSocket guide](websockets.md) for those routes; define message types with the application protocol.

MCP may use Streamable HTTP, but its JSON-RPC requests, capabilities, tools, resources, sessions, and SSE responses follow MCP semantics rather than ordinary REST operation contracts. Register an MCP controller and use the official MCP SDK client; see the [MCP guide and qualified example](features.md#mcp-model-context-protocol).

The Rossa 0.2.0 target does not include generated WebSocket, MCP, or SSE clients. A protocol-specific generator can be considered when a concrete interoperable message/stream contract and its acceptance tests are defined.
