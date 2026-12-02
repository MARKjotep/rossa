import { describe, expect, it } from "bun:test";
import { csrf } from "../../src/guard/csrf.guard";
import { keys } from "../../src/guard/json.guard";
import { validateForm } from "../../src/guard/queries.guard";
import { urlencoded } from "../../src/guard/urlencoded.guard";
import { z } from "../../src/schema";
import { makeContext, runGuard } from "../helpers";

const schema = z.object({ name: z.string() });

function jsonPost(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/body", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

function formPost(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/body", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      ...headers,
    },
    body,
  });
}

describe("opt-in body caps on body-consuming guards", () => {
  it("caps keys JSON reads at the exact byte boundary", async () => {
    const exactBody = '{"id":1}';
    const exact = await runGuard(
      keys(["id"], { maxSize: 8 }),
      jsonPost(exactBody),
    );
    expect(exact.response.status).toBe(200);
    expect(exact.context.body).toEqual({ id: 1 });

    const over = await runGuard(
      keys(["id"], { maxSize: 8 }),
      jsonPost('{"id":10}'),
    );
    expect(over.response.status).toBe(413);
    expect(over.nextCalls).toBe(0);

    const malformed = await runGuard(
      keys(["id"], { maxSize: 8 }),
      jsonPost("{broken"),
    );
    expect(malformed.response.status).toBe(400);
  });

  it("caps validateForm reads at the exact byte boundary", async () => {
    const exactBody = "name=Jo";
    const exact = await runGuard(
      validateForm(schema, { maxSize: exactBody.length }),
      formPost(exactBody),
    );
    expect(exact.response.status).toBe(200);
    expect(exact.context.form).toEqual({ name: "Jo" });

    const overBody = "name=Joe";
    const over = await runGuard(
      validateForm(schema, { maxSize: exactBody.length }),
      formPost(overBody),
    );
    expect(over.response.status).toBe(413);
    expect(over.nextCalls).toBe(0);

    const malformed = await runGuard(
      validateForm(schema, { maxSize: 32 }),
      new Request("http://localhost/body", {
        method: "POST",
        headers: { "content-type": "multipart/form-data" },
        body: "name=Jo",
      }),
    );
    expect(malformed.response.status).toBe(400);
  });

  it("caps CSRF JSON and cloned form reads while preserving downstream form parsing", async () => {
    const token = "csrf_token=ok";
    const exactJson = JSON.stringify({ csrf_token: "ok" });
    const jsonResult = await runGuard(
      csrf({ mode: "double-submit" }, { maxSize: new TextEncoder().encode(exactJson).byteLength }),
      jsonPost(exactJson, { cookie: "csrf_token=ok" }),
    );
    expect(jsonResult.response.status).toBe(200);

    const overJson = await runGuard(
      csrf({ mode: "double-submit" }, { maxSize: 2 }),
      jsonPost(exactJson, { cookie: "csrf_token=ok" }),
    );
    expect(overJson.response.status).toBe(413);
    expect(overJson.nextCalls).toBe(0);

    const formContext = makeContext(
      formPost(token, { cookie: "csrf_token=ok" }),
    );
    const guarded = await csrf(
      { mode: "double-submit" },
      { maxSize: token.length },
    )(formContext, () =>
      urlencoded()(formContext, async () =>
        formContext.res.json({ token: formContext.form.csrf_token }),
      ),
    );
    expect(guarded.status).toBe(200);
    expect(await guarded.json()).toEqual({ token: "ok" });

    const overForm = await runGuard(
      csrf({ mode: "double-submit" }, { maxSize: token.length - 1 }),
      formPost(token, { cookie: "csrf_token=ok" }),
    );
    expect(overForm.response.status).toBe(413);
    expect(overForm.nextCalls).toBe(0);
  });

  it("keeps omitted caps unbounded and rejects invalid configured caps", async () => {
    const body = '{"id":1}';
    const uncapped = await runGuard(keys(["id"]), jsonPost(body));
    expect(uncapped.response.status).toBe(200);

    for (const invalid of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(
        runGuard(keys(["id"], { maxSize: invalid }), jsonPost(body)),
      ).rejects.toThrow("maxSize must be a positive safe integer");
      await expect(
        runGuard(
          validateForm(schema, { maxSize: invalid }),
          formPost("name=Jo"),
        ),
      ).rejects.toThrow("maxSize must be a positive safe integer");
      await expect(
        runGuard(
          csrf({ mode: "double-submit" }, { maxSize: invalid }),
          jsonPost('{"csrf_token":"ok"}', { cookie: "csrf_token=ok" }),
        ),
      ).rejects.toThrow("maxSize must be a positive safe integer");
    }
  });
});
