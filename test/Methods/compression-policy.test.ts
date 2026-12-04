import { describe, expect, it } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { Methods, responseSchema, Rossa, route, use, z } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { Req } from "../../src/http/req";
import { Res } from "../../src/http/res";
import {
  Compressor,
  type ContentEncodingType,
} from "../../src/http/res/res.compressor";
import { StaticFileServer } from "../../src/core/static-server";

const staticServer = new StaticFileServer(process.cwd());

function makeRes(
  encoding: ContentEncodingType | undefined,
  acceptEncoding?: string | null,
): Res {
  const init: RequestInit = {};
  if (acceptEncoding !== undefined && acceptEncoding !== null) {
    init.headers = { "accept-encoding": acceptEncoding };
  }
  const request = new Request("http://localhost/compression", init);
  const req = new Req(
    request,
    undefined,
    staticServer.isFile.bind(staticServer),
  );
  return new Res(encoding === undefined ? {} : { encoding }, req, staticServer);
}

const bytesOf = async (response: Response): Promise<Uint8Array> =>
  new Uint8Array(await response.arrayBuffer());

const decoded = async (response: Response): Promise<string> => {
  const content = await bytesOf(response);
  const encoding = response.headers.get("content-encoding");
  if (encoding === "br") return brotliDecompressSync(content).toString("utf8");
  if (encoding === "gzip") return gunzipSync(content).toString("utf8");
  return new TextDecoder().decode(content);
};

