import { afterEach, describe, expect, it } from "bun:test";
import { createRedisClient } from "../../src/db";
import {
  AdapterBackendUnavailableError,
  createRedisBroadcastTransport,
  createRedisPresenceStore,
} from "../../src/adapters";

const redisUrl = process.env.REDIS_URL;
const connections: Awaited<ReturnType<typeof createRedisClient>>[] = [];

async function connect() {
  const connection = await createRedisClient(redisUrl, { autoReconnect: false });
  connections.push(connection);
  return connection;
}

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close();
});
const encode = (value: string) => Array.from({ length: value.length }, (_, index) =>
  value.charCodeAt(index).toString(16).padStart(4, "0")).join("");

describe.skipIf(!redisUrl)("Redis presence and broadcast adapters", () => {
  it("shares leases across independent command clients and isolates full membership tuples", async () => {
    const [a, b] = await Promise.all([connect(), connect()]);
    const namespace = `presence-${crypto.randomUUID()}`;
    const first = createRedisPresenceStore(a.client, namespace);
    const second = createRedisPresenceStore(b.client, namespace);
    const tuple = { tenantId: "tenant:a", roomId: "room/1", memberId: "member", instanceId: "process-a" };
    const leaseA = await first.renewLease({ ...tuple, leaseTtlMs: 5_000 });
    const leaseB = await second.renewLease({ ...tuple, leaseTtlMs: 5_000 });
    expect(leaseA.expiresAtMs).toBeGreaterThan(Date.now());
    expect(leaseB.expiresAtMs).toBeGreaterThanOrEqual(leaseA.expiresAtMs - 5_000);
    await second.renewLease({ ...tuple, instanceId: "process-b", leaseTtlMs: 5_000 });
    await second.renewLease({ ...tuple, roomId: "room/2", leaseTtlMs: 5_000 });
    await second.renewLease({ ...tuple, tenantId: "tenant:b", leaseTtlMs: 5_000 });
    await second.renewLease({ tenantId: "tenant:🛰️", roomId: "room:é", memberId: "m/1", instanceId: "proc:a", leaseTtlMs: 5_000 });
    await expect(first.renewLease({ ...tuple, leaseTtlMs: 5_000, unexpected: true } as never)).rejects.toThrow(TypeError);

    expect(await first.listRoomMembers(tuple.tenantId, tuple.roomId)).toHaveLength(2);
    await first.removeInstanceMembership(tuple);
    expect((await second.listRoomMembers(tuple.tenantId, tuple.roomId)).map((lease) => lease.instanceId))
      .toEqual(["process-b"]);
    expect(await first.listRoomMembers(tuple.tenantId, "room/2")).toHaveLength(1);
    expect(await first.listRoomMembers("tenant:b", tuple.roomId)).toHaveLength(1);
    expect(await first.listRoomMembers("tenant:🛰️", "room:é")).toHaveLength(1);
  });

  it("expires leases, reaps stale index rows, and validates lease bounds", async () => {
    const connection = await connect();
    const namespace = `expiry-${crypto.randomUUID()}`;
    const store = createRedisPresenceStore(connection.client, namespace);
    const tuple = { tenantId: "tenant", roomId: "room", memberId: "member", instanceId: "instance" };
    const lease = await store.renewLease({ ...tuple, leaseTtlMs: 100 });
    expect(lease.expiresAtMs).toBeGreaterThan(Date.now());
    expect(store.reaperToleranceMs).toBeGreaterThan(0);
    const indexKey = `rossa:presence:${encode(namespace)}:room:${encode("tenant")}:${encode("room")}`;
    const indexTtl = await connection.client.pttl(indexKey);
    expect(indexTtl).toBeGreaterThan(0);
    expect(indexTtl).toBeGreaterThan(100);
    expect(indexTtl).toBeLessThanOrEqual(1_100);
    await expect(store.renewLease({ ...tuple, leaseTtlMs: 0 })).rejects.toThrow(RangeError);
    await expect(store.renewLease({ ...tuple, leaseTtlMs: store.reaperToleranceMs + 1 })).rejects.toThrow(RangeError);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await store.listRoomMembers("tenant", "room")).toEqual([]);
    expect(await connection.client.zcard(indexKey)).toBe(0);
  });

  it("bounds stale idle-room rows by the maximum lease duration", async () => {
    const connection = await connect();
    const namespace = `mixed-expiry-${crypto.randomUUID()}`;
    const store = createRedisPresenceStore(connection.client, namespace);
    const short = { tenantId: "tenant", roomId: "room", memberId: "short", instanceId: "process-a" };
    const long = { tenantId: "tenant", roomId: "room", memberId: "long", instanceId: "process-b" };
    await store.renewLease({ ...short, leaseTtlMs: 100 });
    await store.renewLease({ ...long, leaseTtlMs: 2_000 });
    const indexKey = `rossa:presence:${encode(namespace)}:room:${encode("tenant")}:${encode("room")}`;
    const indexTtl = await connection.client.pttl(indexKey);
    expect(indexTtl).toBeGreaterThan(0);
    expect(indexTtl).toBeLessThanOrEqual(3_000);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect((await store.listRoomMembers("tenant", "room")).map((lease) => lease.memberId)).toEqual(["long"]);
    expect(await connection.client.zcard(indexKey)).toBe(1);
  });

  it("fans out tenant messages across independent clients with bounded duplicate suppression", async () => {
    const [publisherConnection, subA, subB] = await Promise.all([connect(), connect(), connect()]);
    const transportA = createRedisBroadcastTransport(publisherConnection.client, subA.client, {
      maxRememberedMessageIds: 1,
      duplicateWindowMs: 60,
    });
    const transportB = createRedisBroadcastTransport(publisherConnection.client, subB.client, {
      maxRememberedMessageIds: 1,
      duplicateWindowMs: 60,
    });
    const receivedA: string[] = [];
    const receivedB: string[] = [];
    const stopA = await transportA.subscribe("tenant:a", (message) => { receivedA.push(message.messageId); });
    const stopB = await transportB.subscribe("tenant:a", (message) => { receivedB.push(message.messageId); });
    const make = (messageId: string, tenantId = "tenant:a") => ({
      version: 1 as const, messageId, sourceInstanceId: "process", tenantId, payload: { value: messageId },
    });
    await transportA.publish(make("first"));
    await transportA.publish(make("first"));
    await transportA.publish(make("other"));
    await transportA.publish(make("first")); // ID-count eviction permits it again.
    await transportA.publish(make("foreign", "tenant:b"));
    await new Promise((resolve) => setTimeout(resolve, 30));
    await new Promise((resolve) => setTimeout(resolve, 70));
    await transportA.publish(make("first")); // Time expiry permits it again.
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(receivedA).toEqual(["first", "other", "first", "first"]);
    expect(receivedB).toEqual(["first", "other", "first", "first"]);
    await stopA();
    await stopA();
    await stopB();
  });

  it("rejects malformed and oversized outgoing envelopes and drops malformed incoming data", async () => {
    const [pub, sub] = await Promise.all([connect(), connect()]);
    const transport = createRedisBroadcastTransport(pub.client, sub.client, { maxEnvelopeBytes: 128, maxIdBytes: 20 });
    await expect(transport.publish({ version: 2 } as never)).rejects.toThrow();
    await expect(transport.publish({ version: 1, messageId: "m".repeat(21), sourceInstanceId: "p", tenantId: "t", payload: null } as never)).rejects.toThrow();
    await expect(transport.publish({ version: 1, messageId: "m", sourceInstanceId: "p", tenantId: "t", payload: "x".repeat(200) } as never)).rejects.toThrow();
    const received: unknown[] = [];
    const stop = await transport.subscribe("tenant", (message) => { received.push(message); });
    const oneByteIds = createRedisBroadcastTransport(pub.client, sub.client, { maxIdBytes: 1 });
    await expect(oneByteIds.subscribe("é", () => {})).rejects.toThrow("UTF-8 bytes");
    await pub.client.publish(`rossa:broadcast:${encode("tenant")}`, JSON.stringify({ version: 9 }));
    await pub.client.publish(`rossa:broadcast:${encode("tenant")}`, "x".repeat(129));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(received).toEqual([]);
    await stop();
  });

  it("reports disconnected presence and broadcast backends with capability errors", async () => {
    const [presenceConnection, publisher, subscriber] = await Promise.all([connect(), connect(), connect()]);
    const store = createRedisPresenceStore(presenceConnection.client, `closed-${crypto.randomUUID()}`);
    const transport = createRedisBroadcastTransport(publisher.client, subscriber.client);
    presenceConnection.close();
    publisher.close();
    subscriber.close();
    await expect(store.listRoomMembers("tenant", "room")).rejects.toMatchObject({
      capability: "presence", name: "AdapterBackendUnavailableError",
    });
    await expect(transport.publish({ version: 1, messageId: "m", sourceInstanceId: "p", tenantId: "t", payload: null }))
      .rejects.toMatchObject({ capability: "broadcast", name: "AdapterBackendUnavailableError" });
    await expect(transport.subscribe("tenant", () => {})).rejects.toMatchObject({
      capability: "broadcast", name: "AdapterBackendUnavailableError",
    });
  });
});
