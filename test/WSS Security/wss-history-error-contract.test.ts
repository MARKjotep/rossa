import { describe, expect, it, spyOn } from "bun:test";
import { WSSMAN } from "../../src/wss/config.wss";
import { WssManager } from "../../src/wss/wss-manager";

void WSSMAN;

function mockSocket() {
  return {
    data: {},
    subscribe: () => true,
    unsubscribe: () => {},
    publish: () => 1,
    send: () => 1,
  } as any;
}

async function waitFor(check: () => boolean): Promise<void> {
  const deadline = Date.now() + 1_000;
  while (!check()) {
    if (Date.now() >= deadline) throw new Error("history error did not settle");
    await new Promise<void>((resolve) => setTimeout(resolve, 1));
  }
}

describe("WSS history error contract", () => {
  it("logs fixed markers for adapter save and replay failures", async () => {
    const warning = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const manager = new WssManager();
      const saveTopic = "history-error:save";
      const replayTopic = "history-error:replay";
      manager.setTopicConfig(saveTopic, {
        history: {
          store: {
            save() { throw new Error("save-secret"); },
            async recent() { return []; },
          },
        },
      });
      manager.setTopicConfig(replayTopic, {
        history: {
          store: {
            async save() {},
            async recent() { throw new Error("replay-secret"); },
          },
        },
      });

      const publisher = mockSocket();
      manager.broadcastToTopics(publisher, [saveTopic], { event: "saved" });
      const id = manager.register(mockSocket());
      manager.subscribe(id, replayTopic);

      await waitFor(() => warning.mock.calls.length === 2);
      expect(warning.mock.calls.map((call) => call.join(" "))).toEqual([
        "[rossa] Topic history save failed.",
        "[rossa] Topic history replay failed.",
      ]);
      expect(warning.mock.calls.flat().join(" ")).not.toContain("save-secret");
      expect(warning.mock.calls.flat().join(" ")).not.toContain("replay-secret");
      manager.cleanup(id);
    } finally {
      warning.mockRestore();
    }
  });

  it("skips unserializable stored frames without an unhandled rejection", async () => {
    const warning = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const circular: Record<string, unknown> = {};
      circular.self = circular;
      const invalidFrames: unknown[] = [circular, { value: 1n }];
      const sent: string[] = [];

      for (const [index, invalidFrame] of invalidFrames.entries()) {
        const manager = new WssManager();
        const topic = `history-error:serialize:${index}`;
        manager.setTopicConfig(topic, {
          history: {
            store: {
              async save() {},
              async recent() { return [invalidFrame, { after: true }]; },
            },
          },
        });
        const socket = mockSocket();
        socket.send = (payload: string) => { sent.push(payload); return 1; };
        const id = manager.register(socket);
        manager.subscribe(id, topic);
        await waitFor(() => warning.mock.calls.length === index + 1);
        manager.cleanup(id);
      }

      expect(warning.mock.calls.map((call) => call.join(" "))).toEqual([
        "[rossa] Topic history replay frame failed.",
        "[rossa] Topic history replay frame failed.",
      ]);
      expect(sent).toEqual(['{"after":true}', '{"after":true}']);
    } finally {
      warning.mockRestore();
    }
  });
});
