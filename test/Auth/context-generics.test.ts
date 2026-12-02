import { describe, expect, it } from "bun:test";
import type { ctx } from "../../src";
import { makeContext } from "../helpers";

type Params = Record<string, string> & {
  userId: string;
};

interface AccountSession {
  sessionId: string;
}

interface ParsedBody {
  enabled: boolean;
}

interface ParsedQuery {
  page: number;
}

interface ParsedForm {
  label: string;
}

interface JwtClaims {
  sub: string;
  role: "admin" | "member";
}

interface RequestData {
  tenantId: string;
}

function assertContextTypes(
  legacy: ctx<Params, AccountSession, ParsedBody, ParsedQuery, ParsedForm>,
  typed: ctx<
    Params,
    AccountSession,
    ParsedBody,
    ParsedQuery,
    ParsedForm,
    JwtClaims,
    RequestData
  >,
): void {
  // The original five generic positions remain Params, Session, Body, Query, Form.
  const legacyParam: string = legacy.params.userId;
  const legacySession: string | undefined = legacy.session?.sessionId;
  const legacyBody: boolean | undefined = legacy.body?.enabled;
  const legacyQuery: number = legacy.query.page;
  const legacyForm: string = legacy.form.label;

  // The two additive slots type JWT claims and custom request-local data.
  const jwtRole: "admin" | "member" = typed.jwtData.role;
  const requestTenant: string = typed.data.tenantId;
  const rawHeaders: Headers = typed.req.headers;
  // @ts-expect-error JWT claim types reject unrelated values.
  const invalidJwtRole: number = typed.jwtData.role;
  // @ts-expect-error custom request-local data rejects unrelated values.
  const invalidTenant: number = typed.data.tenantId;

  void [legacyParam, legacySession, legacyBody, legacyQuery, legacyForm];
  void [jwtRole, requestTenant, rawHeaders, invalidJwtRole, invalidTenant];
}

void assertContextTypes;

describe("typed request context generics", () => {
  it("keeps runtime data slots available for request-local values", () => {
    const context = makeContext(new Request("http://localhost/")) as unknown as ctx<
      Params,
      AccountSession,
      ParsedBody,
      ParsedQuery,
      ParsedForm,
      JwtClaims,
      RequestData
    >;

    context.jwtData.role = "admin";
    context.data.tenantId = "tenant-1";

    expect(context.jwtData.role).toBe("admin");
    expect(context.data.tenantId).toBe("tenant-1");
    expect(context.req.headers).toBeInstanceOf(Headers);
  });
});
