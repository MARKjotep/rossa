import { describe, expect, it } from "bun:test";
import {
  AdapterBackendUnavailableError,
  BROADCAST_ENVELOPE_VERSION,
  DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES,
  InvalidBroadcastEnvelopeError,
  validateBroadcastEnvelope,
} from "../../src/adapters";
import type {
  AtomicRateLimitStore,
  BroadcastTransport,
  PresenceStore,
} from "../../src/adapters";

const envelope = (payload: unknown = { text: "hello" }) => ({
  version: BROADCAST_ENVELOPE_VERSION,
  messageId: "message-1",
  sourceInstanceId: "instance-a",
  tenantId: "tenant-a",
  payload: payload as import("../../src/adapters").AdapterJSONValue,
});

describe("shared state adapter contracts", () => {
  it("validates versioned JSON broadcast envelopes and preserves the validated value", () => {
    const candidate = envelope({ nested: [1, true, null] });
    expect(validateBroadcastEnvelope(candidate)).toBe(candidate);
    expect(() => validateBroadcastEnvelope({ ...candidate, version: 2 })).toThrow(InvalidBroadcastEnvelopeError);
    expect(() => validateBroadcastEnvelope({ ...candidate, extra: true })).toThrow("only version");
    expect(() => validateBroadcastEnvelope({ ...candidate, payload: { constructor: "unsafe" } })).toThrow("forbidden object key");
  });

  it("enforces UTF-8 field and serialized envelope bounds", () => {
    expect(() => validateBroadcastEnvelope({ ...envelope(), messageId: "m".repeat(257) }))
      .toThrow("within 256 UTF-8 bytes");
    expect(() => validateBroadcastEnvelope(envelope("x".repeat(DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES))))
      .toThrow("Serialized envelope exceeds");
    expect(() => validateBroadcastEnvelope(envelope(), { maxEnvelopeBytes: 0 })).toThrow(RangeError);
  });

  it("rejects malformed JSON values and prototype-bearing input", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => validateBroadcastEnvelope(envelope(circular))).toThrow("circular reference");
    expect(() => validateBroadcastEnvelope(envelope(new Date()))).toThrow("plain JSON objects");
    expect(() => validateBroadcastEnvelope(envelope(Number.NaN))).toThrow("finite numbers");
  });

  it("rejects noncanonical array properties that JSON.stringify would omit", () => {
    const array = ["visible"] as unknown as unknown[] & Record<string, unknown>;
    array["01"] = "silently omitted";
    expect(() => validateBroadcastEnvelope(envelope(array))).toThrow("non-JSON array properties");
  });

  it("provides a typed backend-unavailable error with capability and cause", () => {
    const cause = new Error("connection refused");
    const error = new AdapterBackendUnavailableError("rate-limit", { cause });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AdapterBackendUnavailableError");
    expect(error.capability).toBe("rate-limit");
    expect(error.cause).toBe(cause);
  });

  it("exposes capability-specific method contracts without a generic key-value port", () => {
    const rate: AtomicRateLimitStore = { async consume() { return { allowed: true, remaining: 4, resetAtMs: 123 }; } };
    const presence: PresenceStore = {
      reaperToleranceMs: 100,
      async renewLease(input) { return { ...input, expiresAtMs: 456 }; },
      async removeInstanceMembership() {},
      async listRoomMembers() { return []; },
    };
    const broadcast: BroadcastTransport = {
      limits: { maxEnvelopeBytes: 65_536, duplicateWindowMs: 2_000, maxRememberedMessageIds: 1_000 },
      async publish() {},
      async subscribe() { return () => {}; },
    };
    expect([rate, presence, broadcast]).toHaveLength(3);
  });
});
