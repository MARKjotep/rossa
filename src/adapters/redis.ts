import { RedisClient } from "bun";
import { AdapterBackendUnavailableError, type AtomicRateLimitStore, type RateLimitDecision } from "./index";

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
