import { describe, expect, it, mock } from "bun:test";
import { WssManager } from "../../src/wss/wss-manager";
import { createSocketConfig } from "../../src/wss/config.wss";
import { Rossa, Websocket, wss } from "../../src/index";
import { getFreePort } from "../helpers";

function socket(name: string) {
  return { data: { contextData: { user: { id: name, nickname: name } } }, subscribe: () => true, unsubscribe: () => true, send: mock((_value: string) => 1), publish: () => 1 };
}

describe("membership snapshots", () => {
  it("returns only the requester's subscribed topic and reflects departures", async () => {
    const manager = new WssManager();
    const a = socket("a"), b = socket("b"), outsider = socket("outsider");
    const aid = manager.register(a as any), bid = manager.register(b as any), oid = manager.register(outsider as any);
    manager.setTopicConfig("room", { maxClients: 2, presence: { join: false, leave: false, snapshot: true } });
    manager.subscribe(aid, "room"); manager.subscribe(bid, "room");
    expect(await manager.handleMembershipSnapshot(oid, "room", undefined)).toBe(true);
    expect(outsider.send).not.toHaveBeenCalled();
    await manager.handleMembershipSnapshot(aid, "room", undefined);
    expect(JSON.parse(a.send.mock.calls[0]![0] as string)).toEqual({ type: "rossa:members:snapshot", topic: "room", members: manager.members("room") });
    expect(b.send).not.toHaveBeenCalled();
    manager.cleanup(bid);
    await manager.handleMembershipSnapshot(aid, "room", undefined);
    expect(JSON.parse(a.send.mock.calls[1]![0] as string).members).toEqual(manager.members("room"));
    expect(manager.members("room")).toHaveLength(1);
    manager.cleanup(aid); manager.cleanup(oid);
  });

  it("sends a complete snapshot even above the topic publish limit", async () => {
    const manager = new WssManager(), a = socket("a");
    const id = manager.register(a as any);
    manager.setTopicConfig("room", { maxPayloadSize: 1, presence: { join: false, leave: false, snapshot: true } });
    manager.subscribe(id, "room");
    await manager.handleMembershipSnapshot(id, "room", undefined);
    expect(a.send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(a.send.mock.calls[0]![0])).toEqual({ type: "rossa:members:snapshot", topic: "room", members: manager.members("room") });
    manager.cleanup(id);
  });

  it("handles an enabled request through the live socket dispatcher", async () => {
    const topic = `snapshot-${crypto.randomUUID()}`, path = `/snapshot-${crypto.randomUUID()}`;
    @wss(path)
    class SnapshotSocket extends Websocket {
      override open() {
        this.manager.setTopicConfig(topic, { presence: { join: false, leave: false, snapshot: true } });
        this.manager.subscribe(topic);
      }
    }
    const app = new Rossa({ Encoding: "none" }); app.registerWSS(SnapshotSocket);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    const client = new WebSocket(`ws://127.0.0.1:${server.port}${path}`);
    try {
      await new Promise<void>((resolve, reject) => { client.addEventListener("open", () => resolve(), { once: true }); client.addEventListener("error", () => reject(new Error("socket failed")), { once: true }); });
      const response = new Promise<any>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("snapshot timed out")), 2000);
        client.addEventListener("message", event => { clearTimeout(timer); resolve(JSON.parse(String(event.data))); }, { once: true });
      });
      client.send(JSON.stringify({ type: "rossa:members:request", topic }));
      const frame = await response;
      expect(frame.type).toBe("rossa:members:snapshot"); expect(frame.topic).toBe(topic); expect(frame.members).toHaveLength(1);
    } finally { client.close(); await server.stop(true); }
  });

  it("isolates shared tenant rosters and removes departed leases", async () => {
    const manager = new WssManager();
    const leases: any[] = [];
    manager.configureSharedState({ instanceId: "local", leaseTtlMs: 1000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60000, async renewLease(input) { const lease = { ...input, expiresAtMs: Date.now() + 1000 }; leases.push(lease); return lease; }, async removeInstanceMembership(input) { const index = leases.findIndex(x => x.tenantId === input.tenantId && x.roomId === input.roomId && x.memberId === input.memberId); if (index >= 0) leases.splice(index, 1); }, async listRoomMembers(tenantId, roomId) { return leases.filter(x => x.tenantId === tenantId && x.roomId === roomId); } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4096, duplicateWindowMs: 1000, maxRememberedMessageIds: 10 }, async publish() {}, async subscribe() { return () => {}; } },
    });
    manager.setSharedTopicConfig("a", "room", { presence: { join: false, leave: false, snapshot: true } });
    manager.setSharedTopicConfig("b", "room", { presence: { join: false, leave: false, snapshot: true } });
    const a = socket("a"), b = socket("b");
    const aid = manager.register(a as any), bid = manager.register(b as any);
    await manager.subscribeShared(aid, "a", "room"); await manager.subscribeShared(bid, "b", "room");
    await manager.handleMembershipSnapshot(aid, "room", "b"); expect(a.send).not.toHaveBeenCalled();
    await manager.handleMembershipSnapshot(aid, "room", "a");
    expect(JSON.parse(a.send.mock.calls[0]![0]).members).toEqual([{ id: aid, nickname: "a", userId: "a", instanceId: "local" }]);
    await manager.cleanupShared(aid); await manager.cleanupShared(bid);
  });

  it("keeps namespaced and application requests in application dispatch when disabled", async () => {
    const message = mock(() => {});
    const manager = { handleMembershipSnapshot: mock(async () => false) };
    const ws = { data: { instance: { message, manager } } };
    await createSocketConfig().message(ws, JSON.stringify({ type: "rossa:members:request", topic: "room" }));
    await createSocketConfig().message(ws, JSON.stringify({ type: "members", topic: "room" }));
    expect(message).toHaveBeenCalledTimes(2);
  });
});