const varyMembers = (response: Response): string[] =>
  (response.headers.get("vary") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

describe("compression size threshold", () => {
  it("stays identity below 2048 bytes and compresses from the boundary", async () => {
    const cases: Array<[number, string | null]> = [
      [2047, null],
      [2048, "br"],
      [2049, "br"],
    ];

    for (const [size, coding] of cases) {
      const payload = "a".repeat(size);
      const response = makeRes("br", "br").text(payload);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-encoding")).toBe(coding);
      if (coding === null) {
        expect(response.headers.get("content-length")).toBe(String(size));
      } else {
        expect(Number(response.headers.get("content-length"))).toBeGreaterThan(0);
      }
      expect(varyMembers(response)).toEqual(["Accept-Encoding"]);
      expect(await decoded(response)).toBe(payload);
    }
  });

  it("does not emit an automatic Content-Encoding after a threshold skip", () => {
    const response = makeRes("br", "br").text("small");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBe("5");
  });
});

describe("compressible type filter", () => {
  it("keeps a small binary representation identity under auto-negotiation", async () => {
    const payload = "b".repeat(4096);
    const response = makeRes("br", "br")
      .header({ "Content-Type": "application/octet-stream" })
      .text(payload);

    expect(response.headers.get("content-type")).toBe("application/octet-stream");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBe(String(payload.length));
    expect(await decoded(response)).toBe(payload);
    expect(varyMembers(response)).toEqual(["Accept-Encoding"]);
  });

  it("compresses textual representations such as SVG", async () => {
    const payload = "<svg>" + "a".repeat(2048) + "</svg>";
    const response = makeRes("br", "br")
      .header({ "Content-Type": "image/svg+xml" })
      .text(payload);

    expect(response.headers.get("content-encoding")).toBe("br");
    expect(await decoded(response)).toBe(payload);
  });

  it("bypasses threshold and type filter for explicit res.encode()", async () => {
    const response = makeRes(undefined, "br")
      .header({ "Content-Type": "application/octet-stream" })
      .encode("br")
      .text("hi");

    expect(response.headers.get("content-encoding")).toBe("br");
    expect(await decoded(response)).toBe("hi");
  });
});

describe("payload-derived Content-Encoding", () => {
  it("preserves a caller-supplied Content-Encoding on identity fallback", async () => {
    const response = makeRes("br", "br")
      .header({ "Content-Encoding": "identity" })
      .text("tiny");

    expect(response.headers.get("content-encoding")).toBe("identity");
    expect(await decoded(response)).toBe("tiny");
  });

  it("removes only the builder's automatic Content-Encoding on a type skip", async () => {
    const response = makeRes("br", "br")
      .header({ "Content-Type": "application/zip" })
      .text("z".repeat(2048));

    expect(response.headers.get("content-encoding")).toBeNull();
    expect(await decoded(response)).toBe("z".repeat(2048));
  });
});

describe("negotiation memoization", () => {
  it("is behavior-identical to the pure negotiator", () => {
    const fixtures: Array<[ContentEncodingType | undefined, string | null]> = [
      [undefined, null],
      [undefined, "br"],
      ["none", null],
      ["none", "br"],
      ["br", null],
      ["br", ""],
      ["br", "br"],
      ["br", "gzip"],
      ["br", "gzip, deflate, br"],
      ["br", "*"],
      ["br", "*;q=0"],
      ["br", "identity;q=0"],
      ["br", "br;q=0"],
      ["br", "br;q=0, gzip"],
      ["br", "BR; q=0.5, GZIP"],
      ["br", "gzip;q=1, br;q=1"],
      ["gzip", "gzip;q=0, br;q=0.8"],
      ["zstd", "br;q=0.5, gzip;q=0.5"],
      ["br", "deflate;q=0.2, zstd;q=0.2"],
      ["br", "bogus;q=1, *;q=0.3"],
      ["br", "gzip;q=abc"],
      ["br", " , ,"],
    ];

    for (const [preferred, accept] of fixtures) {
      const expected = Compressor.negotiate(preferred, accept);
      expect(Compressor.negotiateCached(preferred, accept)).toBe(expected);
      // A second read comes from the cache and must not drift.
      expect(Compressor.negotiateCached(preferred, accept)).toBe(expected);
    }
  });

  it("keeps results correct after the bounded cache is cleared", () => {
    for (let index = 0; index < 100; index += 1) {
      const accept = " ".repeat(index) + "gzip";
      expect(Compressor.negotiateCached("br", accept)).toBe(
        Compressor.negotiate("br", accept),
      );
    }
  });
});

describe("Vary merging", () => {
  it("adds Accept-Encoding to a response without Vary", () => {
    const response = makeRes("br", "br").text("a".repeat(2048));
    expect(response.headers.get("content-encoding")).toBe("br");
    expect(varyMembers(response)).toEqual(["Accept-Encoding"]);
  });

  it("adds Vary even when the response skipped compression", () => {
    const response = makeRes("br", "br").text("tiny");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(varyMembers(response)).toEqual(["Accept-Encoding"]);
  });

  it("does not duplicate an existing Accept-encoding case variant", () => {
    const response = makeRes("br", "br")
      .header({ Vary: "Accept-encoding" })
      .text("a".repeat(2048));

    const members = varyMembers(response);
    expect(members).toHaveLength(1);
    expect(members[0]!.toLowerCase()).toBe("accept-encoding");
  });

  it("preserves existing tokens and a wildcard", () => {
    const appended = makeRes("br", "br")
      .header({ Vary: "Origin" })
      .text("a".repeat(2048));
    expect(varyMembers(appended)).toEqual(["Origin", "Accept-Encoding"]);

    const wildcard = makeRes("br", "br")
      .header({ vary: "*" })
      .text("a".repeat(2048));
    expect(wildcard.headers.get("vary")).toBe("*");
  });

  it("does not add Vary when encoding is disabled", () => {
    for (const encoding of [undefined, "none"] as const) {
      const response = makeRes(encoding, "br").text("a".repeat(2048));
      expect(response.headers.get("vary")).toBeNull();
    }
  });
});

describe("identity-forbidden requests", () => {
  it("still compresses a small body when a codec is acceptable", async () => {
    const response = makeRes("br", "identity;q=0, gzip").text("tiny");
    expect(response.headers.get("content-encoding")).toBe("gzip");
    expect(await decoded(response)).toBe("tiny");
  });

  it("falls back to identity when no codec is acceptable and does not send 406", async () => {
    const response = makeRes("br", "identity;q=0").text("tiny");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(await decoded(response)).toBe("tiny");
  });

  it("still compresses an ineligible type when identity is forbidden", async () => {
    const response = makeRes("br", "identity;q=0, br")
      .header({ "Content-Type": "application/octet-stream" })
      .text("b".repeat(2048));

    expect(response.headers.get("content-encoding")).toBe("br");
    expect(await decoded(response)).toBe("b".repeat(2048));
  });
});

@route("/compression/schema")
@use(responseSchema({ 200: z.object({ ok: z.boolean() }) }))
class SchemaController extends Methods {
  get({ res }: ctx): Response {
    return res.json({ ok: true });
  }
}

describe("response schema compatibility", () => {
  it("still validates a threshold-skipped buffered identity JSON response", async () => {
    const app = new Rossa({ Encoding: "br" });
    app.register(SchemaController);

    const response = await app.test(
      new Request("http://localhost/compression/schema", {
        headers: { "Accept-Encoding": "br" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(await response.json()).toEqual({ ok: true });
  });
});
