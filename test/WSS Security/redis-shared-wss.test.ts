import { afterAll, describe, expect, it, mock } from "bun:test";
import { createRedisBroadcastTransport } from "../../src/adapters";
import { SharedWssBackendError, subManager, WssManager, WSSMAN } from "../../src/wss/wss-manager";

describe("shared WSS manager contracts", () => {
  it("publishes authoritative shared join and leave frames across process managers", async () => {
    const leases = new Map<string, any>();
    const key = (lease: any) => `${lease.tenantId}|${lease.roomId}|${lease.memberId}|${lease.instanceId}`;
    const presenceStore = {
      reaperToleranceMs: 60_000,
      async renewLease(input: any) { const lease = { ...input, expiresAtMs: Date.now() + input.leaseTtlMs }; leases.set(key(lease), lease); return lease; },
      async removeInstanceMembership(input: any) { leases.delete(key(input)); },
      async listRoomMembers(tenantId: string, roomId: string) { return [...leases.values()].filter(value => value.tenantId === tenantId && value.roomId === roomId); },
    };
    const subscriptions = new Map<string, Set<(envelope: any) => void | Promise<void>>>();
    const broadcastTransport = {
      limits: { maxEnvelopeBytes: 4096, duplicateWindowMs: 10_000, maxRememberedMessageIds: 100 },
      async publish(envelope: any) { for (const callback of subscriptions.get(envelope.tenantId) ?? []) await callback(envelope); },
      async subscribe(tenantId: string, callback: (envelope: any) => void | Promise<void>) {
        let set = subscriptions.get(tenantId); if (!set) subscriptions.set(tenantId, set = new Set()); set.add(callback);
        return () => { set!.delete(callback); };
      },
    };
    const appA = new WssManager(), appB = new WssManager();
    for (const [manager, instanceId] of [[appA, "process-a"], [appB, "process-b"]] as const) {
      manager.configureSharedState({ instanceId, leaseTtlMs: 1_000, renewIntervalMs: 250, presenceStore, broadcastTransport });
      manager.setSharedTopicConfig("tenant", "room", { presence: true });
    }
    const makeSocket = () => ({ data: {}, sent: [] as any[], subscribe: () => true, unsubscribe: () => true, publish: () => 1, send(value: string) { this.sent.push(JSON.parse(value)); }, close: mock(() => {}) });
    const socketA = makeSocket(), socketB = makeSocket();
    const idA = appA.register(socketA as any), idB = appB.register(socketB as any);

    await appB.subscribeShared(idB, "tenant", "room");
    await appA.subscribeShared(idA, "tenant", "room");
    const remoteJoin = socketB.sent.find(frame => frame.type === "join" && frame.member.id === idA);
    expect(remoteJoin).toBeDefined();
    expect(remoteJoin.topic).toBe("room");
    expect(remoteJoin.member.instanceId).toBe("process-a");
    expect(remoteJoin.members.map((member: any) => member.id).sort()).toEqual([idA, idB].sort());
    expect(remoteJoin.members.find((member: any) => member.id === idA).nickname).toBe("");

    await appA.cleanupShared(idA);
    const remoteLeave = socketB.sent.find(frame => frame.type === "leave" && frame.member.id === idA);
    expect(remoteLeave).toBeDefined();
    expect(remoteLeave.topic).toBe("room");
    expect(remoteLeave.member.instanceId).toBe("process-a");
    expect(remoteLeave.members.map((member: any) => member.id)).toEqual([idB]);
    await appB.cleanupShared(idB);
  });

  it("isolates tenants, shares one listener per tenant, lists leases and removes exact membership", async () => {
    const manager = new WssManager();
    const leases = new Map<string, any>(); const listeners = new Map<string, (value: any) => void>();
    const channels: string[] = [];
    manager.configureSharedState({ instanceId: "instance-a", leaseTtlMs: 1_000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease(input) { const result = { ...input, expiresAtMs: Date.now() + input.leaseTtlMs }; leases.set(`${input.tenantId}|${input.roomId}|${input.memberId}|${input.instanceId}`, result); return result; }, async removeInstanceMembership(input) { leases.delete(`${input.tenantId}|${input.roomId}|${input.memberId}|${input.instanceId}`); }, async listRoomMembers(tenantId, roomId) { return [...leases.values()].filter(value => value.tenantId === tenantId && value.roomId === roomId); } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4_096, duplicateWindowMs: 10_000, maxRememberedMessageIds: 100 }, async publish() {}, async subscribe(tenantId, listener) { channels.push(tenantId); listeners.set(tenantId, listener); return () => { listeners.delete(tenantId); }; } },
    });
    const makeSocket = () => ({ data: {} as any, subscribed: [] as string[], sent: [] as string[], subscribe(topic: string) { this.subscribed.push(topic); return true; }, unsubscribe(topic: string) { this.subscribed = this.subscribed.filter(value => value !== topic); return true; }, publish: mock(() => 1), send(value: string) { this.sent.push(value); }, close: mock(() => {}) });
    const a = makeSocket(), b = makeSocket(); const aid = manager.register(a as any), bid = manager.register(b as any);
    await Promise.all([manager.subscribeShared(aid, "tenant-a", "room"), manager.subscribeShared(bid, "tenant-a", "room")]);
    await manager.subscribeShared(aid, "tenant-b", "room");
    expect(channels).toEqual(["tenant-a", "tenant-b"]);
    expect(a.subscribed[0]).not.toBe(a.subscribed[1]);
    expect((await manager.membersShared("tenant-a", "room")).map(value => value.instanceId)).toEqual(["instance-a", "instance-a"]);
    await listeners.get("tenant-a")!({ version: 1, messageId: "own-message", sourceInstanceId: "instance-a", tenantId: "tenant-a", payload: { topic: "room", frame: { ignored: true } } });
    expect(a.sent).toEqual([]); expect(b.sent).toEqual([]);
    await listeners.get("tenant-a")!({ version: 1, messageId: "remote-message", sourceInstanceId: "instance-b", tenantId: "tenant-a", payload: { topic: "room", frame: { remote: true } } });
    expect(a.sent).toEqual([JSON.stringify({ remote: true })]); expect(b.sent).toEqual([JSON.stringify({ remote: true })]);
    await manager.unsubscribeShared(aid, "tenant-a", "room");
    expect((await manager.membersShared("tenant-a", "room"))).toHaveLength(1);
    await manager.cleanup(aid); await manager.cleanup(bid);
  });

  it("publishes before local fan-out and does not echo locally after backend failure", async () => {
    const manager = new WssManager(); let fail = false; let envelope: any; const errors: SharedWssBackendError[] = [];
    manager.configureSharedState({ instanceId: "source", leaseTtlMs: 1_000, renewIntervalMs: 200,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease(input) { return { ...input, expiresAtMs: Date.now() + 1_000 }; }, async removeInstanceMembership() {}, async listRoomMembers() { return []; } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4_096, duplicateWindowMs: 10_000, maxRememberedMessageIds: 10 }, async publish(value) { if (fail) throw Error("redis://user:password@host/offline"); envelope = value; }, async subscribe(_tenant, listener) { (manager as any).listener = listener; return () => {}; } },
      onError(error) { errors.push(error); },
    });
    const socket = { data: {}, subscribe: () => true, unsubscribe: () => true, publish: mock(() => 1), send: mock(() => 1) };
    const id = manager.register(socket as any); manager.setSharedTopicConfig("tenant", "room", {}); await manager.subscribeShared(id, "tenant", "room");
    const result = await manager.broadcastShared(socket as any, "tenant", ["room"], { ok: true });
    expect(result.transport).toBe("accepted"); expect(socket.publish).toHaveBeenCalledTimes(1); expect(envelope.payload.topic).toBe("room");
    fail = true; socket.publish.mockClear();
    const rejection = manager.broadcastShared(socket as any, "tenant", ["room"], { lost: true });
    await expect(rejection).rejects.toBeInstanceOf(SharedWssBackendError);
    await expect(rejection).rejects.toThrow("Shared WSS broadcast failed");
    expect(errors.at(-1)?.message).not.toContain("password"); expect(errors.at(-1)?.message).not.toContain("redis://");
    expect(socket.publish).not.toHaveBeenCalled();
    await manager.cleanup(id);
  });

  it("closes and rolls back local membership when shared presence setup fails", async () => {
    const manager = new WssManager(); const socket = { data: {}, subscribed: [] as string[], subscribe(topic: string) { this.subscribed.push(topic); return true; }, unsubscribe(topic: string) { this.subscribed = this.subscribed.filter(value => value !== topic); return true; }, publish: () => 1, send: () => 1, close: mock(() => {}) };
    let transportClosed = false; const errors: SharedWssBackendError[] = [];
    manager.configureSharedState({ leaseTtlMs: 1_000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease() { throw new Error("redis://user:password@host/presence unavailable"); }, async removeInstanceMembership() {}, async listRoomMembers() { return []; } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4096, duplicateWindowMs: 1000, maxRememberedMessageIds: 10 }, async publish() {}, async subscribe() { return () => { transportClosed = true; }; } },
      onError(error) { errors.push(error); },
    });
    const id = manager.register(socket as any);
    const failure = manager.subscribeShared(id, "tenant", "room");
    await expect(failure).rejects.toBeInstanceOf(SharedWssBackendError);
    await expect(failure).rejects.toThrow("Shared WSS subscribe failed");
    expect(errors).toHaveLength(1); expect(errors[0]?.message).not.toContain("password"); expect(errors[0]?.message).not.toContain("redis://");
    expect(socket.subscribed).toEqual([]); expect(socket.close).toHaveBeenCalledWith(1011, "Shared state unavailable"); expect(transportClosed).toBe(true);
    await manager.cleanup(id);
  });

  it("rejects outbound topic and envelope oversize frames and drops inbound oversize envelopes", async () => {
    const manager = new WssManager(); const received: any[] = []; let publishes = 0;
    manager.configureSharedState({ instanceId: "bounded", leaseTtlMs: 1_000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease(input) { return { ...input, expiresAtMs: Date.now() + 1_000 }; }, async removeInstanceMembership() {}, async listRoomMembers() { return []; } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 180, duplicateWindowMs: 1000, maxRememberedMessageIds: 10 }, async publish() { publishes++; }, async subscribe(_tenant, listener) { received.push(listener); return () => {}; } },
    });
    const socket = { data: {}, sent: [] as string[], subscribe: () => true, unsubscribe: () => true, publish: mock(() => 1), send(value: string) { this.sent.push(value); } };
    const id = manager.register(socket as any);
    manager.setSharedTopicConfig("tenant", "topic-limit", { maxPayloadSize: 8 });
    manager.setSharedTopicConfig("tenant", "envelope-limit", { maxPayloadSize: 256 });
    await manager.subscribeShared(id, "tenant", "topic-limit");
    await manager.subscribeShared(id, "tenant", "envelope-limit");
    socket.publish.mockClear();

    const topicResult = await manager.broadcastShared(socket as any, "tenant", ["topic-limit"], "123456789");
    expect(topicResult.local).toEqual([{ topic: "topic-limit", status: "oversize" }]);
    expect(publishes).toBe(0); expect(socket.publish).not.toHaveBeenCalled();

    const envelopeResult = await manager.broadcastShared(socket as any, "tenant", ["envelope-limit"], "x".repeat(100));
    expect(envelopeResult.local).toEqual([{ topic: "envelope-limit", status: "oversize" }]);
    expect(publishes).toBe(0); expect(socket.publish).not.toHaveBeenCalled();

    await received[0]({ version: 1, messageId: "oversize", sourceInstanceId: "remote", tenantId: "tenant", payload: { topic: "envelope-limit", frame: "y".repeat(256) } });
    expect(socket.sent).toEqual([]);
    await manager.cleanup(id);
  });

  it("closes and removes only the lease whose renewal failed", async () => {
    const manager = new WssManager(); const leases = new Map<string, any>(); const failRooms = new Set<string>();
    const key = (input: any) => `${input.tenantId}|${input.roomId}|${input.memberId}|${input.instanceId}`;
    const errors: SharedWssBackendError[] = [];
    manager.configureSharedState({ instanceId: "renewal-process", leaseTtlMs: 1_000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease(input) { if (failRooms.has(input.roomId)) throw new Error("redis://secret:password@host/renew failed"); const lease = { ...input, expiresAtMs: Date.now() + 1_000 }; leases.set(key(input), lease); return lease; }, async removeInstanceMembership(input) { leases.delete(key(input)); }, async listRoomMembers(tenantId, roomId) { return [...leases.values()].filter(value => value.tenantId === tenantId && value.roomId === roomId); } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4096, duplicateWindowMs: 1000, maxRememberedMessageIds: 10 }, async publish() {}, async subscribe() { return () => {}; } },
      onError(error) { errors.push(error); },
    });
    const makeSocket = () => ({ data: {}, subscribe: () => true, unsubscribe: () => true, publish: () => 1, send: () => 1, close: mock(() => {}) });
    const affected = makeSocket(), unrelated = makeSocket(); const affectedId = manager.register(affected as any), unrelatedId = manager.register(unrelated as any);
    await manager.subscribeShared(affectedId, "tenant", "room-a"); await manager.subscribeShared(unrelatedId, "tenant", "room-b");
    failRooms.add("room-a");
    await (manager as any).renewSharedLeases();
    await Bun.sleep(0);
    expect(affected.close).toHaveBeenCalledWith(1011, "Shared presence unavailable");
    expect(await manager.membersShared("tenant", "room-a")).toEqual([]);
    expect((await manager.membersShared("tenant", "room-b")).map(member => member.memberId)).toEqual([unrelatedId]);
    expect(unrelated.close).not.toHaveBeenCalled();
    expect(errors.some(error => error.operation === "renew" && !error.message.includes("password") && !error.message.includes("redis://"))).toBe(true);
    await manager.cleanup(affectedId); await manager.cleanup(unrelatedId);
  });

  it("serializes a delayed renewal before exact unsubscribe removal", async () => {
    const manager = new WssManager(); const leases = new Map<string, any>();
    const key = (input: any) => `${input.tenantId}|${input.roomId}|${input.memberId}|${input.instanceId}`;
    let renewCount = 0; let signalRenewal!: () => void; let finishRenewal!: () => void;
    const renewalStarted = new Promise<void>(resolve => { signalRenewal = resolve; });
    const renewalGate = new Promise<void>(resolve => { finishRenewal = resolve; });
    let removals = 0;
    manager.configureSharedState({ instanceId: "race-process", leaseTtlMs: 1_000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease(input) { renewCount++; if (renewCount === 2) { signalRenewal(); await renewalGate; } const lease = { ...input, expiresAtMs: Date.now() + 1_000 }; leases.set(key(input), lease); return lease; }, async removeInstanceMembership(input) { removals++; leases.delete(key(input)); }, async listRoomMembers(tenantId, roomId) { return [...leases.values()].filter(value => value.tenantId === tenantId && value.roomId === roomId); } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4096, duplicateWindowMs: 1000, maxRememberedMessageIds: 10 }, async publish() {}, async subscribe() { return () => {}; } },
    });
    const socket = { data: {}, subscribe: () => true, unsubscribe: () => true, publish: () => 1, send: () => 1 };
    const id = manager.register(socket as any);
    await manager.subscribeShared(id, "tenant", "room");
    const renewal = (manager as any).renewSharedLeases() as Promise<void>;
    await renewalStarted;
    const removal = manager.unsubscribeShared(id, "tenant", "room");
    await Bun.sleep(0);
    expect(removals).toBe(0);
    finishRenewal();
    await Promise.all([renewal, removal]);
    expect(removals).toBe(1);
    expect(await manager.membersShared("tenant", "room")).toEqual([]);
    await manager.cleanup(id);
  });

  it("makes repeated unsubscribe and cleanup idempotent", async () => {
    const manager = new WssManager(); let transportCloses = 0;
    manager.configureSharedState({ instanceId: "cleanup", leaseTtlMs: 1_000, renewIntervalMs: 250,
      presenceStore: { reaperToleranceMs: 60_000, async renewLease(input) { return { ...input, expiresAtMs: Date.now() + 1_000 }; }, async removeInstanceMembership() {}, async listRoomMembers() { return []; } },
      broadcastTransport: { limits: { maxEnvelopeBytes: 4096, duplicateWindowMs: 1000, maxRememberedMessageIds: 10 }, async publish() {}, async subscribe() { return () => { transportCloses++; }; } },
    });
    const socket = { data: {}, subscribed: new Set<string>(), subscribe(topic: string) { this.subscribed.add(topic); return true; }, unsubscribe(topic: string) { this.subscribed.delete(topic); return true; }, publish: () => 1, send: () => 1 };
    const id = manager.register(socket as any);
    await manager.subscribeShared(id, "tenant", "room");
    await manager.unsubscribeShared(id, "tenant", "room");
    await manager.unsubscribeShared(id, "tenant", "room");
    await manager.cleanup(id); await manager.cleanup(id);
    expect(transportCloses).toBe(1); expect(socket.subscribed.size).toBe(0); expect(manager.members("rossa:shared:6:tenant4:room")).toEqual([]);
  });

  it("keeps legacy local cleanup and unregister synchronous", () => {
    const manager = new WssManager();
    const socket = { data: {}, subscribed: new Set<string>(), subscribe(topic: string) { this.subscribed.add(topic); return true; }, unsubscribe(topic: string) { this.subscribed.delete(topic); return true; }, publish: () => 1, send: () => 1 };
    const id = manager.register(socket as any); manager.subscribe(id, "local-room");
    const cleanupResult = manager.cleanup(id);
    expect(cleanupResult).toBeUndefined(); expect(manager.members("local-room")).toEqual([]); expect(socket.subscribed.size).toBe(0);
    const second = { data: {}, subscribed: new Set<string>(), subscribe(topic: string) { this.subscribed.add(topic); return true; }, unsubscribe(topic: string) { this.subscribed.delete(topic); return true; }, publish: () => 1, send: () => 1 };
    const secondId = manager.register(second as any); manager.subscribe(secondId, "local-room");
    const unregisterResult = manager.unregister(secondId);
    expect(unregisterResult).toBeUndefined(); expect(manager.members("local-room")).toEqual([]); expect(second.subscribed.size).toBe(0);

    const topic = `legacy-submanager-${crypto.randomUUID()}`;
    const third = { data: {}, subscribed: new Set<string>(), subscribe(value: string) { this.subscribed.add(value); return true; }, unsubscribe(value: string) { this.subscribed.delete(value); return true; }, publish: () => 1, send: () => 1 };
    const facade = new subManager(third as any); facade.subscribe(topic);
    const facadeCleanup = facade.cleanup();
    expect(facadeCleanup).toBeUndefined(); expect(WSSMAN.members(topic)).toEqual([]); expect(third.subscribed.size).toBe(0);
  });
});

