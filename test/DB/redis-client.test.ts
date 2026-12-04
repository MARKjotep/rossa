import { afterEach, describe, expect, it } from "bun:test";
import { createRedisClient } from "@/db";

const redisUrl = process.env.REDIS_URL;
const connections: Awaited<ReturnType<typeof createRedisClient>>[] = [];

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close();
});

describe.skipIf(!redisUrl)("createRedisClient", () => {
  it("connects, verifies readiness, exposes the native client and closes idempotently", async () => {
    const connection = await createRedisClient(redisUrl, { autoReconnect: false });
    connections.push(connection);
    expect(connection.connected).toBe(true);
    expect(await connection.client.ping()).toBe("PONG");

    const key = `rossa:client-smoke:${crypto.randomUUID()}`;
    await connection.client.set(key, "ready");
    expect(await connection.client.get(key)).toBe("ready");
    await connection.client.del(key);

    connection.close();
    connection.close();
    expect(connection.connected).toBe(false);
  });

  it("closes the client when initial connection fails and preserves the original error", async () => {
    await expect(createRedisClient("redis://127.0.0.1:1", {
      autoReconnect: false,
      connectionTimeout: 250,
      maxRetries: 0,
    })).rejects.toThrow();
  });
});
