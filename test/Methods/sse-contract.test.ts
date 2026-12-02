import { describe, expect, it } from "bun:test";
import { Methods, Rossa, route } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
import { getFreePort } from "../helpers";

@route("/sse-contract")
class SseContractController extends Methods {
  event({ res }: ctx) {
    return res.event.eStream(
      () => ({ id: 42, retry: 1, event: "update", data: { ok: true } }),
      { interval: 1 },
    );
  }
}

describe("SSE framing contract", () => {
  it("orders metadata, clamps retry, and does not replay from Last-Event-ID", async () => {
    const app = new Rossa({ Encoding: "none" });
    app.register(SseContractController);
    const server = app.serve({
      hostname: "127.0.0.1",
      port: await getFreePort(),
    });

    try {
      const response = await fetch(
        `http://127.0.0.1:${server.port}/sse-contract`,
        {
          headers: {
            accept: "text/event-stream",
            "last-event-id": "41",
          },
        },
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "text/event-stream",
      );
      const reader = response.body!.getReader();
      const first = await reader.read();
      expect(new TextDecoder().decode(first.value)).toBe(
        'retry: 2000\nid: 42\nevent: update\ndata: {"ok":true}\n\n',
      );
      await reader.cancel();
    } finally {
      await server.stop(true);
    }
  });
});
