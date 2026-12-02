import { describe, expect, it } from "bun:test";
// Load the config module first to follow the public entry point's import order
// around its existing manager/config cycle.
import { WSSMAN, type TopicHistoryStore } from "../../src/wss/config.wss";
import { TopicStateCapacityError, WssManager } from "../../src/wss/wss-manager";
import {
  TopicStateCapacityError as PublicTopicStateCapacityError,
  type WssResourceLimits,
} from "../../src/index";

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

function waitFor(check: () => boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 1_000;
    const poll = () => {
      if (check()) return resolve();
      if (Date.now() >= deadline) return reject(new Error("Timed out waiting for state"));
      setTimeout(poll, 1);
    };
    poll();
  });
}

describe("WSS resource limits", () => {
  it("keeps limits optional and validates configured values", () => {
    const publicLimits: WssResourceLimits = {
      maxTopics: 1,
      maxPendingHistorySaves: 1,
    };
    expect(publicLimits.maxTopics).toBe(1);
    expect(PublicTopicStateCapacityError).toBe(TopicStateCapacityError);

    const unlimited = new WssManager();
    unlimited.setTopicConfig("one", {});
    unlimited.setTopicConfig("two", {});
    expect(() => unlimited.configureResourceLimits({ maxTopics: 0 })).toThrow(
      RangeError,
    );
    expect(() => unlimited.configureResourceLimits({ maxPendingHistorySaves: 1.5 })).toThrow(
      RangeError,
    );
  });

  it("caps distinct topic state before inserting a new config or membership", () => {
    const manager = new WssManager();
    manager.configureResourceLimits({ maxTopics: 1 });
    manager.setTopicConfig("configured", {});
    expect(() => manager.setTopicConfig("another", {})).toThrow(
      TopicStateCapacityError,
    );

    const socket = mockSocket();
    const id = manager.register(socket);
    expect(() => manager.subscribe(id, "unconfigured")).toThrow(
      TopicStateCapacityError,
    );
    expect(manager.getUserTopics(id)).toEqual([]);

    // Each serve call replaces both process-wide limits; omission clears them.
    manager.configureResourceLimits({ maxPendingHistorySaves: 1 });
    expect(() => manager.setTopicConfig("after-reset", {})).not.toThrow();
  });

  it("keeps live publish while skipping history copies over the per-topic pending cap", async () => {
    const manager = new WssManager();
    manager.configureResourceLimits({ maxPendingHistorySaves: 1 });
    let release!: () => void;
    const firstSave = new Promise<void>((resolve) => { release = resolve; });
    const saved: unknown[] = [];
    const store: TopicHistoryStore = {
      save(_topic, frame) {
        saved.push(frame);
        if (frame === "first") return firstSave;
        if (frame === "throws") throw new Error("sync failure");
        if (frame === "rejects") return Promise.reject(new Error("async failure"));
        return undefined;
      },
      async recent() { return []; },
    };
    manager.setTopicConfig("room", { history: { store } });
    const socket = mockSocket();

    expect(manager.broadcastToTopics(socket, ["room"], "first")[0]?.status).toBe("sent");
    await waitFor(() => saved.length === 1);
    expect(manager.broadcastToTopics(socket, ["room"], "overflow")[0]?.status).toBe("sent");
    expect(saved).toEqual(["first"]);
    manager.configureResourceLimits({ maxTopics: 2 });
    expect(manager.broadcastToTopics(socket, ["room"], "after-reset")[0]?.status).toBe("sent");
    await waitFor(() => (manager as any).pendingHistorySaves.get("room") === 2);
    release();
    await waitFor(() => saved.includes("after-reset") && (manager as any).pendingHistorySaves.size === 0);

    manager.broadcastToTopics(socket, ["room"], "throws");
    await waitFor(() => (manager as any).pendingHistorySaves.size === 0);
    manager.broadcastToTopics(socket, ["room"], "rejects");
    await waitFor(() => (manager as any).pendingHistorySaves.size === 0);
    manager.broadcastToTopics(socket, ["room"], "after-failures");
    await waitFor(() => saved.includes("after-failures"));
    expect(saved).toEqual(["first", "after-reset", "throws", "rejects", "after-failures"]);
  });
});