const redisUrl = process.env.REDIS_URL;
const children: ReturnType<typeof Bun.spawn>[] = [];
const sockets: WebSocket[] = [];

async function readLine(reader: ReadableStreamDefaultReader<Uint8Array>, timeoutMs = 10_000): Promise<string> {
  const decoder = new TextDecoder(); let buffer = "";
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    const next = await Promise.race([reader.read(), Bun.sleep(remaining).then(() => null)]);
    if (!next) throw new Error("timed out waiting for shared WSS process");
    if (next.done) throw new Error(`child exited before ready: ${buffer}`);
    buffer += decoder.decode(next.value, { stream: true });
    const newline = buffer.indexOf("\n");
    if (newline >= 0) return buffer.slice(0, newline);
  }
  throw new Error("timed out waiting for shared WSS process");
}

async function waitUntil(fn: () => Promise<boolean>, timeoutMs = 8_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) { if (await fn()) return; await Bun.sleep(100); }
  throw new Error("condition did not become true before timeout");
}

afterAll(async () => {
  for (const socket of sockets) try { socket.close(); } catch {}
  for (const child of children) { child.kill(); await child.exited; }
});

describe.skipIf(!redisUrl)("shared WSS over Redis", () => {
  it("exchanges frames and presence between independently launched processes", async () => {
    const tenant = `tenant-${crypto.randomUUID()}`;
    const room = `room-${crypto.randomUUID()}`;
    const launch = () => {
      const child = Bun.spawn(["bun", "run", "test/fixtures/redis-shared-wss-process.ts", redisUrl!, tenant, room], {
        stdout: "pipe", stderr: "inherit",
      });
      children.push(child);
      return child.stdout.getReader();
    };
    const [readerA, readerB] = [launch(), launch()];
    const readyA = JSON.parse(await readLine(readerA)) as { url: string; instanceId: string; pid: number };
    const readyB = JSON.parse(await readLine(readerB)) as { url: string; instanceId: string; pid: number };
    expect(children[0]!.exitCode).toBe(null);
    expect(children[1]!.exitCode).toBe(null);
    expect(readyA.pid).toBe(children[0]!.pid);
    expect(readyB.pid).toBe(children[1]!.pid);
    expect(readyA.pid).not.toBe(readyB.pid);
    expect(readyA.instanceId).not.toBe(readyB.instanceId);
    console.log(`Redis WSS process workers: pid ${readyA.pid} (${readyA.instanceId}), pid ${readyB.pid} (${readyB.instanceId})`);
    const a = new WebSocket(readyA.url); const b = new WebSocket(readyB.url); sockets.push(a, b);
    await Promise.all([new Promise<void>((resolve, reject) => { a.onopen = () => resolve(); a.onerror = () => reject(new Error("socket A failed")); }), new Promise<void>((resolve, reject) => { b.onopen = () => resolve(); b.onerror = () => reject(new Error("socket B failed")); })]);

    // WebSocket `open` does not mean the async controller hook has finished
    // establishing Redis presence and broadcast subscriptions. Wait for both
    // independent instances to appear in the authoritative shared roster
    // before sending the first cross-process frame.
    const requestRoster = (socket: WebSocket): Promise<string[]> => new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.onmessage = null;
        reject(new Error("presence roster response timed out"));
      }, 3_000);
      socket.onmessage = event => {
        clearTimeout(timer);
        socket.onmessage = null;
        try {
          const response = JSON.parse(String(event.data)) as { instances: string[] };
          resolve(response.instances);
        } catch (error) { reject(error); }
      };
      socket.send(JSON.stringify({ type: "list" }));
    });
    const subscriptionDeadline = Date.now() + 10_000;
    let readyInstances: string[] = [];
    while (Date.now() < subscriptionDeadline) {
      readyInstances = await requestRoster(a);
      if (readyInstances.includes(readyA.instanceId) && readyInstances.includes(readyB.instanceId)) break;
      await Bun.sleep(50);
    }
    expect(readyInstances.sort()).toEqual([readyA.instanceId, readyB.instanceId].sort());

    const snapshot = new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("shared snapshot timed out")), 3_000);
      a.onmessage = event => { clearTimeout(timer); a.onmessage = null; resolve(JSON.parse(String(event.data))); };
    });
    a.send(JSON.stringify({ type: "rossa:members:request", topic: room, tenantId: tenant }));
    const snapshotFrame = await snapshot;
    expect(snapshotFrame.type).toBe("rossa:members:snapshot");
    expect(snapshotFrame.topic).toBe(room);
    expect(snapshotFrame.tenantId).toBe(tenant);
    expect(snapshotFrame.members.map((member: { instanceId: string }) => member.instanceId).sort()).toEqual([readyA.instanceId, readyB.instanceId].sort());

    const delivered = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("cross-process frame timed out")), 5_000);
      b.onmessage = event => { clearTimeout(timer); resolve(String(event.data)); };
    });
    a.send(JSON.stringify({ type: "broadcast", frame: { crossProcess: true } }));
    expect(JSON.parse(await delivered)).toEqual({ crossProcess: true });

    // Child processes expose their authoritative shared roster over the same
    // WSS connection used for live cross-process delivery.
    const roster = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("presence roster timed out")), 3_000);
      a.onmessage = event => { clearTimeout(timer); resolve(String(event.data)); };
    });
    a.send(JSON.stringify({ type: "list" }));
    const received = JSON.parse(await roster) as { instances: string[] };
    expect(received.instances.sort()).toEqual([readyA.instanceId, readyB.instanceId].sort());

    children[0]!.kill(); await children[0]!.exited;
    await waitUntil(async () => {
      const control = new WebSocket(readyB.url); sockets.push(control);
      await new Promise<void>(resolve => { control.onopen = () => resolve(); });
      const answer = new Promise<string>(resolve => { control.onmessage = event => resolve(String(event.data)); });
      control.send(JSON.stringify({ type: "list" }));
      const value = JSON.parse(await answer) as { instances: string[] };
      control.close();
      return value.instances.length > 0 && value.instances.every(instanceId => instanceId === readyB.instanceId);
    }, 10_000);
  }, 30_000);
});
