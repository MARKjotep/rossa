/**
 * smartCache × response encoding contract (2026-12-06).
 *
 * An encoding-capable app (the `br` default since 0.2.3) adds
 * `Vary: Accept-Encoding` to every response, including identity responses that
 * skipped compression. `smartCache` must still cache those responses. It stores
 * one representation per emitted `Content-Encoding` and serves only a coding the
 * request accepts, so cached identity bytes are never labelled with an encoding
 * and encoded bytes are never handed to a client that cannot decode them.
 */

import { describe, expect, it } from "bun:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { Methods, Rossa, route, smartCache, use } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

const tiny = { ok: true, hits: 0 };
const large = "cache variant payload ".repeat(200);

@route("/cache-static/identity")
@use(smartCache({ ttlMs: 60_000 }))
class IdentityRoute extends Methods {
  private hits = 0;

  get({ res }: ctx): Response {
    this.hits += 1;
    return res.json({ ...tiny, hits: this.hits });
  }
}

@route("/cache-static/large")
@use(smartCache({ ttlMs: 60_000 }))
class LargeRoute extends Methods {
  private hits = 0;

  get({ res }: ctx): Response {
    this.hits += 1;
    return res.text(`${large}${this.hits}`);
  }
}

@route("/cache-static/vary-language")
@use(smartCache({ ttlMs: 60_000 }))
class VaryLanguageRoute extends Methods {
  private hits = 0;

  get({ res }: ctx): Response {
    this.hits += 1;
    res.header({ Vary: "Accept-Language" });
    return res.text(`language:${this.hits}`);
  }
}

@route("/cache-static/vary-star")
@use(smartCache({ ttlMs: 60_000 }))
class VaryStarRoute extends Methods {
  private hits = 0;

  get({ res }: ctx): Response {
    this.hits += 1;
    res.header({ Vary: "*" });
    return res.text(`star:${this.hits}`);
  }
}

const get = (app: Rossa, path: string, acceptEncoding?: string) =>
  app.test(
    new Request(`http://localhost${path}`, {
      headers: acceptEncoding ? { "accept-encoding": acceptEncoding } : {},
    }),
  );

