import { describe, expect, it } from "bun:test";
import { WSSMAN } from "../../src/wss/config.wss";
import {
  TopicCapacityError,
  WssManager,
} from "../../src/wss/wss-manager";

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

describe("WSS concurrent room membership admission", () => {
  it("admits one simultaneous contender and reuses the slot after cleanup", async () => {
    const manager = new WssManager();
    const topic = `wss-concurrent-membership:${crypto.randomUUID()}`;
    manager.setTopicConfig(topic, { maxClients: 1 });

    const socketIds = [
      manager.register(mockSocket(), "first"),
      manager.register(mockSocket(), "second"),
    ];

    try {
      // Both handler attempts reach the gate before either can subscribe. The
      // manager is synchronous in-process, so releasing the gate lets the two
      // overlapping attempts contend in deterministic event-loop order.
      let release!: () => void;
      const startGate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let waiting = 0;
      const attempts = socketIds.map(async (id) => {
        waiting++;
        await startGate;
        manager.subscribe(id, topic);
        manager.setAdmin(id, topic);
        return id;
      });

      expect(waiting).toBe(2);
      release();
      const results = await Promise.allSettled(attempts);
      const admittedIndex = results.findIndex((result) => result.status === "fulfilled");
      const rejectedIndex = results.findIndex((result) => result.status === "rejected");

      expect(admittedIndex).not.toBe(-1);
      expect(rejectedIndex).not.toBe(-1);
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      const rejection = results[rejectedIndex]!;
      expect(rejection.status).toBe("rejected");
      if (rejection.status === "rejected") {
        expect(rejection.reason).toBeInstanceOf(TopicCapacityError);
      }

      const admittedId = socketIds[admittedIndex]!;
      const rejectedId = socketIds[rejectedIndex]!;
      expect(manager.members(topic).map((member) => member.id)).toEqual([admittedId]);
      expect(manager.isSubscribed(admittedId, topic)).toBe(true);
      expect(manager.isSubscribed(rejectedId, topic)).toBe(false);
      expect(manager.isAdmin(admittedId, topic)).toBe(true);
      expect(manager.isAdmin(rejectedId, topic)).toBe(false);

      manager.cleanup(admittedId);
      expect(manager.members(topic)).toEqual([]);
      expect(manager.isAdmin(admittedId, topic)).toBe(false);

      manager.subscribe(rejectedId, topic);
      manager.setAdmin(rejectedId, topic);
      expect(manager.members(topic).map((member) => member.id)).toEqual([rejectedId]);
      expect(manager.isSubscribed(rejectedId, topic)).toBe(true);
      expect(manager.isAdmin(rejectedId, topic)).toBe(true);
    } finally {
      for (const id of socketIds) manager.cleanup(id);
    }
  });
});
