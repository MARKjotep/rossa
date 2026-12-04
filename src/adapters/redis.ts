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
import type {
  SessionStore,
  SessionStoreMutation,
  SessionStoreRecord,
} from "../auth/session/session-store";

const MAX_KEY_CODE_UNITS = 1_024;
const MAX_NAMESPACE_CODE_UNITS = 256;
const MAX_SESSION_ID_CODE_UNITS = 1_024;
const MAX_SESSION_RECORD_BYTES = 65_536;
const MAX_SESSION_JSON_DEPTH = 64;
const SAFE_EXPIRY_SKEW_MS = 60_000;
const SESSION_RECORD_VERSION = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const SESSION_VERSION_TOKEN = /^([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}):([\da-f]{40})$/i;

const SESSION_LOAD_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return false end
local ttl = redis.call('PTTL', KEYS[1])
if ttl == -2 then return false end
if ttl < 0 then return redis.error_reply('session record has no expiry') end
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
return { raw, now + ttl, redis.sha1hex(raw) }
`;

const SESSION_COMMIT_SCRIPT = `
local kind = ARGV[1]
local expected_version = ARGV[2]
local next_record = ARGV[3]
local ttl = tonumber(ARGV[4])
local expected_digest = ARGV[5]
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local max_safe_integer = 9007199254740991
if not ttl or ttl <= 0 or ttl > max_safe_integer - now then
  return redis.error_reply('session expiry exceeds the safe integer range')
end
local current = redis.call('GET', KEYS[1])
if kind == 'create' then
  if current then return 0 end
  redis.call('SET', KEYS[1], next_record, 'PX', ttl)
  return 1
