import { describe, expect, it } from "bun:test";
// Load the config module first to follow the public entry point's import order
// around its existing manager/config cycle.
import { WSSMAN } from "../../src/wss/config.wss";
import { WssManager } from "../../src/wss/wss-manager";

void WSSMAN;

describe("WSS publish result order", () => {
  it("reports unique topics in first-seen order and attempts the sender first", () => {
    const manager = new WssManager();
    const events: string[] = [];
    const socket = {
      data: {},
      readyState: 1,
      send: () => {
        events.push("send");
        return 8;
      },
      publish: (topic: string) => {
        events.push(`publish:${topic}`);
        return 8;
      },
    } as any;
    manager.setTopicConfig("small", { maxPayloadSize: 1 });

    const results = manager.broadcastToTopics(
      socket,
      ["room-b", "small", "room-a", "room-b"],
      "ok",
      { includeSelf: true },
    );

    expect(results).toEqual([
      { topic: "room-b", status: "sent" },
      { topic: "small", status: "oversize" },
      { topic: "room-a", status: "sent" },
    ]);
    expect(events).toEqual(["send", "publish:room-b", "publish:room-a"]);
  });
});
