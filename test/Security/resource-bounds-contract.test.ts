import { describe, expect, it } from "bun:test";
import { DEFAULT_MAX_SIZE } from "../../src/guard/shared/body-cap.util";
import { json } from "../../src/guard/json.guard";
import { makeContext, runGuard } from "../helpers";

const MIB = 1024 * 1024;

describe("request and connection resource bounds", () => {
  it("keeps the body parser default at 1 MiB and rejects the next byte", async () => {
    expect(DEFAULT_MAX_SIZE).toBe(MIB);

    const schema = {
      safeParse: (data: unknown) => ({ success: true as const, data }),
    };
    const request = (body: string) =>
      new Request("http://localhost/body", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });

    const within = await runGuard(
      json(schema as any),
      request(`{"value":"${"a".repeat(MIB - 12)}"}`),
    );
    expect(within.response.status).toBe(200);
    expect(within.nextCalls).toBe(1);

    const over = await runGuard(
      json(schema as any),
      request(`{"value":"${"a".repeat(MIB - 11)}"}`),
    );
    expect(over.response.status).toBe(413);
    expect(over.nextCalls).toBe(0);
  });

  it("shows raw request text helpers do not inherit guard body caps", async () => {
    const raw = "x".repeat(128);
    const context = makeContext(
      new Request("http://localhost/body", { method: "POST", body: raw }),
    );

    expect(await context.req.text()).toBe(raw);
    await expect(context.req.autoBody({ maxSize: 32 })).rejects.toThrow(
      /maximum allowed size/,
    );
  });

});
