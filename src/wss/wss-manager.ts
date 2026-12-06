import type { WssConfig, WssHistoryConfig, WssResourceLimits } from "./config.wss";
import type { ServerWebSocket } from "bun";
import { resolveSocketIdentity } from "./websocket.wss";
import { validateBroadcastEnvelope, type AdapterJSONValue, type BroadcastEnvelope, type BroadcastTransport, type PresenceLease, type PresenceStore } from "../adapters";

export interface WssSharedStateOptions {
  presenceStore: PresenceStore;
  broadcastTransport: BroadcastTransport;
  instanceId?: string;
  leaseTtlMs?: number;
  renewIntervalMs?: number;
  /** Receives sanitized failures from shared presence and broadcast operations. */
  onError?: (error: SharedWssBackendError) => void;
}
export type SharedWssOperation = "subscribe" | "unsubscribe" | "members" | "broadcast" | "presence" | "renew";
/** Sanitized failure from a configured shared WSS capability. */
export class SharedWssBackendError extends Error {
  constructor(readonly operation: SharedWssOperation) {
    super(`Shared WSS ${operation} failed`);
    this.name = "SharedWssBackendError";
  }
}
export interface SharedTopicMember extends PresenceLease { id: string }
export interface SharedBroadcastResult {
  transport: "accepted";
  local: TopicPublishResult[];
}

function sharedTopicKey(tenantId: string, topic: string): string {
  return `rossa:shared:${tenantId.length}:${tenantId}${topic.length}:${topic}`;
}
function assertSharedName(value: string, name: string): void {
  if (typeof value !== "string" || value.length < 1 || value.length > 512) throw new TypeError(`${name} must be a non-empty string of at most 512 code units`);
}

export type TopicPublishStatus =
  "sent" | "backpressured" | "dropped" | "oversize";

/**
 * Outcome of publishing one payload to one topic.
 *
 * `backpressured` maps Bun's `ws.publish()` returning `-1`: at least one peer's
 * outbound buffer is past Bun's drain threshold. It is a Bun-internal signal,
 * not an application-reachable branch: in-process peers read from their
 * sockets, so app code cannot force `-1` (see `ws.send()`/`drain` for the
 * observable backpressure path). It is not a testable manager result; the
 * union keeps it only because Bun can return it.
 */
export interface TopicPublishResult {
  topic: string;
  status: TopicPublishStatus;
}

/** Options for {@link subManager.broadcast} / {@link WssManager.broadcastToTopics}. */
export interface TopicBroadcastOptions {
  /**
   * Also deliver the frame to the publishing socket. Bun's `publish()`
   * excludes the publisher, so this sends one copy through `ws.send()` before
   * fanning out. Defaults to `false` (sender-exclusive, today's behavior).
   * When every target topic rejects the payload as oversize, the sender gets
   * no copy either.
   */
  includeSelf?: boolean;
}

/** One member of a WebSocket topic, as returned by `members()`/presence frames. */
export interface TopicMember {
  /** Connection id assigned by `WSSMAN.register`. */
  id: string;
  /** Registration nickname, falling back to the identity's `nickname` and then `""`. */
  nickname: string;
  /** Identity id from the guard (`contextData.user`/`chatUser`/`principal`). */
  userId?: string;
  /** Process-lifetime ID included for shared topic membership only. */
  instanceId?: string;
}

/** Topic presence event names emitted when `WssConfig.presence` is enabled. */
export type TopicPresenceEvent = "join" | "leave";

/**
 * Automatic presence frame: `{ type, topic, member, members }`.
 *
 * `member` is the socket that joined or left; `members` is the topic's member
 * list after the change (the joining socket included on `join`, the departed
 * socket excluded on `leave`).
 */
export interface TopicPresenceFrame {
  type: TopicPresenceEvent;
  topic: string;
  member: TopicMember;
  members: TopicMember[];
}

/** Request a roster for a topic the socket has joined. Shared topics require tenantId. */
export interface TopicMembershipSnapshotRequest {
  type: "rossa:members:request";
  topic: string;
  tenantId?: string;
}

/** A requester-only roster in the same identity format as presence frames. */
export interface TopicMembershipSnapshotFrame {
  type: "rossa:members:snapshot";
  topic: string;
  tenantId?: string;
  members: TopicMember[];
}

/** Thrown by `subscribe()` when a topic already has `maxClients` members. */
export class TopicCapacityError extends Error {
  constructor(public readonly topic: string) {
    super("Topic capacity reached");
    this.name = "TopicCapacityError";
  }
}

/** Thrown before adding state for a new topic when the manager topic cap is full. */
export class TopicStateCapacityError extends Error {
  constructor(public readonly topic: string) {
    super("WSS topic state capacity reached");
    this.name = "TopicStateCapacityError";
  }
}

function normalizeHistoryLimit(limit: number | undefined): number {
  if (limit === undefined) return 50;
  return Number.isSafeInteger(limit) && limit > 0
    ? limit
    : 50;
}

