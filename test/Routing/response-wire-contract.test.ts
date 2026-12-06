import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

@route("/response-wire/:kind")
class ResponseWire extends Methods {
  get({ params, res }: ctx): Response {
    switch (params.kind) {
      case "json":
        return res.json({ ok: true, value: 7 });
      case "text":
        return res.text("plain response");
      case "large-text":
        // Clears the 2 KiB automatic-compression threshold.
        return res.text("l".repeat(2048));
      case "html":
        return res.html("<main>response</main>");
      case "redirect-local":
        return res.redirect("/next?from=wire");
      case "redirect-external":
        return res.redirectExternal("https://accounts.example.test/continue");
      default:
        return res.null(404);
    }
  }
}

describe("response helper wire contract", () => {
  it("emits JSON, text, and HTML content types and bodies over HTTP", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ResponseWire);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });

    try {
      const origin = `http://127.0.0.1:${server.port}`;
      const json = await fetch(`${origin}/response-wire/json`);
      expect(json.status).toBe(200);
      expect(json.headers.get("content-type")).toBe("application/json; charset=utf-8");
      expect(await json.json()).toEqual({ ok: true, value: 7 });

      const text = await fetch(`${origin}/response-wire/text`);
      expect(text.status).toBe(200);
      expect(text.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(await text.text()).toBe("plain response");

      const html = await fetch(`${origin}/response-wire/html`);
      expect(html.status).toBe(200);
      expect(html.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(await html.text()).toBe("<main>response</main>");
    } finally {
      await server.stop(true);
    }
  });

  it("emits safe local and explicit external redirects without following them", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(ResponseWire);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });

    try {
      const origin = `http://127.0.0.1:${server.port}`;
      const local = await fetch(`${origin}/response-wire/redirect-local`, {
        redirect: "manual",
      });
      expect(local.status).toBe(302);
      expect(local.headers.get("location")).toBe("/next?from=wire");
      expect(await local.text()).toBe("");

      const external = await fetch(`${origin}/response-wire/redirect-external`, {
        redirect: "manual",
      });
      expect(external.status).toBe(302);
      expect(external.headers.get("location")).toBe(
        "https://accounts.example.test/continue",
      );
      expect(await external.text()).toBe("");
    } finally {
      await server.stop(true);
    }
  });
});

describe("default response encoding", () => {
  it("keeps small responses identity encoded while varying for the default encoding", async () => {
    const app = new Rossa();
    app.register(ResponseWire);

    const response = await app.test(
      new Request("http://localhost/response-wire/text", {
        headers: { "Accept-Encoding": "br, gzip" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("vary")).toBe("Accept-Encoding");
    expect(await response.text()).toBe("plain response");
  });

  it("still negotiates an explicitly configured Encoding", async () => {
    const app = new Rossa({ Encoding: "br" });
    app.register(ResponseWire);

    const response = await app.test(
      new Request("http://localhost/response-wire/large-text", {
        headers: { "Accept-Encoding": "br" },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-encoding")).toBe("br");
  });
});
