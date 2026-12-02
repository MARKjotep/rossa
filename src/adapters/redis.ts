import { RedisClient } from "bun";
import {
  AdapterBackendUnavailableError,
  validateBroadcastEnvelope,
  type AtomicRateLimitStore,
  type BroadcastEnvelope,
  type BroadcastTransport,
  type BroadcastTransportLimits,
  type PresenceLease,
  type PresenceLeaseInput,
  type PresenceMembership,
  type PresenceStore,
  type RateLimitDecision,
} from "./index";

const MAX_KEY_CODE_UNITS = 1_024;
const MAX_NAMESPACE_CODE_UNITS = 256;

/**
 * Redis performs the counter update and expiry creation in one script. The
 * backend clock and PTTL determine the returned absolute reset time.
 */
const CONSUME_SCRIPT = `
local now = redis.call('TIME')
local now_ms = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local limit = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local created = redis.call('SET', KEYS[1], '1', 'PX', window_ms, 'NX')
local count
if created then
  count = 1
else
  local raw_count = redis.call('GET', KEYS[1])
  if not string.match(raw_count, '^[1-9][0-9]*$') then
    return redis.error_reply('invalid rate limit counter')
  end
  count = tonumber(raw_count)
  if not count or count > 9007199254740991 then
    return redis.error_reply('invalid rate limit counter')
  end
end
local allowed = 0
if not created and count < limit then
  count = redis.call('INCR', KEYS[1])
  allowed = 1
elseif created then
  allowed = 1
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  return redis.error_reply('rate limit counter has no expiry')
end
local remaining = limit - count
if remaining < 0 then remaining = 0 end
return { allowed, remaining, now_ms + ttl }
`;

function encodeCodeUnits(value: string): string {
  let encoded = "";
  for (let index = 0; index < value.length; index += 1) {
    encoded += value.charCodeAt(index).toString(16).padStart(4, "0");
  }
  return encoded;
}

function assertBoundedString(value: unknown, name: string, maxCodeUnits: number): asserts value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > maxCodeUnits) {
    throw new TypeError(`${name} must be a non-empty string of at most ${maxCodeUnits} UTF-16 code units`);
  }
}

function parseDecision(response: unknown, limit: number): RateLimitDecision {
  if (!Array.isArray(response) || response.length !== 3) {
    throw new TypeError("Redis returned a malformed rate-limit response");
  }
  const [allowedValue, remaining, resetAtMs] = response;
  if ((allowedValue !== 0 && allowedValue !== 1) ||
      !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit ||
      !Number.isSafeInteger(resetAtMs) || resetAtMs < 0) {
    throw new TypeError("Redis returned invalid rate-limit decision values");
  }
  return { allowed: allowedValue === 1, remaining, resetAtMs };
}

/** Create an atomic fixed-window store over an already connected Bun RedisClient. */
export function createRedisRateLimitStore(
  client: RedisClient,
  namespace = "rossa:rate-limit",
): AtomicRateLimitStore {
  if (!(client instanceof RedisClient) || !client.connected) {
    throw new TypeError("createRedisRateLimitStore requires a connected Bun RedisClient");
  }
  assertBoundedString(namespace, "namespace", MAX_NAMESPACE_CODE_UNITS);
  const keyPrefix = `rossa:rate-limit:${encodeCodeUnits(namespace)}:`;

  return {
    async consume(key: string, limit: number, windowMs: number): Promise<RateLimitDecision> {
      assertBoundedString(key, "key", MAX_KEY_CODE_UNITS);
      if (!Number.isSafeInteger(limit) || limit <= 0) {
        throw new RangeError("limit must be a positive safe integer");
      }
      if (!Number.isSafeInteger(windowMs) || windowMs <= 0) {
        throw new RangeError("windowMs must be a positive safe integer");
      }

      const redisKey = `${keyPrefix}${encodeCodeUnits(key)}`;
      try {
        const response: unknown = await client.eval(CONSUME_SCRIPT, 1, redisKey, limit, windowMs);
        return parseDecision(response, limit);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("rate-limit", { cause });
      }
    },
  };
}