export class subManager {
  id: string;
  constructor(
    private ws: ServerWebSocket<any>,
    nickname?: string,
  ) {
    this.id = WSSMAN.register(ws, nickname);
  }
  subscribe(topic: string): void {
    WSSMAN.subscribe(this.id, topic);
  }
  unsubscribe(topic: string) {
    WSSMAN.unsubscribe(this.id, topic);
  }
  cleanup(): void {
    WSSMAN.cleanup(this.id);
  }
  cleanupShared(): Promise<void> {
    return WSSMAN.cleanupShared(this.id);
  }
  unregister() {
    WSSMAN.unregister(this.id);
  }
  setAdmin(topic: string) {
    WSSMAN.setAdmin(this.id, topic);
  }
  isAdmin(topic: string): boolean {
    return WSSMAN.isAdmin(this.id, topic);
  }
  isSubscribed(topic: string): boolean {
    return WSSMAN.isSubscribed(this.id, topic);
  }
  setTopicConfig(topic: string, config: WssConfig = {}): void {
    WSSMAN.setTopicConfig(topic, config);
  }
  /** Typed member list for a topic; see {@link WssManager.members}. */
  members(topic: string): TopicMember[] {
    return WSSMAN.members(topic);
  }
  handleMembershipSnapshot(topic: string, tenantId: unknown): Promise<boolean> { return WSSMAN.handleMembershipSnapshot(this.id, topic, tenantId); }
  setSharedTopicConfig(tenantId: string, topic: string, config: WssConfig = {}): void { WSSMAN.setSharedTopicConfig(tenantId, topic, config); }
  subscribeShared(tenantId: string, topic: string): Promise<void> { return WSSMAN.subscribeShared(this.id, tenantId, topic); }
  unsubscribeShared(tenantId: string, topic: string): Promise<void> { return WSSMAN.unsubscribeShared(this.id, tenantId, topic); }
  membersShared(tenantId: string, topic: string): Promise<SharedTopicMember[]> { return WSSMAN.membersShared(tenantId, topic); }
  broadcastShared(tenantId: string, topics: string[], frame: unknown, options?: TopicBroadcastOptions): Promise<SharedBroadcastResult> { return WSSMAN.broadcastShared(this.ws, tenantId, topics, frame, options); }
  /**
   * Publishes to unique topics and returns Bun's outcome for each topic.
   *
   * Pass `{ includeSelf: true }` to also deliver the frame to this socket
   * (Bun's `publish()` otherwise excludes the publisher). The default is
   * sender-exclusive, matching the historical behavior and result shape.
   *
   * `backpressured` is Bun-internal (a peer past the outbound drain threshold)
   * and cannot be produced from application code; see `TopicPublishResult`.
   */
  broadcast(
    topics: string[],
    data: any,
    options?: TopicBroadcastOptions,
  ): TopicPublishResult[] {
    return WSSMAN.broadcastToTopics(this.ws, topics, data, options);
  }
}

export class WssManager {
  private connections = new Map<string, ServerWebSocket<any>>();
  private topicConfigs = new Map<string, WssConfig>();
  private topicRegistry = new Map<string, Set<string>>(); // Map<Topic, Set<ConnectionId>>
  private memberTopics = new Map<string, Set<string>>(); // ID -> Set of Topics
  private roomAdmins = new Map<string, Set<string>>(); // Map<Topic, Set<ConnectionId>>
  /** Last queued history write per topic; replay awaits it before reading. */
  private historySaves = new Map<string, Promise<void>>();
  /** Number of running or queued history writes per topic. */
  private pendingHistorySaves = new Map<string, number>();
  private maxTopics: number | undefined;
  private maxPendingHistorySaves: number | undefined;
  private shared?: {
    presenceStore: PresenceStore;
    broadcastTransport: BroadcastTransport;
    instanceId: string;
    leaseTtlMs: number;
    renewIntervalMs: number;
    onError?: (error: SharedWssBackendError) => void;
  };
  private sharedSubs = new Map<string, { refs: number; close: () => void | Promise<void> }>();
  private pendingTenantSubscriptions = new Map<string, Promise<void>>();
  private sharedSockets = new Map<string, Map<string, { tenantId: string; topic: string; physical: string }>>();
  private sharedLeases = new Map<string, { id: string; tenantId: string; topic: string }>();
  private pendingSharedSubscriptions = new Map<string, Promise<void>>();
  private sharedTopicMetadata = new Map<string, { tenantId: string; topic: string }>();
  private leaseOperations = new Map<string, Promise<void>>();
  private renewalRunning = false;
  private renewalTimer?: ReturnType<typeof setInterval>;

  /** Process-wide gauges; these are not owned by any individual Rossa app. */
  metricsSnapshot(): Readonly<{ scope: "process"; activeConnections: number; rooms: number; queuedHistorySaves: number }> {
    let queuedHistorySaves = 0;
    for (const count of this.pendingHistorySaves.values()) queuedHistorySaves += count;
    return Object.freeze({ scope: "process", activeConnections: this.connections.size, rooms: this.topicRegistry.size, queuedHistorySaves });
  }

