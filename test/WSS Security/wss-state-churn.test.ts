import { describe, expect, it } from "bun:test";
// Load the config module first to follow the public entry point's import order
// around its existing manager/config cycle.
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
    if (Date.now() >= deadline) {
      throw new Error("Timed out waiting for WSS manager state to settle");
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 1));
  }
}

describe("WSS manager state churn", () => {
  it("releases connection, membership, admin, and settled history state", async () => {
    const manager = new WssManager();
    const historyTopic = "wss-state-churn:history";
    manager.setTopicConfig(historyTopic, {
      history: {
        store: {
          async save() {},
          async recent() { return []; },
        },
      },
    });

    const state = manager as any;
    const baseline = {
      connections: state.connections.size,
      topicConfigs: state.topicConfigs.size,
      topicRegistry: state.topicRegistry.size,
      memberTopics: state.memberTopics.size,
      roomAdmins: state.roomAdmins.size,
      historySaves: state.historySaves.size,
      pendingHistorySaves: state.pendingHistorySaves.size,
    };

    for (let i = 0; i < 500; i++) {
      const socket = mockSocket();
      const id = manager.register(socket);
      const topic = `wss-state-churn:member:${i}`;
      const adminTopic = `wss-state-churn:admin:${i}`;

      manager.subscribe(id, topic);
      manager.setAdmin(id, topic);
      manager.setAdmin(id, adminTopic);
      manager.cleanup(id);

      expect(state.connections.size).toBe(baseline.connections);
      expect(state.topicConfigs.size).toBe(baseline.topicConfigs);
      expect(state.topicRegistry.size).toBe(baseline.topicRegistry);
      expect(state.memberTopics.size).toBe(baseline.memberTopics);
      expect(state.roomAdmins.size).toBe(baseline.roomAdmins);
    }

    const historySocket = mockSocket();
    manager.broadcastToTopics(historySocket, [historyTopic], { cycle: "settled" });
    expect(state.historySaves.has(historyTopic)).toBe(true);
    await waitFor(() => state.historySaves.size === baseline.historySaves);
    expect(state.pendingHistorySaves.size).toBe(baseline.pendingHistorySaves);
    expect(state.historySaves.size).toBe(baseline.historySaves);
  });
});