const MAX_PRESENCE_FIELD_CODE_UNITS = 512;
const MAX_ROOM_MEMBERS = 10_000;
const PRESENCE_REAPER_TOLERANCE_MS = 60_000;
const PRESENCE_INDEX_GRACE_MS = 1_000;
const MAX_LEASE_TTL_MS = PRESENCE_REAPER_TOLERANCE_MS - PRESENCE_INDEX_GRACE_MS;
const MAX_PRESENCE_RECORD_CODE_UNITS = 16_384;
const DEFAULT_BROADCAST_MAX_SUBSCRIPTIONS = 1_024;
const DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES = 65_536;
const DEFAULT_BROADCAST_MAX_ID_BYTES = 256;

function assertPresenceField(value: unknown, name: string): asserts value is string {
  assertBoundedString(value as string, name, MAX_PRESENCE_FIELD_CODE_UNITS);
}

function assertUtf8BoundedString(value: unknown, name: string, maxBytes: number): asserts value is string {
  if (typeof value !== "string" || value.length === 0 || new TextEncoder().encode(value).byteLength > maxBytes) {
    throw new TypeError(`${name} must be a non-empty string of at most ${maxBytes} UTF-8 bytes`);
  }
}

function encodeTuple(parts: readonly string[]): string {
  return parts.map(encodeCodeUnits).join(":");
}

function validateMembership(value: unknown): asserts value is PresenceMembership {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("membership must be a plain object");
  }
  const object = value as Record<string, unknown>;
  const prototype = Object.getPrototypeOf(object);
  const keys = Reflect.ownKeys(object);
  if ((prototype !== Object.prototype && prototype !== null) || keys.length !== 4 || ["tenantId", "roomId", "memberId", "instanceId"].some((key) =>
    !Object.prototype.hasOwnProperty.call(object, key))) {
    throw new TypeError("membership must contain exactly tenantId, roomId, memberId, and instanceId");
  }
  for (const key of ["tenantId", "roomId", "memberId", "instanceId"] as const) {
    assertPresenceField(object[key], key);
  }
}

function validateLeaseInput(value: unknown): asserts value is PresenceLeaseInput {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("lease input must be a plain object");
  }
  const object = value as Record<string, unknown>;
  const prototype = Object.getPrototypeOf(object);
  const fields = ["tenantId", "roomId", "memberId", "instanceId", "leaseTtlMs"];
  if ((prototype !== Object.prototype && prototype !== null) ||
      Reflect.ownKeys(object).length !== fields.length ||
      fields.some((field) => !Object.prototype.hasOwnProperty.call(object, field))) {
    throw new TypeError("lease input must contain exactly tenantId, roomId, memberId, instanceId, and leaseTtlMs");
  }
  validateMembership({
    tenantId: object.tenantId,
    roomId: object.roomId,
    memberId: object.memberId,
    instanceId: object.instanceId,
  });
}

const PRESENCE_RENEW_SCRIPT = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local ttl = tonumber(ARGV[2])
local max_members = tonumber(ARGV[3])
local members = redis.call('ZRANGE', KEYS[2], 0, -1, 'WITHSCORES')
for i = 2, #members, 2 do
  if tonumber(members[i]) <= now then redis.call('ZREM', KEYS[2], members[i - 1]) end
end
if not redis.call('ZSCORE', KEYS[2], ARGV[1]) and redis.call('ZCARD', KEYS[2]) >= max_members then
  return redis.error_reply('presence room membership limit exceeded')
end
local expiry = now + ttl
redis.call('SET', KEYS[1], ARGV[3 + 1], 'PX', ttl)
redis.call('ZADD', KEYS[2], expiry, ARGV[1])
local latest = redis.call('ZREVRANGE', KEYS[2], 0, 0, 'WITHSCORES')
if latest[2] then redis.call('PEXPIREAT', KEYS[2], tonumber(latest[2]) + tonumber(ARGV[5])) end
return { now, expiry }
`;

const PRESENCE_REMOVE_SCRIPT = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local members = redis.call('ZRANGE', KEYS[2], 0, -1, 'WITHSCORES')
for i = 2, #members, 2 do
  if tonumber(members[i]) <= now then redis.call('ZREM', KEYS[2], members[i - 1]) end
end
local removed = redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[2], ARGV[1])
local latest = redis.call('ZREVRANGE', KEYS[2], 0, 0, 'WITHSCORES')
if latest[2] then
  redis.call('PEXPIREAT', KEYS[2], tonumber(latest[2]) + tonumber(ARGV[2]))
else
  redis.call('DEL', KEYS[2])
end
return removed
`;

