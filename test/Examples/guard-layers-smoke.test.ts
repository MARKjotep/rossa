import { describe, expect, it } from "bun:test";
import { app } from "../../examples/guard-layers/server";

async function login(email: string, password: string) {
  return await app.test(
    new Request("http://localhost/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
  );
}

describe("guard layers runnable example", () => {
  it("rejects anonymous and non-admin panel requests, then accepts admin login", async () => {
    const anonymous = await app.test(
      new Request("http://localhost/admin/panel"),
    );
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toEqual({
      success: false,
      error: "Unauthorized Access",
    });

    const memberLogin = await login("member@example.com", "member-demo");
    expect(memberLogin.status).toBe(200);
    const member = await memberLogin.json();
    expect(member).toMatchObject({
      ok: true,
      role: "member",
      claims: { userId: 2, email: "member@example.com", role: "member" },
    });
    expect(typeof member.accessToken).toBe("string");

    const forbidden = await app.test(
      new Request("http://localhost/admin/panel", {
        headers: { authorization: `Bearer ${member.accessToken}` },
      }),
    );
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({
      success: false,
      error: "Forbidden: insufficient role",
    });

    const adminLogin = await login("admin@example.com", "admin-demo");
    expect(adminLogin.status).toBe(200);
    const admin = await adminLogin.json();
    expect(admin).toMatchObject({
      ok: true,
      role: "admin",
      claims: { userId: 1, email: "admin@example.com", role: "admin" },
    });

    const authorized = await app.test(
      new Request("http://localhost/admin/panel", {
        headers: { authorization: `Bearer ${admin.accessToken}` },
      }),
      undefined,
      { peerIP: { address: "127.0.0.1", port: 1234, family: "IPv4" } },
    );
    expect(authorized.status).toBe(200);
    expect(await authorized.json()).toMatchObject({
      ok: true,
      panel: "admin",
      actor: { userId: 1, email: "admin@example.com", role: "admin" },
      ip: "127.0.0.1",
      layers: ["jwtAuth", "requireRole(admin)", "ipFilter", "auditLog"],
    });
  });
});
