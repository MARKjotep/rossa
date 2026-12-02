import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = await mkdtemp(join(tmpdir(), "rossa-example-smoke-"));
const previousEnvironment = {
  dataDir: process.env.ROSSA_EXAMPLE_DATA_DIR,
  databaseUrl: process.env.DATABASE_URL,
  authSecret: process.env.AUTH_SECRET,
  alphaToken: process.env.MCP_TENANT_ALPHA_TOKEN,
  betaToken: process.env.MCP_TENANT_BETA_TOKEN,
};

process.env.ROSSA_EXAMPLE_DATA_DIR = dataDir;
process.env.AUTH_SECRET = "example-smoke-secret-that-is-long-enough-for-ci";
process.env.MCP_TENANT_ALPHA_TOKEN = "example-smoke-alpha";
process.env.MCP_TENANT_BETA_TOKEN = "example-smoke-beta";

const { app: guardsApp } = await import("../../examples/guards/server");
const { app: guardLayersApp } = await import("../../examples/guard-layers/server");
process.env.DATABASE_URL = `sqlite://${join(dataDir, "login-jwt.sqlite")}`;
const { app: jwtLoginApp, db: jwtDb } = await import("../../examples/login/jwt-login");
process.env.DATABASE_URL = `sqlite://${join(dataDir, "login-session.sqlite")}`;
const { app: sessionLoginApp, db: sessionDb } = await import("../../examples/login/session-login");
const { app: directMessageApp, db: directMessageDb } = await import("../../examples/ws-direct-message/server");
const { app: groupChatApp, db: groupChatDb } = await import("../../examples/ws-group-chat/server");
const { app: mcpApp, db: mcpDb } = await import("../../examples/mcp/server");
if (previousEnvironment.databaseUrl === undefined) delete process.env.DATABASE_URL;
else process.env.DATABASE_URL = previousEnvironment.databaseUrl;

async function expectPage(app: { test: (request: Request) => Promise<Response> }, marker: string) {
  const response = await app.test(new Request("http://localhost/"));
  expect(response.status).toBe(200);
  expect(await response.text()).toContain(marker);
}

afterAll(async () => {
  await Promise.all([
    jwtDb.close(),
    sessionDb.close(),
    directMessageDb.close(),
    groupChatDb.close(),
    mcpDb.close(),
  ]);
  await rm(dataDir, { recursive: true, force: true });
  for (const [key, value] of Object.entries({
    RossaExampleDataDir: ["ROSSA_EXAMPLE_DATA_DIR", previousEnvironment.dataDir],
    AuthSecret: ["AUTH_SECRET", previousEnvironment.authSecret],
    McpTenantAlphaToken: ["MCP_TENANT_ALPHA_TOKEN", previousEnvironment.alphaToken],
    McpTenantBetaToken: ["MCP_TENANT_BETA_TOKEN", previousEnvironment.betaToken],
  })) {
    const [envName, originalValue] = value as [string, string | undefined];
    if (originalValue === undefined) delete process.env[envName];
    else process.env[envName] = originalValue;
  }
});

describe("runnable example app entrypoints", () => {
  test("serves the guards and layered-guards playground pages", async () => {
    await expectPage(guardsApp, "guards playground");
    await expectPage(guardLayersApp, "guard layers playground");
  });

  test("serves both login entrypoints and preserves unauthenticated route behavior", async () => {
    expect((await jwtLoginApp.test(new Request("http://localhost/auth/me"))).status).toBe(401);
    expect((await sessionLoginApp.test(new Request("http://localhost/auth/me"))).status).toBe(401);
  });

  test("serves the WebSocket app pages and MCP health route", async () => {
    await expectPage(directMessageApp, "Rossa direct messages");
    await expectPage(groupChatApp, "Rossa group chat");
    const response = await mcpApp.test(new Request("http://localhost/health"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