  configureSharedState(options?: WssSharedStateOptions): void {
    if (!options) return;
    const leaseTtlMs = options.leaseTtlMs ?? 30_000;
    const renewIntervalMs = options.renewIntervalMs ?? Math.floor(leaseTtlMs / 3);
    const reaperToleranceMs = options.presenceStore.reaperToleranceMs;
    const transportLimits = options.broadcastTransport.limits;
    if (!Number.isSafeInteger(reaperToleranceMs) || reaperToleranceMs <= 0 ||
        !Number.isSafeInteger(transportLimits.maxEnvelopeBytes) || transportLimits.maxEnvelopeBytes <= 0 || transportLimits.maxEnvelopeBytes > 1_048_576 ||
        !Number.isSafeInteger(transportLimits.duplicateWindowMs) || transportLimits.duplicateWindowMs <= 0 || transportLimits.duplicateWindowMs > 86_400_000 ||
        !Number.isSafeInteger(transportLimits.maxRememberedMessageIds) || transportLimits.maxRememberedMessageIds <= 0 || transportLimits.maxRememberedMessageIds > 100_000 ||
        !Number.isSafeInteger(leaseTtlMs) || leaseTtlMs <= 0 || leaseTtlMs > 59_000 || leaseTtlMs > reaperToleranceMs ||
        !Number.isSafeInteger(renewIntervalMs) || renewIntervalMs <= 0 || renewIntervalMs > 30_000 || renewIntervalMs >= leaseTtlMs) throw new RangeError("Invalid shared WSS lease bounds");
    if (this.shared && this.sharedSockets.size) throw new Error("Cannot replace shared WSS state while sockets are subscribed");
    const instanceId = options.instanceId ?? this.shared?.instanceId ?? crypto.randomUUID();
    assertSharedName(instanceId, "instanceId");
    this.shared = { ...options, instanceId, leaseTtlMs, renewIntervalMs };
    if (this.renewalTimer) clearInterval(this.renewalTimer);
    this.renewalTimer = setInterval(() => void this.renewSharedLeases(), renewIntervalMs);
    (this.renewalTimer as any).unref?.();
  }

  setSharedTopicConfig(tenantId: string, topic: string, config: WssConfig = {}): void {
    assertSharedName(tenantId, "tenantId"); assertSharedName(topic, "topic");
    const physical = sharedTopicKey(tenantId, topic);
    this.sharedTopicMetadata.set(physical, { tenantId, topic });
    this.setTopicConfig(physical, config);
  }

  private async acquireTenant(tenantId: string): Promise<void> {
    const current = this.sharedSubs.get(tenantId);
    if (current) { current.refs++; return; }
    const pending = this.pendingTenantSubscriptions.get(tenantId);
    if (pending) {
      await pending;
      const acquired = this.sharedSubs.get(tenantId);
      if (!acquired) throw new Error("Shared WSS tenant subscription was not retained");
      acquired.refs++;
      return;
    }
    if (!this.shared) throw new Error("Shared WSS state is not configured");
    const operation = Promise.resolve().then(() => this.shared!.broadcastTransport.subscribe(tenantId, envelope => this.receiveSharedEnvelope(tenantId, envelope)))
      .catch(() => { throw this.sharedError("subscribe"); })
      .then(close => { this.sharedSubs.set(tenantId, { refs: 1, close }); });
    this.pendingTenantSubscriptions.set(tenantId, operation);
    try { await operation; }
    finally { this.pendingTenantSubscriptions.delete(tenantId); }
  }
  private async releaseTenant(tenantId: string): Promise<void> {
    const entry = this.sharedSubs.get(tenantId); if (!entry) return;
    entry.refs--;
    if (entry.refs > 0) return;
    this.sharedSubs.delete(tenantId);
    try { await entry.close(); }
    catch { throw this.sharedError("unsubscribe"); }
  }
  private sharedError(operation: SharedWssOperation): SharedWssBackendError {
    const error = new SharedWssBackendError(operation);
    try { this.shared?.onError?.(error); } catch {}
    return error;
  }
  private async withLeaseOperation<T extends void>(membership: { tenantId: string; roomId: string; memberId: string; instanceId: string }, operation: () => Promise<T>): Promise<T> {
    const key = JSON.stringify([membership.tenantId, membership.roomId, membership.memberId, membership.instanceId]);
    const previous = this.leaseOperations.get(key) ?? Promise.resolve();
    const current = previous.then(operation, operation);
    const settled = current.then(() => undefined, () => undefined);
    this.leaseOperations.set(key, settled);
    try { return await current; }
    finally { if (this.leaseOperations.get(key) === settled) this.leaseOperations.delete(key); }
  }
  private async receiveSharedEnvelope(tenantId: string, envelope: BroadcastEnvelope): Promise<void> {
    const state = this.shared;
    if (!state) return;
    let validated: BroadcastEnvelope;
    try { validated = validateBroadcastEnvelope(envelope, { maxEnvelopeBytes: state.broadcastTransport.limits.maxEnvelopeBytes }); }
    catch { return; }
    if (validated.tenantId !== tenantId || validated.sourceInstanceId === state.instanceId) return;
    const payload = validated.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
    const value = payload as Record<string, unknown>;
    if (Reflect.ownKeys(value).length !== 2 || typeof value.topic !== "string" || !Object.hasOwn(value, "frame") ||
        !this.sharedTopicIsConfigured(tenantId, value.topic)) return;
    let encoded: string;
    try { encoded = typeof value.frame === "string" ? value.frame : JSON.stringify(value.frame); } catch { return; }
    if (encoded === undefined) return;
    const physical = sharedTopicKey(tenantId, value.topic);
    const size = new TextEncoder().encode(encoded).byteLength;
    if (this.isPayloadTooLarge(physical, size)) return;
    for (const id of this.topicRegistry.get(physical) ?? []) {
      try { this.connections.get(id)?.send(encoded); } catch {}
    }
  }
  private sharedTopicIsConfigured(tenantId: string, topic: string): boolean { return this.topicConfigs.has(sharedTopicKey(tenantId, topic)); }

