import { describe, expect, it } from "bun:test";
import { Methods, Req, Res, Rossa, route, type ctx } from "../../src/index";
import { StaticFileServer } from "../../src/core/static-server";
import { getFreePort } from "../helpers";

function builder() {
  return new Res({}, new Req(new Request("http://localhost")),
    new StaticFileServer(process.cwd()), { timeout() {} } as unknown as Bun.Server<undefined>);
}

const helpers = [
  (res: Res, enabled: boolean | undefined) => res.event.asyncStream(async function* () {}, enabled === undefined ? {} : { accelBuffering: enabled }),
  (res: Res, enabled: boolean | undefined) => res.event.eStream(() => ({ end: true, data: "" }), enabled === undefined ? {} : { accelBuffering: enabled }),
  (res: Res, enabled: boolean | undefined) => res.event.readableStream(c => c.close(), undefined, enabled === undefined ? {} : { accelBuffering: enabled }),
];

describe("SSE buffering hint", () => {
  for (const [index, make] of helpers.entries()) {
    it(`handles defaults, opt-out, and caller headers for helper ${index}`, async () => {
      for (const [enabled, custom, expected] of [
        [undefined, undefined, "no"], [false, undefined, null],
        [true, "yes", "yes"], [false, "yes", "yes"],
      ] as const) {
        const res = builder();
        res.header({ "Cache-Control": "private", Connection: "close", "Content-Encoding": "gzip" });
        if (custom) res.header({ "x-accel-buffering": custom });
        const response = make(res, enabled);
        expect(response.headers.get("x-accel-buffering")).toBe(expected);
        expect(response.headers.get("cache-control")).toBe("private");
        expect(response.headers.get("connection")).toBe("close");
        expect(response.headers.has("content-encoding")).toBe(false);
        await response.body?.cancel();
      }
    });
  }
  it("does not add the hint to ordinary responses", () => {
    expect(builder().text("hello").headers.has("x-accel-buffering")).toBe(false);
  });
});

let finish!: () => void;
let gate: Promise<void>;
@route("/buffering")
class BufferingController extends Methods {
  event({ res }: ctx) {
    return res.event.asyncStream(async function* () {
      yield "first";
      await gate;
      yield "last";
    });
  }
}

describe("SSE proxy delivery", () => {
  it("streams through a hint-aware proxy while a buffering proxy waits for completion", async () => {
    gate = new Promise(resolve => { finish = resolve; });
    const app = new Rossa({ Encoding: "none" });
    app.register(BufferingController);
    const origin = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    const proxy = Bun.serve({ hostname: "127.0.0.1", port: await getFreePort(),
      async fetch(request) {
        const upstream = await fetch(`http://127.0.0.1:${origin.port}/buffering`, { headers: { accept: "text/event-stream" } });
        if (new URL(request.url).pathname === "/aware" && upstream.headers.get("x-accel-buffering") === "no") {
          return new Response(upstream.body, { headers: upstream.headers });
        }
        return new Response(await upstream.text(), { headers: upstream.headers });
      },
    });
    try {
      const aware = await fetch(`http://127.0.0.1:${proxy.port}/aware`);
      const first = await aware.body!.getReader().read();
      expect(new TextDecoder().decode(first.value)).toContain("data: first");
      let bufferedDelivered = false;
      const buffered = fetch(`http://127.0.0.1:${proxy.port}/buffered`).then(async r => { bufferedDelivered = true; return r.text(); });
      await Bun.sleep(100);
      expect(bufferedDelivered).toBe(false);
      finish();
      expect(await buffered).toContain("data: last");
    } finally {
      finish();
      await proxy.stop(true);
      await origin.stop(true);
    }
  });
});
