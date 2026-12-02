/** A JSON value that can be safely represented by the adapter wire format. */
export type AdapterJSONValue =
  | null
  | boolean
  | number
  | string
  | readonly AdapterJSONValue[]
  | { readonly [key: string]: AdapterJSONValue };

export type AdapterCapability = "rate-limit" | "session" | "presence" | "broadcast";

/** Signals that an explicitly configured backend could not perform an operation. */
export class AdapterBackendUnavailableError extends Error {
  constructor(readonly capability: AdapterCapability, options?: ErrorOptions) {
    super(`The ${capability} backend is unavailable`, options);
    this.name = "AdapterBackendUnavailableError";
  }
}

/** One atomic fixed-window rate decision returned by the configured store. */
export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  /** Absolute reset time in Unix milliseconds, according to backend time. */
  readonly resetAtMs: number;
}

/** Atomic per-key rate counter. TTL must be established by the same consume operation. */
export interface AtomicRateLimitStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitDecision>;
}

/** The complete membership identity; instanceId identifies one process lifetime. */
export interface PresenceMembership {
  readonly tenantId: string;
  readonly roomId: string;
  readonly memberId: string;
  readonly instanceId: string;
}

export interface PresenceLeaseInput extends PresenceMembership {
  /** Requested lease duration. The backend applies expiration atomically. */
  readonly leaseTtlMs: number;
}

export interface PresenceLease extends PresenceMembership {
  /** Expiration timestamp in Unix milliseconds, according to backend time. */
  readonly expiresAtMs: number;
}

/** Expiring tenant/room presence indexed by member and process-instance lease. */
export interface PresenceStore {
  /** Maximum declared delay after expiry before a stale lease can be reaped. */
  readonly reaperToleranceMs: number;
  renewLease(input: PresenceLeaseInput): Promise<PresenceLease>;
  /** Removes only this exact instance's membership. */
  removeInstanceMembership(membership: PresenceMembership): Promise<void>;
  /** Returns the currently live memberships for this tenant and room. */
  listRoomMembers(tenantId: string, roomId: string): Promise<readonly PresenceLease[]>;
}

export interface BroadcastEnvelope<TPayload extends AdapterJSONValue = AdapterJSONValue> {
  readonly version: 1;
  readonly messageId: string;
  readonly sourceInstanceId: string;
  readonly tenantId: string;
  readonly payload: TPayload;
}

export interface BroadcastTransportLimits {
  /** Maximum UTF-8 encoded size of an entire serialized envelope. */
  readonly maxEnvelopeBytes: number;
  /** Duplicate IDs are remembered only within this bounded time window. */
  readonly duplicateWindowMs: number;
  /** Maximum message IDs retained for duplicate suppression. */
  readonly maxRememberedMessageIds: number;
}

/** Best-effort live tenant-scoped fan-out; it does not provide durable replay or total order. */
export interface BroadcastTransport {
  readonly limits: BroadcastTransportLimits;
  publish(envelope: BroadcastEnvelope): Promise<void>;
  subscribe(
    tenantId: string,
    onEnvelope: (envelope: BroadcastEnvelope) => void | Promise<void>,
  ): Promise<() => void | Promise<void>>;
}

export const BROADCAST_ENVELOPE_VERSION = 1 as const;
export const DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES = 65_536;
export const DEFAULT_BROADCAST_MAX_ID_BYTES = 256;

export class InvalidBroadcastEnvelopeError extends TypeError {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBroadcastEnvelopeError";
  }
}

