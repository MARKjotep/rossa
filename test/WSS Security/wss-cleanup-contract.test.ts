import { afterEach, describe, expect, it, mock } from "bun:test";
import { createSocketConfig } from "../../src/wss/config.wss";
import { WSSMAN } from "../../src/wss/config.wss";
import { Websocket } from "../../src/wss/websocket.wss";
import { subManager } from "../../src/wss/wss-manager";

const cleanupTopics: string[] = [];
const cleanupInstances: Websocket[] = [];

function fakeSocket(instance: Websocket) {
  return {
    data: { instance },
    subscribe: mock(() => true),
    unsubscribe: mock(() => true),
    close: mock(() => {}),
  };
}

function topic() {
  const name = `test:wss-cleanup:${crypto.randomUUID()}`;
  cleanupTopics.push(name);
  return name;
}

afterEach(() => {
  for (const instance of cleanupInstances) instance.manager?.cleanup();
  cleanupInstances.length = 0;
  for (const name of cleanupTopics) WSSMAN.setTopicConfig(name, {});
  cleanupTopics.length = 0;
});

describe("WSS open and close cleanup", () => {
  it("removes subscriptions when open throws and allows a later close callback", async () => {
    const subscribedTopic = topic();
    const failure = new Error("open failed");
    class FailingSocket extends Websocket {
      override open() {
        this.manager.subscribe(subscribedTopic);
        throw failure;
      }
    }

    const instance = new FailingSocket();
    cleanupInstances.push(instance);
    const ws = fakeSocket(instance);
    await expect(
      createSocketConfig().open(ws),
    ).rejects.toBe(failure);

    expect(WSSMAN.get(subscribedTopic)).toHaveLength(0);
    expect(instance.manager.isSubscribed(subscribedTopic)).toBe(false);

    await createSocketConfig().close(ws, 1006, "open failed");
    expect(WSSMAN.get(subscribedTopic)).toHaveLength(0);
  });

  it("cleans manager membership even when onClose throws", async () => {
    const subscribedTopic = topic();
    const failure = new Error("close hook failed");
    class SubscribedSocket extends Websocket {
      override open() {
        this.manager.subscribe(subscribedTopic);
      }

      override onClose() {
        throw failure;
      }
    }

    const instance = new SubscribedSocket();
    cleanupInstances.push(instance);
    const ws = fakeSocket(instance);
    const config = createSocketConfig();
    await config.open(ws);

    await expect(config.close(ws, 1000, "done")).rejects.toBe(failure);
    expect(WSSMAN.get(subscribedTopic)).toHaveLength(0);
    expect(instance.manager.isSubscribed(subscribedTopic)).toBe(false);
  });

  it("cleans up before closing when late topic capacity rejects open", async () => {
    const subscribedTopic = topic();
    WSSMAN.setTopicConfig(subscribedTopic, { maxClients: 1 });

    const occupant = new Websocket();
    cleanupInstances.push(occupant);
    const occupantWs = fakeSocket(occupant);
    occupant.ws = occupantWs as any;
    occupant.manager = new subManager(occupantWs as any);
    occupant.manager.subscribe(subscribedTopic);

    class CapacitySocket extends Websocket {
      override open() {
        this.manager.subscribe(subscribedTopic);
      }
    }

    const instance = new CapacitySocket();
    cleanupInstances.push(instance);
    const ws = fakeSocket(instance);
    await createSocketConfig().open(ws);

    expect(ws.close).toHaveBeenCalledWith(1008, "Topic capacity reached");
    expect(WSSMAN.get(subscribedTopic)).toHaveLength(1);
    expect(instance.manager.isSubscribed(subscribedTopic)).toBe(false);
  });
});
