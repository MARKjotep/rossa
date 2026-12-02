import type { OpenAPIRouterSnapshot } from "../../src/contracts/openapi";

export const snapshot: OpenAPIRouterSnapshot = {
  operations: [
    {
      operationId: "createItem",
      method: "POST",
      path: "/items",
      body: {
        required: true,
        maxBytes: 1024,
        content: {
          "application/json": {
            codec: "json",
            schema: {
              wire: {
                type: "object",
                properties: {
                  name: { type: "string", minLength: 1 },
                  labels: { type: "array", items: { type: "string" } },
                },
                required: ["name"],
                additionalProperties: false,
              },
            },
          },
        },
      },
      responses: {
        "201": {
          description: "The item was created.",
          content: { "application/json": { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
        },
        "409": { description: "An item with this name already exists." },
      },
      security: [{ bearerAuth: [] }],
      tags: ["items"],
      summary: "Create an item",
      description: "Creates an item from its JSON representation.",
    },
    {
      operationId: "readItem",
      method: "GET",
      path: "/items/:itemId",
      params: {
        wire: { type: "object", properties: { itemId: { type: "string" } }, required: ["itemId"] },
        fields: { itemId: { required: true } },
      },
      query: {
        wire: { type: "object", properties: { include: { type: "array", items: { type: "string" } } } },
        fields: { include: "repeat" },
      },
      responses: {
        "200": {
          description: "The item.",
          content: { "application/json": { $ref: "#/components/schemas/Item" } },
        },
        "404": { description: "Item was not found." },
      },
      security: [{}],
      tags: ["items"],
      summary: "Read an item",
      components: {
        Item: {
          type: "object",
          properties: { id: { type: "string" }, name: { type: "string" } },
          required: ["id", "name"],
          additionalProperties: false,
        },
      },
    },
  ],
  routes: [
    { path: "/items", methods: ["POST"] },
    { path: "/items/:itemId", methods: ["GET"] },
  ],
} as const satisfies OpenAPIRouterSnapshot;

export const documentOptions = {
  title: "Rossa contract sample",
  version: "1.0.0",
  description: "Representative generated HTTP contract output.",
  servers: [{ url: "https://api.example.test/v1" }],
  securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
} as const;

export const clientOptions = { securitySchemes: documentOptions.securitySchemes } as const;
