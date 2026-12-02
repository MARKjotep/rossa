import { describe, expect, it } from "bun:test";
import { createSocketConfig } from "../../src/wss/config.wss";

describe("WSS outbound drain forwarding", () => {
  it("awaits the controller drain hook when Bun invokes the handler", async () => {
    let drained = false;
    const config = createSocketConfig();
    const socket = {
      data: {
        instance: {
          async drain() {
            await Promise.resolve();
            drained = true;
          },
        },
      },
    } as any;

    await config.drain(socket);

    expect(drained).toBe(true);
  });
});