  async handleMembershipSnapshot(id: string, topic: string, tenantId: unknown): Promise<boolean> {
    if (tenantId !== undefined && (typeof tenantId !== "string" || !tenantId || tenantId.length > 512)) return false;
    const physical = typeof tenantId === "string" ? sharedTopicKey(tenantId, topic) : topic;
    const presence = this.getConfigForTopic(physical).presence;
    if (!presence || presence === true || presence.snapshot !== true) return false;
    const authorized = () => typeof tenantId === "string"
      ? [...(this.sharedSockets.get(id)?.values() ?? [])].some(entry => entry.tenantId === tenantId && entry.topic === topic && this.isSubscribed(id, entry.physical))
      : this.isSubscribed(id, topic) && !this.sharedTopicMetadata.has(topic);
    if (!authorized()) return true;
    const members = typeof tenantId === "string"
      ? await this.sharedRoster(tenantId, topic)
      : this.members(topic);
    if (!authorized()) return true;
    const frame: TopicMembershipSnapshotFrame = { type: "rossa:members:snapshot", topic, ...(typeof tenantId === "string" ? { tenantId } : {}), members };
    this.connections.get(id)?.send(JSON.stringify(frame));
    return true;
  }

  private async sharedRoster(tenantId: string, topic: string): Promise<TopicMember[]> {
    const roster = await this.membersShared(tenantId, topic);
    return roster.map(lease => {
      const local = lease.instanceId === this.shared?.instanceId ? this.memberDetails(lease.id) : undefined;
      return local ? { ...local, instanceId: lease.instanceId } : { id: lease.id, nickname: "", instanceId: lease.instanceId };
    });
  }

  private async emitSharedPresence(tenantId: string, topic: string, physical: string, type: TopicPresenceEvent, member: TopicMember): Promise<void> {
    if (!this.shared || !this.presenceFor(physical)[type]) return;
    const members = await this.sharedRoster(tenantId, topic);
    const frame: TopicPresenceFrame = { type, topic, member, members };
    const encoded = JSON.stringify(frame);
    if (this.isPayloadTooLarge(physical, new TextEncoder().encode(encoded).byteLength)) throw this.sharedError("presence");
    const envelope = {
      version: 1 as const,
      messageId: crypto.randomUUID(),
      sourceInstanceId: this.shared.instanceId,
      tenantId,
      payload: { topic, frame: frame as unknown as AdapterJSONValue },
    };
    if (new TextEncoder().encode(JSON.stringify(envelope)).byteLength > this.shared.broadcastTransport.limits.maxEnvelopeBytes) throw this.sharedError("presence");
    try { await this.shared.broadcastTransport.publish(envelope); }
    catch { throw this.sharedError("presence"); }
    // The source transport suppresses its own Pub/Sub copy, so fan out once
    // locally only after Redis has accepted the event.
    for (const id of this.topicRegistry.get(physical) ?? []) {
      try { this.connections.get(id)?.send(encoded); } catch {}
    }
  }