export interface BroadcastEnvelopeValidationOptions {
  readonly maxEnvelopeBytes?: number;
  readonly maxIdBytes?: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertJsonValue(value: unknown, seen: Set<object>, path: string): asserts value is AdapterJSONValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (Number.isFinite(value)) return;
    throw new InvalidBroadcastEnvelopeError(`${path} must contain only finite numbers`);
  }
  if (typeof value !== "object") {
    throw new InvalidBroadcastEnvelopeError(`${path} contains a value that is not JSON serializable`);
  }
  if (seen.has(value)) throw new InvalidBroadcastEnvelopeError(`${path} contains a circular reference`);
  seen.add(value);
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      throw new InvalidBroadcastEnvelopeError(`${path} arrays must use the standard array prototype`);
    }
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.some((key) => {
      if (typeof key !== "string") return true;
      if (key === "length") return false;
      if (!/^(0|[1-9]\d*)$/.test(key)) return true;
      const index = Number(key);
      return !Number.isSafeInteger(index) || index >= value.length;
    })) {
      throw new InvalidBroadcastEnvelopeError(`${path} contains non-JSON array properties`);
    }
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
        throw new InvalidBroadcastEnvelopeError(`${path}[${index}] is missing or is not a JSON data property`);
      }
      assertJsonValue(descriptor.value, seen, `${path}[${index}]`);
    }
  } else {
    if (!isPlainObject(value)) throw new InvalidBroadcastEnvelopeError(`${path} must use plain JSON objects`);
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") throw new InvalidBroadcastEnvelopeError(`${path} contains a symbol key`);
      if (key === "__proto__" || key === "prototype" || key === "constructor") {
        throw new InvalidBroadcastEnvelopeError(`${path} contains a forbidden object key`);
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
      if (!("value" in descriptor) || !descriptor.enumerable) {
        throw new InvalidBroadcastEnvelopeError(`${path}.${key} must be an enumerable JSON data property`);
      }
      assertJsonValue(descriptor.value, seen, `${path}.${key}`);
    }
  }
  seen.delete(value);
}

/** Strictly validate one version-1 envelope and its serialized byte bound. */
export function validateBroadcastEnvelope<TPayload extends AdapterJSONValue = AdapterJSONValue>(
  input: unknown,
  options: BroadcastEnvelopeValidationOptions = {},
): BroadcastEnvelope<TPayload> {
  const maxEnvelopeBytes = options.maxEnvelopeBytes ?? DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES;
  const maxIdBytes = options.maxIdBytes ?? DEFAULT_BROADCAST_MAX_ID_BYTES;
  if (!Number.isSafeInteger(maxEnvelopeBytes) || maxEnvelopeBytes <= 0) {
    throw new RangeError("maxEnvelopeBytes must be a positive safe integer");
  }
  if (!Number.isSafeInteger(maxIdBytes) || maxIdBytes <= 0) {
    throw new RangeError("maxIdBytes must be a positive safe integer");
  }
  if (!isPlainObject(input)) throw new InvalidBroadcastEnvelopeError("Envelope must be a plain object");
  const expectedKeys = ["messageId", "payload", "sourceInstanceId", "tenantId", "version"];
  const keys = Reflect.ownKeys(input);
  if (keys.some((key) => typeof key !== "string") || keys.length !== expectedKeys.length ||
      expectedKeys.some((key) => !Object.prototype.hasOwnProperty.call(input, key))) {
    throw new InvalidBroadcastEnvelopeError("Envelope must contain only version, messageId, sourceInstanceId, tenantId, and payload");
  }
  for (const key of expectedKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key)!;
    if (!("value" in descriptor) || !descriptor.enumerable) {
      throw new InvalidBroadcastEnvelopeError(`Envelope field ${key} must be an enumerable data property`);
    }
  }
  const record = input as Record<string, unknown>;
  if (record.version !== BROADCAST_ENVELOPE_VERSION) {
    throw new InvalidBroadcastEnvelopeError(`Unsupported broadcast envelope version: ${String(record.version)}`);
  }
  for (const key of ["messageId", "sourceInstanceId", "tenantId"] as const) {
    const value = record[key];
    if (typeof value !== "string" || value.length === 0 || new TextEncoder().encode(value).byteLength > maxIdBytes) {
      throw new InvalidBroadcastEnvelopeError(`${key} must be a non-empty string within ${maxIdBytes} UTF-8 bytes`);
    }
  }
  assertJsonValue(record.payload, new Set(), "payload");
  const serialized = JSON.stringify(input);
  if (serialized === undefined) throw new InvalidBroadcastEnvelopeError("Envelope could not be serialized as JSON");
  if (new TextEncoder().encode(serialized).byteLength > maxEnvelopeBytes) {
    throw new InvalidBroadcastEnvelopeError(`Serialized envelope exceeds ${maxEnvelopeBytes} UTF-8 bytes`);
  }
  return input as unknown as BroadcastEnvelope<TPayload>;
}

export {
  createRedisBroadcastTransport,
  createRedisPresenceStore,
  createRedisRateLimitStore,
  createRedisSessionStore,
  type RedisBroadcastTransportOptions,
} from "./redis";
