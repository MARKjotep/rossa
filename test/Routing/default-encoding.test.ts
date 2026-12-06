import { describe, expect, it } from "bun:test";
import { brotliDecompressSync } from "node:zlib";
import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";

const payload = "compressible response ".repeat(200);

@route("/default-encoding")
class EncodingRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text(payload);
  }
}

const request = (encoding: string) => new Request("http://localhost/default-encoding", {
  headers: { "accept-encoding": encoding },
});

describe("default response encoding", () => {
  it("negotiates Brotli by default", async () => {
    const app = new Rossa();
    app.register(EncodingRoute);
    const response = await app.test(request("br, gzip"));
    expect(response.headers.get("content-encoding")).toBe("br");
    expect(brotliDecompressSync(Buffer.from(await response.arrayBuffer())).toString()).toBe(payload);
  });

  it("uses identity when requested or compression is disabled", async () => {
    const defaultApp = new Rossa();
    defaultApp.register(EncodingRoute);
    const identity = await defaultApp.test(request("identity"));
    expect(identity.headers.has("content-encoding")).toBe(false);
    expect(await identity.text()).toBe(payload);

    const disabledApp = new Rossa({ Encoding: "none" });
    disabledApp.register(EncodingRoute);
    const disabled = await disabledApp.test(request("br"));
    expect(disabled.headers.has("content-encoding")).toBe(false);
    expect(await disabled.text()).toBe(payload);
  });
});