end
if not current then return 0 end
local current_ttl = redis.call('PTTL', KEYS[1])
if current_ttl == 0 then return 0 end
if current_ttl < 0 then return redis.error_reply('session record has no expiry') end
if string.len(current) > 65536 then return redis.error_reply('session record exceeds size limit') end
local function has_duplicate_object_keys(raw)
  local containers = {}
  local in_string = false
  local escaped = false
  local string_start = 0
  for index = 1, string.len(raw) do
    local character = string.sub(raw, index, index)
    if in_string then
      if character == '\\\\' and not escaped then
        escaped = true
      elseif character == '"' and not escaped then
        in_string = false
        local container = containers[#containers]
        if container and container.kind == 'object' then
          local cursor = index + 1
          while cursor <= string.len(raw) and string.match(string.sub(raw, cursor, cursor), '%s') do
            cursor = cursor + 1
          end
          if string.sub(raw, cursor, cursor) == ':' then
            local ok_key, key = pcall(cjson.decode, string.sub(raw, string_start, index))
            if not ok_key or type(key) ~= 'string' or container.seen[key] then return true end
            container.seen[key] = true
          end
        end
        escaped = false
      else
        escaped = false
      end
    elseif character == '"' then
      in_string = true
      string_start = index
    elseif character == '{' then
      table.insert(containers, { kind = 'object', seen = {} })
    elseif character == '[' then
      table.insert(containers, { kind = 'array' })
    elseif character == '}' or character == ']' then
      table.remove(containers)
    end
  end
  return false
end
if has_duplicate_object_keys(current) then return redis.error_reply('session record contains duplicate object keys') end
local ok, decoded = pcall(cjson.decode, current)
if not ok or type(decoded) ~= 'table' or decoded['version'] ~= 1 or type(decoded['recordVersion']) ~= 'string' or type(decoded['data']) ~= 'table' then return redis.error_reply('malformed session record') end
if not string.match(decoded['recordVersion'], '^%x%x%x%x%x%x%x%x%-%x%x%x%x%-%x%x%x%x%-%x%x%x%x%-%x%x%x%x%x%x%x%x%x%x%x%x$') then return redis.error_reply('malformed session record') end
local root_data_kind = string.match(current, '^%s*{%s*"version"%s*:%s*1%s*,%s*"recordVersion"%s*:%s*"%x[%x%-]*"%s*,%s*"data"%s*:%s*(.)')
if root_data_kind ~= '{' then return redis.error_reply('session data must be a JSON object') end
local field_count = 0
for field, _ in pairs(decoded) do
  field_count = field_count + 1
  if field ~= 'version' and field ~= 'recordVersion' and field ~= 'data' then return redis.error_reply('malformed session record') end
end
if field_count ~= 3 then return redis.error_reply('malformed session record') end
if decoded['recordVersion'] ~= expected_version then return 0 end
if redis.sha1hex(current) ~= expected_digest then return redis.error_reply('session record changed without version update') end
local function valid_json(value, depth)
  if value == cjson.null then return true end
  local value_type = type(value)
  if value_type == 'string' or value_type == 'boolean' then return true end
  if value_type == 'number' then return value == value and value ~= math.huge and value ~= -math.huge end
  if value_type ~= 'table' or depth > 64 then return false end
  local has_numeric = false
  local has_string = false
  local count = 0
  local maximum = 0
  for key, child in pairs(value) do
    count = count + 1
    if type(key) == 'number' then
      if key < 1 or key % 1 ~= 0 then return false end
      has_numeric = true
      if key > maximum then maximum = key end
    elseif type(key) == 'string' then
      if key == '__proto__' or key == 'prototype' or key == 'constructor' then return false end
      has_string = true
    else
      return false
    end
    if has_numeric and has_string then return false end
    if not valid_json(child, depth + 1) then return false end
  end
  if has_numeric and maximum ~= count then return false end
  return true
end
for key, _ in pairs(decoded['data']) do
  if type(key) ~= 'string' then return redis.error_reply('session data must be a JSON object') end
end
if not valid_json(decoded['data'], 0) then return redis.error_reply('malformed session data') end
if kind == 'update' then
  redis.call('SET', KEYS[1], next_record, 'PX', ttl)
  return 1
end
if kind == 'revoke' then
  redis.call('DEL', KEYS[1])
  return 1
end
if kind == 'rotate' then
  if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
  redis.call('SET', KEYS[2], next_record, 'PX', ttl)
  redis.call('DEL', KEYS[1])
  return 1
end
return redis.error_reply('unknown session mutation')
`;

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

function validateSessionData(value: unknown): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new TypeError("session data must be a plain object");
  }
  validateBroadcastEnvelope({
    version: 1,
    messageId: "session",
    sourceInstanceId: "session-store",
    tenantId: "session",
    payload: value,
  }, { maxEnvelopeBytes: MAX_SESSION_RECORD_BYTES });
  const visit = (entry: unknown, depth: number): void => {
    if (depth > MAX_SESSION_JSON_DEPTH) {
      throw new RangeError(`session data nesting exceeds ${MAX_SESSION_JSON_DEPTH} levels`);
    }
    if (entry && typeof entry === "object") {
      for (const child of Array.isArray(entry) ? entry : Object.values(entry)) visit(child, depth + 1);
    }
  };
  visit(value, 0);
}

function assertNoDuplicateJsonKeys(raw: string): void {
  const containers: Array<{ kind: "object" | "array"; keys?: Set<string> }> = [];
  let inString = false;
  let escaped = false;
  let stringStart = -1;
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index]!;
    if (inString) {
      if (character === "\\" && !escaped) {
        escaped = true;
      } else if (character === '"' && !escaped) {
        inString = false;
        const container = containers.at(-1);
        if (container?.kind === "object") {
          let cursor = index + 1;
          while (cursor < raw.length && /\s/.test(raw[cursor]!)) cursor += 1;
          if (raw[cursor] === ":") {
            const key = JSON.parse(raw.slice(stringStart, index + 1)) as string;
            if (container.keys!.has(key)) throw new TypeError("Redis session JSON contains duplicate object keys");
            container.keys!.add(key);
          }
        }
        escaped = false;
      } else {
        escaped = false;
      }
    } else if (character === '"') {
      inString = true;
      stringStart = index;
    } else if (character === "{") {
      containers.push({ kind: "object", keys: new Set() });
    } else if (character === "[") {
      containers.push({ kind: "array" });
    } else if (character === "}" || character === "]") {
      containers.pop();
    }
  }
}

function assertSafeSessionTtl(ttlMs: unknown): asserts ttlMs is number {
  if (!Number.isSafeInteger(ttlMs) || (ttlMs as number) <= 0 ||
      (ttlMs as number) > Number.MAX_SAFE_INTEGER - Date.now() - SAFE_EXPIRY_SKEW_MS) {
    throw new RangeError('ttlMs must be positive and leave room for a safe absolute expiry');
  }
}

function validateSessionRecord<TData extends Record<string, any>>(
  raw: unknown,
  expiresAtValue: unknown,
  digestValue: unknown,
): SessionStoreRecord<TData> {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).byteLength > MAX_SESSION_RECORD_BYTES ||
      !Number.isSafeInteger(expiresAtValue) || (expiresAtValue as number) <= 0 ||
      typeof digestValue !== "string" || !/^[\da-f]{40}$/i.test(digestValue)) {
    throw new TypeError("Redis returned a malformed session record");
  }
  let value: unknown;
  try {
    assertNoDuplicateJsonKeys(raw);
    value = JSON.parse(raw);
  } catch {
    throw new TypeError("Redis returned malformed session JSON");
  }
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) {
    throw new TypeError("Redis returned a malformed session record");
  }
  const record = value as Record<string, unknown>;
  const fields = ["version", "recordVersion", "data"];
  if (Reflect.ownKeys(record).length !== fields.length || fields.some((field) => !Object.hasOwn(record, field)) ||
      record.version !== 1 || typeof record.recordVersion !== "string" || !SESSION_RECORD_VERSION.test(record.recordVersion)) {
    throw new TypeError("Redis returned an unknown or malformed session record");
  }
  validateSessionData(record.data);
  return {
    version: `${record.recordVersion}:${digestValue}`,
    data: JSON.parse(JSON.stringify(record.data)) as Partial<TData>,
    expiresAtMs: expiresAtValue as number,
  };
}

function sessionRecord(data: unknown): { recordVersion: string; serialized: string } {
  validateSessionData(data);
  const recordVersion = crypto.randomUUID();
  const serialized = JSON.stringify({ version: 1, recordVersion, data });
  if (new TextEncoder().encode(serialized).byteLength > MAX_SESSION_RECORD_BYTES) {
    throw new RangeError(`serialized session data exceeds ${MAX_SESSION_RECORD_BYTES} UTF-8 bytes`);
  }
  return { recordVersion, serialized };
}

function validateSessionRef(value: unknown, name: string): asserts value is { sid: string; version: string } {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${name} must be an object`);
  const object = value as Record<string, unknown>;
  if (Reflect.ownKeys(object).length !== 2 || !Object.hasOwn(object, "sid") || !Object.hasOwn(object, "version")) {
    throw new TypeError(`${name} must contain only sid and version`);
  }
  assertBoundedString(object.sid, "sid", MAX_SESSION_ID_CODE_UNITS);
  assertBoundedString(object.version, "version", MAX_SESSION_ID_CODE_UNITS);
  if (!SESSION_VERSION_TOKEN.test(object.version)) throw new TypeError(`${name}.version is not a Redis session version`);
}

