import { SQL } from "bun";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  DbRepository,
  DbSchema,
  Methods,
  McpController,
  McpServer,
  Rossa,
  authBearer,
  mcp,
  observeMcpTool,
  route,
  sqliteDialect,
  t,
  use,
  z,
} from "../../src/index";
import type { ctx as RossaContext } from "../../src/index";

interface NoteRow {
  id: number;
  tenantId: string;
  text: string;
  createdAt: string;
}

interface TenantPrincipal {
  id: string;
  permissions: readonly ("add-note" | "list-notes" | "search-notes")[];
}

const dataDir = process.env.ROSSA_EXAMPLE_DATA_DIR ?? join(import.meta.dir, "data");
mkdirSync(dataDir, { recursive: true });

export const db = new SQL(
  process.env.ROSSA_EXAMPLE_DATABASE_URL ?? `sqlite://${join(dataDir, "notes.sqlite")}`,
  { max: 1 },
);
export const notes = new DbRepository(
  db,
  new DbSchema<NoteRow>(
    "notes",
    {
      id: t.serial().primary,
      tenantId: t.text().notNull,
      text: t.text().notNull,
      createdAt: t.text().notNull,
    },
    sqliteDialect,
  ),
);
await notes.create();

const addInput = z.object({ text: z.string().trim().min(1).max(10_000) });
const searchInput = z.object({ query: z.string().trim().min(1).max(200) });
const textResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
});
const preview = (text: string) =>
  text.length > 120 ? `${text.slice(0, 117)}...` : text;
const recent = (rows: NoteRow[]) =>
  rows
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
    .slice(0, 20);
const render = (rows: NoteRow[], empty: string) =>
  rows.length
    ? rows.map((note) => `#${note.id}: ${preview(note.text)}`).join("\n")
    : empty;

// Configure deployment credentials outside the source tree. Missing values
// grant no access; this example deliberately has no development default token.
const tenantByToken: Record<string, TenantPrincipal> = {};
if (process.env.MCP_TENANT_ALPHA_TOKEN) {
  tenantByToken[process.env.MCP_TENANT_ALPHA_TOKEN] = {
    id: "tenant-alpha",
    permissions: ["add-note", "list-notes", "search-notes"],
  };
}
if (process.env.MCP_TENANT_BETA_TOKEN) {
  tenantByToken[process.env.MCP_TENANT_BETA_TOKEN] = {
    id: "tenant-beta",
    permissions: ["list-notes", "search-notes"],
  };
}

const tenantAuth = authBearer((context, token) => {
  const principal =
    typeof token === "string" && Object.hasOwn(tenantByToken, token)
      ? tenantByToken[token]
      : undefined;
  if (!principal) return false;
  context.data.mcpPrincipal = principal;
  return true;
});

const hasPermission = (principal: TenantPrincipal, tool: TenantPrincipal["permissions"][number]) =>
  principal.permissions.includes(tool);

@mcp("/mcp")
@use(tenantAuth)
export class NotesMcpController extends McpController {
  build(server: McpServer, context: RossaContext) {
    const principal = context.data.mcpPrincipal as TenantPrincipal;

    if (hasPermission(principal, "add-note")) {
      server.registerTool(
        "add-note",
        {
          description: "Persist a note in the authenticated tenant and return its id.",
          inputSchema: addInput,
        },
        async ({ text }, mcpReq) => observeMcpTool(context, "add-note", async () => {
          const row = await notes.insert({
            tenantId: principal.id,
            text,
            createdAt: new Date().toISOString(),
          } as NoteRow);
          return textResult(
            row ? `Added note #${row.id}.` : "Could not save the note.",
          );
        }, (mcpReq as typeof mcpReq & { signal?: AbortSignal }).signal),
      );
    }

    if (hasPermission(principal, "list-notes")) {
      server.registerTool(
        "list-notes",
        {
          description: "Return up to 20 recent notes for the authenticated tenant.",
          inputSchema: z.object({}),
        },
        async (_args, mcpReq) => observeMcpTool(context, "list-notes", async () => {
          const rows = await notes.findAll({ tenantId: principal.id });
          return textResult(render(recent(rows), "No notes yet."));
        }, (mcpReq as typeof mcpReq & { signal?: AbortSignal }).signal),
      );
    }

    if (hasPermission(principal, "search-notes")) {
      server.registerTool(
        "search-notes",
        {
          description: "Find this tenant's notes whose text contains the query.",
          inputSchema: searchInput,
        },
        async ({ query }, mcpReq) => observeMcpTool(context, "search-notes", async () => {
          const rows = await notes.findAll({
            tenantId: principal.id,
            text: { operator: "LIKE", value: `%${query}%` },
          });
          return textResult(render(recent(rows), "No matching notes."));
        }, (mcpReq as typeof mcpReq & { signal?: AbortSignal }).signal),
      );
    }
  }
}

@route("/health")
class HealthRoute extends Methods {
  get({ res }: RossaContext) {
    return res.json({ status: "ok" });
  }
}

export const app = new Rossa({
  Encoding: "none",
  observability: {
    sink: (event) => console.log(`MCP_TOOL_OUTCOME ${JSON.stringify(event)}`),
  },
});
app.register(HealthRoute);
app.registerMCP(NotesMcpController);

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3000);
  app.serve({ port });
  console.log(`MCP endpoint: http://localhost:${port}/mcp`);
}
