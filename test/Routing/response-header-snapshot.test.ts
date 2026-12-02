import { describe, expect, it } from "bun:test";
import { createGuard, Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

function setCookieHeaders(headers: Headers): string[] {
  const withGetter = headers as Headers & { getSetCookie?: () => string[] };
  if (withGetter.getSetCookie) return withGetter.getSetCookie();
  const value = headers.get("set-cookie");
  return value ? [value] : [];
}

let releaseSecondFrame: (() => void) | undefined;
let cancelledStream: (() => void) | undefined;

@route("/header-snapshot")
class HeaderSnapshot extends Methods {
  get({ res }: ctx): Response {
    res
      .status(201)
      .header({ "X-Built": "first" })
      .setCookie("one", "1")
      .setCookie("two", "2");

    const first = res.text("first snapshot");
    res.status(202).header({ "X-Later": "builder" }).setCookie("three", "3");
    const subsequent = res.text("subsequent snapshot");

    expect(first.status).toBe(201);
    expect(first.headers.get("x-built")).toBe("first");
    expect(first.headers.has("x-later")).toBe(false);
    expect(setCookieHeaders(first.headers)).toHaveLength(2);
    expect(subsequent.status).toBe(202);
    expect(subsequent.headers.get("x-later")).toBe("builder");
    expect(setCookieHeaders(subsequent.headers)).toHaveLength(3);
    return first;
  }
}

@route("/header-wrapper")
class HeaderWrapper extends Methods {
  get({ res }: ctx): Response {
    return res.status(203).header({ "X-Built": "before guard" }).text("wrapped");
  }
}

@route("/header-stream")
class HeaderStream extends Methods {
  event({ res }: ctx): Response {
    let release!: () => void;
    const nextFrame = new Promise<void>((resolve) => {
      release = resolve;
    });
    releaseSecondFrame = release;

    return res.event.readableStream(async (controller) => {
      controller.enqueue("data: first\n\n");
      await nextFrame;
      res.status(299).header({ "X-After-Frame": "builder" }).setCookie("late", "yes");
      controller.enqueue("data: second\n\n");
    }, () => {
      cancelledStream?.();
    });
  }
}

const start = async (app: Rossa) => {
  const server = app.serve({
    hostname: "127.0.0.1",
    port: await getFreePort(),
  });
  return { server, origin: `http://127.0.0.1:${server.port}` };
};

describe("response header snapshots", () => {
  it("keeps built responses stable while later builder writes affect a subsequent response", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(HeaderSnapshot);
    const { server, origin } = await start(app);

    try {
      const response = await fetch(`${origin}/header-snapshot`);
      expect(response.status).toBe(201);
      expect(response.headers.get("x-built")).toBe("first");
      expect(response.headers.has("x-later")).toBe(false);
      expect(setCookieHeaders(response.headers)).toHaveLength(2);
      expect(await response.text()).toBe("first snapshot");
    } finally {
      await server.stop(true);
    }
  });

  it("allows an around-handler wrapper to edit response headers before returning", async () => {
    const amendHeader = createGuard(async (_ctx, next) => {
      const response = await next();
      response.headers.set("X-Wrapper", "before wire");
      return response;
    })();
    const app = new Rossa({ Encoding: "none" });
    app.use(amendHeader);
    app.register(HeaderWrapper);
    const { server, origin } = await start(app);

    try {
      const response = await fetch(`${origin}/header-wrapper`);
      expect(response.status).toBe(203);
      expect(response.headers.get("x-built")).toBe("before guard");
      expect(response.headers.get("x-wrapper")).toBe("before wire");
      expect(await response.text()).toBe("wrapped");
    } finally {
      await server.stop(true);
    }
  });

  it("keeps committed stream headers while later builder writes leave the stream usable", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(HeaderStream);
    const { server, origin } = await start(app);
    let resolveCancelled!: () => void;
    const wasCancelled = new Promise<void>((resolve) => {
      resolveCancelled = resolve;
    });
    cancelledStream = resolveCancelled;
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const response = await fetch(`${origin}/header-stream`, {
        headers: { accept: "text/event-stream" },
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/event-stream");
      expect(response.headers.has("x-after-frame")).toBe(false);
      reader = response.body!.getReader();

      const decoder = new TextDecoder();
      const first = await reader.read();
      expect(decoder.decode(first.value)).toContain("data: first\n\n");
      releaseSecondFrame?.();

      const second = await reader.read();
      expect(decoder.decode(second.value)).toContain("data: second\n\n");
      expect(response.status).toBe(200);
      expect(response.headers.has("x-after-frame")).toBe(false);
      expect(setCookieHeaders(response.headers)).toHaveLength(0);

      await reader.cancel();
      await wasCancelled;
    } finally {
      releaseSecondFrame?.();
      await reader?.cancel().catch(() => undefined);
      await server.stop(true);
      releaseSecondFrame = undefined;
      cancelledStream = undefined;
    }
  });
});
