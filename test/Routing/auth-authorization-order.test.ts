import { expect, test } from "bun:test";
import {
  authorize,
  createGuard,
  JWTAuthService,
  jwtAuth,
  Methods,
  Rossa,
  route,
  use,
} from "../../src/index";
import type { JwtRefreshTokenStore } from "../../src/index";

interface Claims {
  role: "admin" | "member";
}

test("JWT identity is established before authorization and the handler", async () => {
  const trace: string[] = [];
  const service = new JWTAuthService<Claims>(
    {
      save: async () => {},
      consume: async () => true,
    } satisfies JwtRefreshTokenStore,
    "synthetic-order-test-secret",
  );
  const verify = service.verify.bind(service);
  service.verify = (token) => {
    const claims = verify(token);
    trace.push(claims ? `identity:${claims.role}` : "identity:rejected");
    return claims;
  };

  const adminToken = service.sign({ role: "admin" });
  const memberToken = service.sign({ role: "member" });

  @route("/auth-order")
  @use(
    jwtAuth(service),
    authorize((ctx) => {
      const role = ctx.jwtData.role as Claims["role"];
      trace.push(`authorize:${role}`);
      return role === "admin";
    }),
  )
  class AdminRoute extends Methods {
    get() {
      trace.push("handler");
      return new Response("admin");
    }
  }

  const app = new Rossa();
  app.use(
    createGuard(async (_ctx, next) => {
      trace.push("global:enter");
      const response = await next();
      trace.push("global:exit");
      return response;
    })(),
  );
  app.register(AdminRoute);

  const request = (token?: string) =>
    app.test(
      new Request("http://localhost/auth-order", {
        ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}),
      }),
    );

  const missing = await request();
  expect(missing.status).toBe(401);
  expect(trace).toEqual(["global:enter", "global:exit"]);

  trace.length = 0;
  const invalid = await request("not-a-valid-jwt");
  expect(invalid.status).toBe(401);
  expect(trace).toEqual([
    "global:enter",
    "identity:rejected",
    "global:exit",
  ]);

  trace.length = 0;
  const authenticatedMember = await request(memberToken);
  expect(authenticatedMember.status).toBe(403);
  expect(trace).toEqual([
    "global:enter",
    "identity:member",
    "authorize:member",
    "global:exit",
  ]);

  trace.length = 0;
  const authorizedAdmin = await request(adminToken);
  expect(authorizedAdmin.status).toBe(200);
  expect(await authorizedAdmin.text()).toBe("admin");
  expect(trace).toEqual([
    "global:enter",
    "identity:admin",
    "authorize:admin",
    "handler",
    "global:exit",
  ]);
});