  subscribeShared(id: string, tenantId: string, topic: string): Promise<void> {
    const key = `${id}\0${tenantId}\0${topic}`;
    if (this.sharedLeases.has(key)) return Promise.resolve();
    const pending = this.pendingSharedSubscriptions.get(key);
    if (pending) return pending;
    const operation = this.subscribeSharedOnce(id, tenantId, topic).finally(() => this.pendingSharedSubscriptions.delete(key));
    this.pendingSharedSubscriptions.set(key, operation);
    return operation;
  }
  private async subscribeSharedOnce(id: string, tenantId: string, topic: string): Promise<void> {
    assertSharedName(tenantId, "tenantId"); assertSharedName(topic, "topic");
    const state = this.shared; if (!state) throw new Error("Shared WSS state is not configured");
    const ws = this.connections.get(id); if (!ws) throw new Error("Connection not found");
    const physical = sharedTopicKey(tenantId, topic);
    const leaseKey = `${id}\0${tenantId}\0${topic}`;
    if (this.sharedLeases.has(leaseKey)) return;
    try { await this.acquireTenant(tenantId); }
    catch (error) { ws.close(1011, "Shared state unavailable"); throw error; }
    let localSubscribed = false;
    try {
      this.sharedTopicMetadata.set(physical, { tenantId, topic });
      this.setTopicConfigIfAbsent(physical);
      this.subscribe(id, physical); localSubscribed = true;
      await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.renewLease({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId, leaseTtlMs: state.leaseTtlMs })).then(() => undefined).catch(() => { throw this.sharedError("subscribe"); }));
      if (this.connections.get(id) !== ws) {
        await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.removeInstanceMembership({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId })).catch(() => { throw this.sharedError("unsubscribe"); }));
        throw new Error("WebSocket closed during shared setup");
      }
      let perSocket = this.sharedSockets.get(id); if (!perSocket) this.sharedSockets.set(id, perSocket = new Map());
      perSocket.set(leaseKey, { tenantId, topic, physical });
      this.sharedLeases.set(leaseKey, { id, tenantId, topic });
      const member = this.memberDetails(id);
      if (member) await this.emitSharedPresence(tenantId, topic, physical, "join", { ...member, instanceId: state.instanceId });
    } catch (error) {
      this.sharedLeases.delete(leaseKey);
      this.sharedSockets.get(id)?.delete(leaseKey);
      if (this.sharedSockets.get(id)?.size === 0) this.sharedSockets.delete(id);
      await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.removeInstanceMembership({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId })).catch(() => { this.sharedError("unsubscribe"); })).catch(() => undefined);
      if (localSubscribed) this.unsubscribe(id, physical);
      await this.releaseTenant(tenantId).catch(() => undefined);
      ws.close(1011, "Shared state unavailable");
      throw error;
    }
  }
  private setTopicConfigIfAbsent(physical: string): void { if (!this.topicConfigs.has(physical)) this.setTopicConfig(physical, {}); }
  async unsubscribeShared(id: string, tenantId: string, topic: string): Promise<void> {
    const state = this.shared; const leaseKey = `${id}\0${tenantId}\0${topic}`;
    const lease = this.sharedSockets.get(id)?.get(leaseKey); if (!lease) return;
    const departing = this.memberDetails(id);
    this.sharedSockets.get(id)?.delete(leaseKey); if (!this.sharedSockets.get(id)?.size) this.sharedSockets.delete(id);
    this.sharedLeases.delete(leaseKey);
    this.unsubscribe(id, lease.physical);
    try {
      if (state) await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.removeInstanceMembership({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId })).catch(() => { throw this.sharedError("unsubscribe"); }));
    }
    finally { await this.releaseTenant(tenantId); }
    if (state && departing) await this.emitSharedPresence(tenantId, topic, lease.physical, "leave", { ...departing, instanceId: state.instanceId });
  }
  async membersShared(tenantId: string, topic: string): Promise<SharedTopicMember[]> {
    assertSharedName(tenantId, "tenantId"); assertSharedName(topic, "topic");
    if (!this.shared) throw new Error("Shared WSS state is not configured");
    let members: readonly PresenceLease[];
    try { members = await this.shared.presenceStore.listRoomMembers(tenantId, topic); }
    catch { throw this.sharedError("members"); }
    return members.map(member => ({ ...member, id: member.memberId }));
  }
  async broadcastShared(ws: ServerWebSocket<any>, tenantId: string, topics: string[], frame: unknown, options: TopicBroadcastOptions = {}): Promise<SharedBroadcastResult> {
    assertSharedName(tenantId, "tenantId"); const state = this.shared; if (!state) throw new Error("Shared WSS state is not configured");
    const frameJson = typeof frame === "string" ? frame : JSON.stringify(frame);
    if (frameJson === undefined) throw new TypeError("Shared WSS frame must be JSON serializable");
    const payloadFrame = (typeof frame === "string" ? frame : JSON.parse(frameJson)) as AdapterJSONValue;
    const envelope = { version: 1 as const, messageId: crypto.randomUUID(), sourceInstanceId: state.instanceId, tenantId, payload: { topic: "", frame: payloadFrame } };
    const resultByTopic = new Map<string, TopicPublishResult>();
    const accepted: Array<{ topic: string; physical: string; encoded: string }> = [];
    const uniqueTopics = [...new Set(topics)];
    for (const topic of uniqueTopics) {
      assertSharedName(topic, "topic"); const physical = sharedTopicKey(tenantId, topic);
      const encoded = typeof frame === "string" ? frame : JSON.stringify(frame);
      if (encoded === undefined || this.isPayloadTooLarge(physical, new TextEncoder().encode(encoded).byteLength)) { resultByTopic.set(topic, { topic, status: "oversize" }); continue; }
      const scoped = { ...envelope, payload: { topic, frame: payloadFrame } };
      if (new TextEncoder().encode(JSON.stringify(scoped)).byteLength > state.broadcastTransport.limits.maxEnvelopeBytes) { resultByTopic.set(topic, { topic, status: "oversize" }); continue; }
      try { await state.broadcastTransport.publish(scoped); }
      catch { throw this.sharedError("broadcast"); }
      accepted.push({ topic, physical, encoded });
    }
    for (const item of accepted) {
      const result = ws.publish(item.physical, item.encoded);
      resultByTopic.set(item.topic, { topic: item.topic, status: result === 0 ? "dropped" : result === -1 ? "backpressured" : "sent" });
    }
    if (options.includeSelf && accepted.length > 0) { try { ws.send(accepted[0]!.encoded); } catch {} }
    return { transport: "accepted", local: uniqueTopics.map(topic => resultByTopic.get(topic)!).filter(Boolean) };
  }
  private async renewSharedLeases(): Promise<void> {
    const state = this.shared; if (!state || this.renewalRunning) return;
    this.renewalRunning = true;
    try {
      for (const lease of this.sharedLeases.values()) {
        try {
          const membership = { tenantId: lease.tenantId, roomId: lease.topic, memberId: lease.id, instanceId: state.instanceId };
          await this.withLeaseOperation(membership, async () => {
            if (!this.sharedLeases.has(`${lease.id}\0${lease.tenantId}\0${lease.topic}`)) return;
            try { await state.presenceStore.renewLease({ ...membership, leaseTtlMs: state.leaseTtlMs }); }
            catch { throw new Error("renewal failed"); }
          });
        }
        catch { this.sharedError("renew"); this.connections.get(lease.id)?.close(1011, "Shared presence unavailable"); void this.unsubscribeShared(lease.id, lease.tenantId, lease.topic).catch(() => undefined); }
      }
    } finally { this.renewalRunning = false; }
  }

  // This is the "Blueprint" for all random/temp rooms
  private defaultTopicConfig: WssConfig = {
    maxClients: Infinity,
    maxPayloadSize: 65536,
  };

  /** Replaces process-wide limits; omitted values restore unlimited behavior. */
  configureResourceLimits(limits: WssResourceLimits): void {
    for (const [name, value] of Object.entries(limits)) {
      if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0)) {
        throw new RangeError(`${name} must be a positive safe integer`);
      }
    }
    this.maxTopics = limits.maxTopics;
    this.maxPendingHistorySaves = limits.maxPendingHistorySaves;
  }

  private hasTopicState(topic: string): boolean {
    return (
      this.topicConfigs.has(topic) ||
      this.topicRegistry.has(topic) ||
      this.roomAdmins.has(topic)
    );
  }

  private assertTopicCapacity(topic: string): void {
    if (this.hasTopicState(topic) || this.maxTopics === undefined) return;
    const topicNames = new Set([
      ...this.topicConfigs.keys(),
      ...this.topicRegistry.keys(),
      ...this.roomAdmins.keys(),
    ]);
    if (topicNames.size >= this.maxTopics) throw new TopicStateCapacityError(topic);
  }

  /** Returns the first new candidate topic that cannot fit within the topic-state cap. */
  findTopicStateCapacity(topics: Iterable<string>): string | null {
    if (this.maxTopics === undefined) return null;
    const topicNames = new Set([
      ...this.topicConfigs.keys(),
      ...this.topicRegistry.keys(),
      ...this.roomAdmins.keys(),
    ]);
    for (const topic of new Set(topics)) {
      if (topicNames.has(topic)) continue;
      if (topicNames.size >= this.maxTopics) return topic;
      topicNames.add(topic);
    }
    return null;
  }

  /** 1. Lifecycle: Register/Unregister Connections */
  register(ws: ServerWebSocket<any>, nickname?: string): string {
    const id = crypto.randomUUID();
    // Save nickname here
    ws.data = { ...ws.data, id, nickname };
    this.connections.set(id, ws);
    return id;
  }

  /**
   * Typed member list for a topic.
   *
   * Returns `{ id, nickname, userId? }` for every live connection subscribed
   * to `topic`, in join order. `nickname` is the registration nickname (or the
   * identity's nickname, or `""`); `userId` is the guard identity's id when it
   * attached one (otherwise the property is absent).
   */
  members(topic: string): TopicMember[] {
    const memberIds = this.topicRegistry.get(topic) || new Set<string>();
    const members: TopicMember[] = [];

    for (const id of memberIds) {
      const member = this.memberDetails(id);
      if (member) members.push(member);
    }
    return members;
  }

  /** @deprecated Use {@link members}; kept for existing call sites. */
  getMemberDetails(topic: string): TopicMember[] {
    return this.members(topic);
  }

  private memberDetails(id: string): TopicMember | undefined {
    const ws = this.connections.get(id);
    if (!ws) return undefined;

    const data = (ws.data ?? {}) as Record<string, any>;
    const identity = resolveSocketIdentity(data.contextData, data) as
      | { id?: unknown; nickname?: unknown }
      | undefined;
    const nickname = String(data.nickname ?? identity?.nickname ?? "");
    const userId =
      typeof identity?.id === "string" ? identity.id : undefined;

    return userId === undefined
      ? { id, nickname }
      : { id, nickname, userId };
  }

  /** Get all topics a specific user is currently in */
  getUserTopics(id: string): string[] {
    return Array.from(this.memberTopics.get(id) || []);
  }

  get(topic: string) {
    return this.members(topic);
  }

  unregister(id: string) {
    this.cleanup(id);
  }

  /** 2. Subscription Management */
  subscribe(id: string, topic: string): void {
    const ws = this.connections.get(id);
    if (!ws) throw new Error("Connection not found");
    if (this.isSubscribed(id, topic)) return;

    const config = this.getConfigForTopic(topic);
    const members = this.topicRegistry.get(topic) ?? new Set<string>();

    this.assertTopicCapacity(topic);

    if (members.size >= (config.maxClients ?? Infinity)) {
      throw new TopicCapacityError(topic);
    }

    if (!ws.subscribe(topic)) throw new Error("WebSocket is closed");

    this.topicRegistry.set(topic, members);
    members.add(id);
    if (!this.memberTopics.has(id)) this.memberTopics.set(id, new Set());
    this.memberTopics.get(id)!.add(topic);

    const member = this.memberDetails(id);
    if (member) this.emitPresence(id, topic, "join", member);

    this.scheduleHistoryReplay(id, topic, config.history);
  }
  isSubscribed(id: string, topic: string): boolean {
    return this.memberTopics.get(id)?.has(topic) ?? false;
  }

  unsubscribe(id: string, topic: string): void {
    const ws = this.connections.get(id);
    const members = this.topicRegistry.get(topic);
    const wasSubscribed = members?.has(id) ?? false;
    const departingMember = wasSubscribed ? this.memberDetails(id) : undefined;

    if (ws) ws.unsubscribe(topic);

    if (members) {
      members.delete(id);

      // AUTO-CLEANUP: If no users remain, delete the topic key entirely
      if (members.size === 0) {
        this.topicRegistry.delete(topic);
        // Also clean up any admin rights for that empty room
        this.roomAdmins.delete(topic);
      }
    }

    const admins = this.roomAdmins.get(topic);
    admins?.delete(id);
    if (admins?.size === 0) this.roomAdmins.delete(topic);

    // Remove from topic registry
    this.topicRegistry.get(topic)?.delete(id);
    if (this.topicRegistry.get(topic)?.size === 0)
      this.topicRegistry.delete(topic);

    // Remove from reverse lookup
    this.memberTopics.get(id)?.delete(topic);
    if (this.memberTopics.get(id)?.size === 0) this.memberTopics.delete(id);

    if (departingMember) {
      this.emitPresence(id, topic, "leave", departingMember);
    }
  }

  /** 3. Admin & Role Management */
  setAdmin(id: string, topic: string) {
    this.assertTopicCapacity(topic);
    if (!this.roomAdmins.has(topic)) this.roomAdmins.set(topic, new Set());
    this.roomAdmins.get(topic)!.add(id);
  }

  isAdmin(id: string, topic: string): boolean {
    return this.roomAdmins.get(topic)?.has(id) ?? false;
  }

  /** 4. Security & Config Helpers */
  isPayloadTooLarge(topic: string, byteLength: number): boolean {
    const config = this.getConfigForTopic(topic);
    return byteLength > (config.maxPayloadSize ?? 65536);
  }

  /** True when `topic` already has `maxClients` members. */
  isTopicFull(topic: string): boolean {
    const config = this.getConfigForTopic(topic);
    const members = this.topicRegistry.get(topic)?.size ?? 0;
    return members >= (config.maxClients ?? Infinity);
  }

  /**
   * Returns the first candidate topic that is at capacity, or `null`.
   * Used by the pre-upgrade handshake check.
   */
  findFullTopic(topics: Iterable<string>): string | null {
    for (const topic of new Set(topics)) {
      if (this.isTopicFull(topic)) return topic;
    }
    return null;
  }

  /** Helper to get the correct config for any topic */
  private getConfigForTopic(topic: string): WssConfig {
    if (this.topicConfigs.has(topic)) {
      return this.topicConfigs.get(topic)!;
    }
    // Otherwise, return your default fallback
    return this.defaultTopicConfig;
  }

  setTopicConfig(topic: string, config: WssConfig = {}) {
    // if (this.topicConfigs.has(topic)) return;
    this.assertTopicCapacity(topic);
    this.topicConfigs.set(topic, config);
  }

  // --- Presence -------------------------------------------------------
  private presenceFor(topic: string): { join: boolean; leave: boolean } {
    const presence = this.getConfigForTopic(topic).presence;
    if (!presence) return { join: false, leave: false };
    if (presence === true) return { join: true, leave: true };
    return {
      join: presence.join !== false,
      leave: presence.leave !== false,
    };
  }

  /**
   * Emits one presence frame when the topic opted in.
   *
   * Delivery works around Bun's sender-exclusive `publish()`: for a join the
   * publishing socket is the new member, so it receives a direct copy after
   * the fan-out. For a leave the publisher is a remaining member, which also
   * needs the direct copy. Without presence config nothing is sent.
   */
  private emitPresence(
    id: string,
    topic: string,
    type: TopicPresenceEvent,
    member: TopicMember,
  ): void {
    // Shared events use Redis plus an authoritative roster in the async path.
    // Keep this existing synchronous process-local path unchanged elsewhere.
    if (this.sharedTopicMetadata.has(topic)) return;
    if (!this.presenceFor(topic)[type]) return;

    const metadata = this.sharedTopicMetadata.get(topic);
    const members = this.members(topic).map(member => metadata && this.shared
      ? { ...member, instanceId: this.shared.instanceId }
      : member);
    if (type === "leave" && members.length === 0) return;

    const publicTopic = metadata?.topic ?? topic;
    const sharedMember = metadata && this.shared ? { ...member, instanceId: this.shared.instanceId } : member;
    const frame: TopicPresenceFrame = { type, topic: publicTopic, member: sharedMember, members };
    const payload = JSON.stringify(frame);

    // Joins publish from the new member; leaves publish from a member that
    // stays behind, so a closed departing socket never has to publish.
    const publisherId = type === "join" ? id : members[0]?.id;
    const publisher = publisherId
      ? this.connections.get(publisherId)
      : undefined;
    if (!publisher) return;

    try {
      publisher.publish(topic, payload);
    } catch {
      return;
    }
    // Bun excludes the publishing socket; give it the frame explicitly.
    try {
      publisher.send(payload);
    } catch {}
  }

  // --- History --------------------------------------------------------
  private scheduleHistoryReplay(
    id: string,
    topic: string,
    history: WssHistoryConfig | undefined,
  ): void {
    if (!history || history.replay === false) return;
    void this.replayHistory(id, topic, history);
  }

  private async replayHistory(
    id: string,
    topic: string,
    history: WssHistoryConfig,
  ): Promise<void> {
    const ws = this.connections.get(id);
    if (!ws) return;

    // Wait for every write queued before this join so a client that joins
    // right after a broadcast still sees it.
    const pending = this.historySaves.get(topic);
    if (pending) await pending;
    if (!this.isSubscribed(id, topic)) return;

    let frames: unknown[];
    try {
      frames = await history.store.recent(
        topic,
        normalizeHistoryLimit(history.limit),
      );
    } catch {
      console.warn("[rossa] Topic history replay failed.");
      return;
    }

    for (const frame of frames) {
      let payload: string | undefined;
      try {
        payload = typeof frame === "string" ? frame : JSON.stringify(frame);
      } catch {
        // A misbehaving adapter can return circular or BigInt-containing
        // frames. Skip that entry without rejecting the fire-and-forget replay.
        console.warn("[rossa] Topic history replay frame failed.");
        continue;
      }
      if (payload === undefined) continue;
      try {
        ws.send(payload);
      } catch {
        return;
      }
    }
  }

  private persistHistoryFrame(topic: string, frame: unknown): void {
    const history = this.getConfigForTopic(topic).history;
    if (!history) return;

    if (history.persist) {
      let shouldPersist = false;
      try {
        shouldPersist = history.persist(frame);
      } catch {
        shouldPersist = false;
      }
      if (!shouldPersist) return;
    }

    const pendingCount = this.pendingHistorySaves.get(topic) ?? 0;
    // Live publication already happened. Under queue pressure, deterministically
    // omit this frame from persistence instead of delaying broadcast or growing
    // the in-memory queue past its configured bound.
    if (
      this.maxPendingHistorySaves !== undefined &&
      pendingCount >= this.maxPendingHistorySaves
    ) return;
    this.pendingHistorySaves.set(topic, pendingCount + 1);

    const previous = this.historySaves.get(topic) ?? Promise.resolve();
    const next = previous.then(
      () => {
        try {
          return Promise.resolve(history.store.save(topic, frame));
        } catch {
          console.warn("[rossa] Topic history save failed.");
          return undefined;
        }
      },
      () => undefined,
    );
    const settled = next.then(
      () => undefined,
      () => {
        console.warn("[rossa] Topic history save failed.");
      },
    );

    this.historySaves.set(topic, settled);
    void settled.then(() => {
      const remaining = (this.pendingHistorySaves.get(topic) ?? 1) - 1;
      if (remaining > 0) this.pendingHistorySaves.set(topic, remaining);
      else this.pendingHistorySaves.delete(topic);
      if (this.historySaves.get(topic) === settled)
        this.historySaves.delete(topic);
    });
  }

  // ---  ---------------------------------------------------------------
  /** Broadcast to an array of topics */
  /**
   * Publishes an encoded payload to each unique topic within that topic's
   * configured byte limit.
   *
   * `oversize` is decided before publishing. Bun's `0` is reported as
   * `dropped`, a positive result as `sent`, and `-1` as `backpressured`.
   * `backpressured` is Bun-internal (a peer past the outbound drain threshold);
   * in-process app code cannot force it and no application branch or unit test
   * should depend on it.
   *
   * With `options.includeSelf`, the publishing socket also receives one copy
   * (`ws.send`) before the fan-out, unless every topic rejects the payload as
   * oversize. The returned `TopicPublishResult[]` describes the publish
   * outcomes only and is unchanged by the option.
   *
   * When the topic config has `history`, accepted frames are queued for
   * persistence in `broadcast()` order.
   */
  broadcastToTopics(
    ws: ServerWebSocket<any>,
    topics: string[],
    data: unknown,
    options: TopicBroadcastOptions = {},
  ): TopicPublishResult[] {
    const payload = typeof data === "string" ? data : JSON.stringify(data);
    if (payload === undefined) return [];
    const payloadSize = new TextEncoder().encode(payload).byteLength;
    const uniqueTopics = [...new Set(topics)];
    const results: TopicPublishResult[] = [];

    if (options.includeSelf) {
      const deliverable = uniqueTopics.some(
        (topic) => !this.isPayloadTooLarge(topic, payloadSize),
      );
      const readyState = (ws as { readyState?: number }).readyState;
      if (deliverable && (readyState === undefined || readyState === 1)) {
        try {
          ws.send(payload);
        } catch {}
      }
    }

    for (const topic of uniqueTopics) {
      // Security check: ensure we don't broadcast if payload exceeds config
      if (this.isPayloadTooLarge(topic, payloadSize)) {
        results.push({ topic, status: "oversize" });
        continue;
      }

      const result = ws.publish(topic, payload);
      results.push({
        topic,
        status:
          result === 0 ? "dropped" : result === -1 ? "backpressured" : "sent",
      });

      this.persistHistoryFrame(topic, data);
    }

    return results;
  }

  /** Synchronous process-local cleanup retained for existing callers. */
  cleanup(id: string): void {
    const topics = this.getUserTopics(id);
    for (const topic of topics) this.unsubscribe(id, topic);
    for (const [topic, admins] of this.roomAdmins) {
      admins.delete(id);
      if (admins.size === 0) this.roomAdmins.delete(topic);
    }
    this.connections.delete(id);
  }

  /** Awaits shared lease removal before completing disconnect cleanup. */
  async cleanupShared(id: string): Promise<void> {
    const pendingPrefix = `${id}\0`;
    const pending = [...this.pendingSharedSubscriptions].filter(([key]) => key.startsWith(pendingPrefix)).map(([, operation]) => operation.catch(() => undefined));
    if (pending.length) await Promise.all(pending);
    const leases = [...(this.sharedSockets.get(id)?.values() ?? [])];
    let failure: unknown;
    for (const lease of leases) {
      try { await this.unsubscribeShared(id, lease.tenantId, lease.topic); }
      catch (error) { failure ??= error; }
    }
    this.cleanup(id);
    if (failure) throw failure;
  }
}

/** The process-wide manager used by the default WSS lifecycle. */
export const WSSMAN = new WssManager();
