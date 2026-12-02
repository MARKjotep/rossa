import { RedisClient, type RedisOptions } from "bun";

/** Bun RedisClient options forwarded by createRedisClient(). */
export type RedisConnectionOptions = RedisOptions;

/** A connected native Bun Redis client with an idempotent close hook. */
export interface RedisConnection {
  readonly client: RedisClient;
  readonly connected: boolean;
  close(): void;
}

/**
 * Connect to Redis using Bun's native client, verify readiness with PING, and
 * return the client for direct commands or composition with adapter ports.
 *
 * When url is omitted, Bun uses VALKEY_URL, REDIS_URL, or its localhost
 * default. The URL and credentials are deliberately not copied to the result.
 */
export async function createRedisClient(
  url?: string,
  options?: RedisConnectionOptions,
): Promise<RedisConnection> {
  const client = new RedisClient(url, options);
  try {
    await client.connect();
    const pong = await client.ping();
    if (pong !== "PONG") {
      throw new Error("Redis did not return PONG during connection setup.");
    }
  } catch (error) {
    client.close();
    throw error;
  }

  let closed = false;
  return {
    client,
    get connected() {
      return client.connected;
    },
    close() {
      if (closed) return;
      closed = true;
      client.close();
    },
  };
}