const PRESENCE_LIST_SCRIPT = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local items = redis.call('ZRANGE', KEYS[1], 0, -1, 'WITHSCORES')
if #items > 20000 then return redis.error_reply('presence room membership limit exceeded') end
local result = { now }
for i = 1, #items, 2 do
  local tuple = items[i]
  local expiry = tonumber(items[i + 1])
  if not expiry then return redis.error_reply('invalid presence index score') end
  if expiry <= now then
    redis.call('ZREM', KEYS[1], tuple)
  else
    local raw = redis.call('GET', ARGV[1] .. tuple)
    if raw then
      table.insert(result, tuple)
      table.insert(result, raw)
      table.insert(result, expiry)
    else
      redis.call('ZREM', KEYS[1], tuple)
    end
  end
end
local latest = redis.call('ZREVRANGE', KEYS[1], 0, 0, 'WITHSCORES')
if latest[2] then
  redis.call('PEXPIREAT', KEYS[1], tonumber(latest[2]) + tonumber(ARGV[2]))
else
  redis.call('DEL', KEYS[1])
end
return result
`;

function parsePresenceRecord(raw: unknown, tuple: string, expiryValue: unknown): PresenceLease {
  if (typeof raw !== "string" || raw.length > MAX_PRESENCE_RECORD_CODE_UNITS || !Number.isSafeInteger(expiryValue) || (expiryValue as number) <= 0) {
    throw new TypeError("Redis returned a malformed presence record");
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new TypeError("Redis returned malformed presence JSON"); }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("Redis returned a malformed presence record");
  }
  const record = parsed as Record<string, unknown>;
  const fields = ["version", "tenantId", "roomId", "memberId", "instanceId"];
  if (Reflect.ownKeys(record).length !== fields.length || fields.some((field) => !Object.hasOwn(record, field)) ||
      record.version !== 1) {
    throw new TypeError("Redis returned an unknown or malformed presence record");
  }
  const membership = {
    tenantId: record.tenantId,
    roomId: record.roomId,
    memberId: record.memberId,
    instanceId: record.instanceId,
  };
  validateMembership(membership);
  if (encodeTuple([membership.tenantId, membership.roomId, membership.memberId, membership.instanceId]) !== tuple) {
    throw new TypeError("Redis presence record does not match its index key");
  }
  return { ...membership, expiresAtMs: expiryValue as number };
}

/** Create a tenant/room presence lease store over a connected Bun RedisClient. */
export function createRedisPresenceStore(
  client: RedisClient,
  namespace = "rossa:presence",
): PresenceStore {
  if (!(client instanceof RedisClient) || !client.connected) {
    throw new TypeError("createRedisPresenceStore requires a connected Bun RedisClient");
  }
  assertBoundedString(namespace, "namespace", MAX_NAMESPACE_CODE_UNITS);
  const prefix = `rossa:presence:${encodeCodeUnits(namespace)}:`;
  const store: PresenceStore = {
    reaperToleranceMs: PRESENCE_REAPER_TOLERANCE_MS,
    async renewLease(input: PresenceLeaseInput): Promise<PresenceLease> {
      validateLeaseInput(input);
      if (!Number.isSafeInteger(input.leaseTtlMs) || input.leaseTtlMs <= 0 || input.leaseTtlMs > MAX_LEASE_TTL_MS) {
        throw new RangeError(`leaseTtlMs must be a positive safe integer no greater than ${MAX_LEASE_TTL_MS}`);
      }
      const tuple = encodeTuple([input.tenantId, input.roomId, input.memberId, input.instanceId]);
      const room = encodeTuple([input.tenantId, input.roomId]);
      const record = JSON.stringify({ version: 1, tenantId: input.tenantId, roomId: input.roomId, memberId: input.memberId, instanceId: input.instanceId });
      try {
        const response: unknown = await client.eval(PRESENCE_RENEW_SCRIPT, 2,
          `${prefix}lease:${tuple}`, `${prefix}room:${room}`, tuple, input.leaseTtlMs, MAX_ROOM_MEMBERS, record,
          PRESENCE_INDEX_GRACE_MS);
        if (!Array.isArray(response) || response.length !== 2 || !Number.isSafeInteger(response[0]) ||
            !Number.isSafeInteger(response[1]) || (response[1] as number) <= (response[0] as number)) {
          throw new TypeError("Redis returned a malformed presence renewal response");
        }
        return { tenantId: input.tenantId, roomId: input.roomId, memberId: input.memberId,
          instanceId: input.instanceId, expiresAtMs: response[1] as number };
      } catch (cause) {
        throw new AdapterBackendUnavailableError("presence", { cause });
      }
    },
    async removeInstanceMembership(membership: PresenceMembership): Promise<void> {
      validateMembership(membership);
      const tuple = encodeTuple([membership.tenantId, membership.roomId, membership.memberId, membership.instanceId]);
      const room = encodeTuple([membership.tenantId, membership.roomId]);
      try {
        await client.eval(PRESENCE_REMOVE_SCRIPT, 2,
          `${prefix}lease:${tuple}`, `${prefix}room:${room}`, tuple, PRESENCE_INDEX_GRACE_MS);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("presence", { cause });
      }
    },
    async listRoomMembers(tenantId: string, roomId: string): Promise<readonly PresenceLease[]> {
      assertPresenceField(tenantId, "tenantId");
      assertPresenceField(roomId, "roomId");
      const room = encodeTuple([tenantId, roomId]);
      try {
        const response: unknown = await client.eval(PRESENCE_LIST_SCRIPT, 1, `${prefix}room:${room}`, `${prefix}lease:`,
          PRESENCE_INDEX_GRACE_MS);
        if (!Array.isArray(response) || response.length < 1 || (response.length - 1) % 3 !== 0 || !Number.isSafeInteger(response[0])) {
          throw new TypeError("Redis returned a malformed presence listing");
        }
        const output: PresenceLease[] = [];
        for (let index = 1; index < response.length; index += 3) {
          if (typeof response[index] !== "string" || typeof response[index + 1] !== "string") {
            throw new TypeError("Redis returned malformed presence index data");
          }
          const lease = parsePresenceRecord(response[index + 1], response[index], response[index + 2]);
          if (lease.tenantId !== tenantId || lease.roomId !== roomId) {
            throw new TypeError("Redis returned presence for a different room");
          }
          output.push(lease);
        }
        return output;
      } catch (cause) {
        throw new AdapterBackendUnavailableError("presence", { cause });
      }
    },
  };
  return store;
}

export interface RedisBroadcastTransportOptions extends Partial<BroadcastTransportLimits> {
  readonly maxIdBytes?: number;
  readonly maxSubscriptions?: number;
}

/**
 * Create a best-effort Redis Pub/Sub transport. The subscriber must be a
 * separate connected Bun RedisClient from the publisher because subscribe()
 * places its client in subscriber mode. Both clients remain caller-owned.
 */
export function createRedisBroadcastTransport(
  publisher: RedisClient,
  subscriber: RedisClient,
  options: RedisBroadcastTransportOptions = {},
): BroadcastTransport {
  if (!(publisher instanceof RedisClient) || !publisher.connected ||
      !(subscriber instanceof RedisClient) || !subscriber.connected || publisher === subscriber) {
    throw new TypeError("createRedisBroadcastTransport requires distinct connected publisher and subscriber RedisClient instances");
  }
  const limits = {
    maxEnvelopeBytes: options.maxEnvelopeBytes ?? DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES,
    duplicateWindowMs: options.duplicateWindowMs ?? 30_000,
    maxRememberedMessageIds: options.maxRememberedMessageIds ?? 4_096,
  };
  const maxIdBytes = options.maxIdBytes ?? DEFAULT_BROADCAST_MAX_ID_BYTES;
  const maxSubscriptions = options.maxSubscriptions ?? DEFAULT_BROADCAST_MAX_SUBSCRIPTIONS;
  for (const [name, value] of Object.entries({ ...limits, maxIdBytes, maxSubscriptions })) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError(`${name} must be a positive safe integer`);
  }
  if (maxSubscriptions > 10_000 || limits.maxRememberedMessageIds > 100_000) {
    throw new RangeError("broadcast subscription and duplicate bounds are too large");
  }
  if (limits.maxEnvelopeBytes > 1_048_576 || maxIdBytes > 4_096 || limits.duplicateWindowMs > 86_400_000) {
    throw new RangeError("broadcast byte and time bounds are too large");
  }
  const subscriptions = new Map<string, { listener: (message: string, channel: string) => void; active: boolean }>();
  let serial = Promise.resolve();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = serial.then(operation, operation);
    serial = next.then(() => undefined, () => undefined);
    return next;
  };
  const channelFor = (tenantId: string) => `rossa:broadcast:${encodeCodeUnits(tenantId)}`;
  return {
    limits,
    async publish(envelope: BroadcastEnvelope): Promise<void> {
      const validated = validateBroadcastEnvelope(envelope, { maxEnvelopeBytes: limits.maxEnvelopeBytes, maxIdBytes });
      const message = JSON.stringify(validated);
      try { await publisher.publish(channelFor(validated.tenantId), message); }
      catch (cause) { throw new AdapterBackendUnavailableError("broadcast", { cause }); }
    },
    async subscribe(tenantId, onEnvelope) {
      assertUtf8BoundedString(tenantId, "tenantId", maxIdBytes);
      if (typeof onEnvelope !== "function") throw new TypeError("onEnvelope must be a function");
      if (subscriptions.size >= maxSubscriptions) throw new RangeError("broadcast subscription limit exceeded");
      const channel = channelFor(tenantId);
      const seen = new Map<string, number>();
      let active = true;
      const listener = (message: string, receivedChannel: string) => {
        if (!active || receivedChannel !== channel) return;
        try {
          if (typeof message !== "string" || new TextEncoder().encode(message).byteLength > limits.maxEnvelopeBytes) return;
          const parsed: unknown = JSON.parse(message);
          const envelope = validateBroadcastEnvelope(parsed, { maxEnvelopeBytes: limits.maxEnvelopeBytes, maxIdBytes });
          if (envelope.tenantId !== tenantId) return;
          const now = Date.now();
          for (const [id, time] of seen) if (now - time >= limits.duplicateWindowMs) seen.delete(id);
          if (seen.has(envelope.messageId)) return;
          seen.set(envelope.messageId, now);
          while (seen.size > limits.maxRememberedMessageIds) seen.delete(seen.keys().next().value!);
          Promise.resolve(onEnvelope(envelope)).catch(() => undefined);
        } catch {
          // Malformed Redis messages are discarded and never reach application code.
        }
      };
      try {
        await enqueue(async () => {
          if (subscriptions.size >= maxSubscriptions) throw new RangeError("broadcast subscription limit exceeded");
          subscriptions.set(`${channel}:${crypto.randomUUID()}`, { listener, active: true });
          await subscriber.subscribe(channel, listener);
        });
      } catch (cause) {
        active = false;
        for (const [key, value] of subscriptions) if (value.listener === listener) subscriptions.delete(key);
        throw new AdapterBackendUnavailableError("broadcast", { cause });
      }
      let closed = false;
      return () => enqueue(async () => {
        if (closed) return;
        closed = true;
        active = false;
        const entry = [...subscriptions].find(([, value]) => value.listener === listener);
        if (!entry) return;
        subscriptions.delete(entry[0]);
        try { await subscriber.unsubscribe(channel, listener); }
        catch (cause) { throw new AdapterBackendUnavailableError("broadcast", { cause }); }
      });
    },
  };
}