function parseSessionVersion(version: string): [string, string] {
  const match = SESSION_VERSION_TOKEN.exec(version);
  if (!match) throw new TypeError("expected.version is not a Redis session version");
  return [match[1]!, match[2]!];
}

function validateSessionWrite<TData extends Record<string, any>>(
  value: unknown,
  name: string,
): asserts value is { sid: string; data: Partial<TData>; ttlMs: number } {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${name} must be an object`);
  const object = value as Record<string, unknown>;
  if (Reflect.ownKeys(object).length !== 3 || !["sid", "data", "ttlMs"].every((field) => Object.hasOwn(object, field))) {
    throw new TypeError(`${name} must contain only sid, data, and ttlMs`);
  }
  assertBoundedString(object.sid, "sid", MAX_SESSION_ID_CODE_UNITS);
  validateSessionData(object.data);
  assertSafeSessionTtl(object.ttlMs);
}

/** Create an atomic versioned session store over a connected Bun RedisClient. */
export function createRedisSessionStore<TData extends Record<string, any>>(
  client: RedisClient,
  namespace = "rossa:session",
): SessionStore<TData> {
  if (!(client instanceof RedisClient) || !client.connected) {
    throw new TypeError("createRedisSessionStore requires a connected Bun RedisClient");
  }
  assertBoundedString(namespace, "namespace", MAX_NAMESPACE_CODE_UNITS);
  const keyFor = (sid: string) => `rossa:session:${encodeCodeUnits(namespace)}:${encodeCodeUnits(sid)}`;
  return {
    async load(sid: string): Promise<SessionStoreRecord<TData> | undefined> {
      assertBoundedString(sid, "sid", MAX_SESSION_ID_CODE_UNITS);
      try {
        const response: unknown = await client.eval(SESSION_LOAD_SCRIPT, 1, keyFor(sid));
        if (response === false || response === null) return undefined;
        if (!Array.isArray(response) || response.length !== 3) throw new TypeError("Redis returned a malformed session load response");
        return validateSessionRecord<TData>(response[0], response[1], response[2]);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("session", { cause });
      }
    },
    async commit(command: SessionStoreMutation<TData>): Promise<"applied" | "conflict"> {
      if (command === null || typeof command !== "object" || Array.isArray(command)) throw new TypeError("session mutation must be an object");
      let kind: SessionStoreMutation<TData>["kind"];
      let expectedVersion = "";
      let expectedDigest = "";
      let primarySid: string;
      let nextSid = "";
      let data: unknown;
      let ttlMs = 1;
      if (command.kind === "create") {
        if (Reflect.ownKeys(command).length !== 2 || !Object.hasOwn(command, "next")) throw new TypeError("create mutation must contain only kind and next");
        validateSessionWrite<TData>(command.next, "next");
        ({ sid: primarySid, data, ttlMs } = command.next);
        kind = "create";
      } else if (command.kind === "update") {
        if (Reflect.ownKeys(command).length !== 4 || !["kind", "expected", "data", "ttlMs"].every((field) => Object.hasOwn(command, field))) throw new TypeError("update mutation is malformed");
        validateSessionRef(command.expected, "expected");
        assertBoundedString(command.expected.sid, "sid", MAX_SESSION_ID_CODE_UNITS);
        validateSessionData(command.data);
        assertSafeSessionTtl(command.ttlMs);
        primarySid = command.expected.sid; [expectedVersion, expectedDigest] = parseSessionVersion(command.expected.version);
        data = command.data; ttlMs = command.ttlMs; kind = "update";
      } else if (command.kind === "rotate") {
        if (Reflect.ownKeys(command).length !== 3 || !Object.hasOwn(command, "expected") || !Object.hasOwn(command, "next")) throw new TypeError("rotate mutation is malformed");
        validateSessionRef(command.expected, "expected"); validateSessionWrite<TData>(command.next, "next");
        primarySid = command.expected.sid; [expectedVersion, expectedDigest] = parseSessionVersion(command.expected.version);
        ({ sid: nextSid, data, ttlMs } = command.next); kind = "rotate";
      } else if (command.kind === "revoke") {
        if (Reflect.ownKeys(command).length !== 2 || !Object.hasOwn(command, "expected")) throw new TypeError("revoke mutation is malformed");
        validateSessionRef(command.expected, "expected");
        primarySid = command.expected.sid; [expectedVersion, expectedDigest] = parseSessionVersion(command.expected.version); kind = "revoke";
      } else {
        throw new TypeError("unknown session mutation kind");
      }
      const record = kind === "revoke" ? "" : sessionRecord(data).serialized;
      try {
        const response: unknown = await client.eval(SESSION_COMMIT_SCRIPT, 2,
          keyFor(primarySid), keyFor(nextSid || primarySid), kind, expectedVersion, record, ttlMs, expectedDigest);
        if (response === 1) return "applied";
        if (response === 0) return "conflict";
        throw new TypeError("Redis returned an invalid session commit result");
      } catch (cause) {
        throw new AdapterBackendUnavailableError("session", { cause });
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