describe("smartCache with Accept-Encoding-varying responses", () => {
  it("caches tiny identity responses produced by an encoding-capable app", async () => {
    const app = new Rossa();
    app.register(IdentityRoute);

    const first = await get(app, "/cache-static/identity?case=identity");
    expect(first.status).toBe(200);
    expect(first.headers.get("content-encoding")).toBeNull();
    expect(first.headers.get("vary")?.toLowerCase()).toContain("accept-encoding");
    const firstBody = (await first.json()) as { hits: number };

    const second = await get(app, "/cache-static/identity?case=identity");
    const secondBody = (await second.json()) as { hits: number };
    expect(secondBody.hits).toBe(firstBody.hits);

    // A client that offers Brotli still accepts the cached identity variant;
    // serving it must not newly label it with a Content-Encoding.
    const encodedOffer = await get(
      app,
      "/cache-static/identity?case=identity",
      "gzip, deflate, br",
    );
    const offerBody = (await encodedOffer.json()) as { hits: number };
    expect(offerBody.hits).toBe(firstBody.hits);
    expect(encodedOffer.headers.get("content-encoding")).toBeNull();
  });

  it("keeps a separate encoded variant when identity is refused", async () => {
    const app = new Rossa();
    app.register(IdentityRoute);

    const identity = await get(
      app,
      "/cache-static/identity?case=variants",
      "identity",
    );
    const identityBody = (await identity.json()) as { hits: number };

    const brotli = await get(
      app,
      "/cache-static/identity?case=variants",
      "br, identity;q=0",
    );
    expect(brotli.headers.get("content-encoding")).toBe("br");
    const brotliBody = JSON.parse(
      brotliDecompressSync(Buffer.from(await brotli.arrayBuffer())).toString(),
    ) as { hits: number };
    expect(brotliBody.hits).toBe(identityBody.hits + 1);

    const brotliAgain = await get(
      app,
      "/cache-static/identity?case=variants",
      "br, identity;q=0",
    );
    expect(brotliAgain.headers.get("content-encoding")).toBe("br");
    expect(
      (
        JSON.parse(
          brotliDecompressSync(Buffer.from(await brotliAgain.arrayBuffer())).toString(),
        ) as { hits: number }
      ).hits,
    ).toBe(brotliBody.hits);

    const identityAgain = await get(
      app,
      "/cache-static/identity?case=variants",
      "identity",
    );
    expect(identityAgain.headers.get("content-encoding")).toBeNull();
    expect(((await identityAgain.json()) as { hits: number }).hits).toBe(
      identityBody.hits,
    );
  });

  it("does not serve a stored coding the request cannot decode", async () => {
    const app = new Rossa();
    app.register(LargeRoute);

    const brotli = await get(app, "/cache-static/large", "br, identity;q=0");
    expect(brotli.headers.get("content-encoding")).toBe("br");
    const brotliText = brotliDecompressSync(
      Buffer.from(await brotli.arrayBuffer()),
    ).toString();
    expect(brotliText).toContain("cache variant payload");

    const gzip = await get(app, "/cache-static/large", "gzip, identity;q=0");
    expect(gzip.headers.get("content-encoding")).toBe("gzip");
    const gzipText = gunzipSync(Buffer.from(await gzip.arrayBuffer())).toString();
    expect(gzipText).toContain("cache variant payload");

    const gzipAgain = await get(app, "/cache-static/large", "gzip, identity;q=0");
    expect(gzipAgain.headers.get("content-encoding")).toBe("gzip");
    expect(
      gunzipSync(Buffer.from(await gzipAgain.arrayBuffer())).toString(),
    ).toBe(gzipText);

    const brotliAgain = await get(app, "/cache-static/large", "br, identity;q=0");
    expect(brotliAgain.headers.get("content-encoding")).toBe("br");
    expect(
      brotliDecompressSync(Buffer.from(await brotliAgain.arrayBuffer())).toString(),
    ).toBe(brotliText);
  });

  it("retains a new coding when capacity eviction removes the previous variant", async () => {
    const app = new Rossa();
    app.register(IdentityRoute);

    const path = "/cache-static/identity?capacity=";
    for (let index = 0; index < 1_000; index += 1) {
      const response = await get(app, `${path}${index}`, "identity");
      await response.arrayBuffer();
    }

    const first = await get(app, `${path}0`, "br, identity;q=0");
    const cached = await get(app, `${path}0`, "br, identity;q=0");
    expect(first.headers.get("content-encoding")).toBe("br");
    expect(cached.headers.get("content-encoding")).toBe("br");
    expect(await cached.arrayBuffer()).toEqual(await first.arrayBuffer());
  });

  it("still refuses to cache a non-encoding Vary member", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(VaryLanguageRoute, VaryStarRoute);

    for (const path of ["/cache-static/vary-language", "/cache-static/vary-star"]) {
      const first = await get(app, path);
      const second = await get(app, path);
      expect(await first.text()).not.toBe(await second.text());
    }
  });

  it("caches a second real fetch from an encoding-capable app", async () => {
    // Regression probe: Bun's fetch advertises `gzip, deflate, br, zstd`, which
    // used to make every smartCache response uncacheable via `Vary`.
    const app = new Rossa();
    app.register(IdentityRoute);
    const server = app.serve({
      hostname: "127.0.0.1",
      port: await getFreePort(),
    });

    try {
      const origin = `http://127.0.0.1:${server.port}`;
      const first = await fetch(`${origin}/cache-static/identity?case=real-fetch`);
      const firstBody = (await first.json()) as { hits: number };
      expect(first.headers.get("content-encoding")).toBeNull();

      const second = await fetch(`${origin}/cache-static/identity?case=real-fetch`);
      const secondBody = (await second.json()) as { hits: number };
      expect(secondBody.hits).toBe(firstBody.hits);
      expect(second.headers.get("content-encoding")).toBeNull();
    } finally {
      await app.lifecycle.shutdown({ timeoutMs: 5_000 }).catch(() => undefined);
      await server.stop(true);
    }
  });
});
