/** A binding is private to the Worker; never expose its fetch directly to clients. */
export interface RoomNamespace {
  idFromName(name: string): unknown;
  get(id: any): { fetch(request: Request): Promise<Response> };
}
export interface RoomIdentity { tenant: string; room: string; principal: string; route: string }
export interface RoomSocket extends WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
export interface RoomState {
  acceptWebSocket(socket: RoomSocket): void;
  getWebSockets(): RoomSocket[];
}
interface Attachment { version: 1; identity: RoomIdentity }
function validIdentity(value: any): value is RoomIdentity {
  return value && [value.tenant, value.room, value.principal, value.route].every(v => typeof v === "string" && v.length > 0 && v.length <= 512);
}
function attachment(socket: RoomSocket): Attachment | undefined {
  try {
    const value = socket.deserializeAttachment() as Attachment | null;
    if (value?.version === 1 && validIdentity(value.identity)) return value;
  } catch { /* invalid attachment */ }
  try { socket.close(1008, "Invalid connection state"); } catch { /* already closed */ }
  return undefined;
}
/** Injective routing key, independent of client-supplied headers. */
export function roomKey(tenant: string, room: string): string { return JSON.stringify([tenant, room]); }

/**
 * One Durable Object per tenant/room. Broadcast includes the publisher. The
 * default maximum inbound frame is 1 MiB; override maxMessageBytes or capacity.
 * Bind this class privately and invoke it only through the Worker adapter.
 */
export class WorkerRoom {
  protected readonly maxMessageBytes: number = 1024 * 1024;
  protected readonly capacity: number = 100;
  constructor(protected readonly state: RoomState, _env: unknown) {}
  async fetch(request: Request): Promise<Response> {
    let identity: unknown;
    try { identity = JSON.parse(decodeURIComponent(request.headers.get("x-rossa-room") ?? "")); } catch { return new Response(null, { status: 400 }); }
    if (!validIdentity(identity)) return new Response(null, { status: 400 });
    if (this.state.getWebSockets().length >= this.capacity) return new Response(null, { status: 429 });
    const Pair = (globalThis as unknown as { WebSocketPair: new () => { 0: WebSocket; 1: RoomSocket } }).WebSocketPair;
    const pair = new Pair();
    pair[1].serializeAttachment({ version: 1, identity });
    this.state.acceptWebSocket(pair[1]);
    try { await this.open(pair[1], identity); }
    catch { try { pair[1].close(1011, "Open failed"); } catch {} return new Response(null, { status: 500 }); }
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }
  protected open(_socket: RoomSocket, _identity: RoomIdentity): void | Promise<void> {}
  protected close(_socket: RoomSocket, _identity: RoomIdentity, _code: number, _reason: string): void | Promise<void> {}
  protected message(socket: RoomSocket, _identity: RoomIdentity, message: string | ArrayBuffer): void | Promise<void> { this.broadcast(message); }
  protected broadcast(message: string | ArrayBuffer): void {
    for (const peer of this.state.getWebSockets()) {
      if (!attachment(peer)) continue;
      try { peer.send(message); } catch { /* recipient disconnected */ }
    }
  }
  async webSocketMessage(socket: RoomSocket, message: string | ArrayBuffer): Promise<void> {
    const metadata = attachment(socket);
    if (!metadata) return;
    const size = typeof message === "string" ? new TextEncoder().encode(message).byteLength : message.byteLength;
    if (size > this.maxMessageBytes) { socket.close(1009, "Message too large"); return; }
    try { await this.message(socket, metadata.identity, message); }
    catch { try { socket.close(1011, "Message handler failed"); } catch {} }
  }
  async webSocketClose(socket: RoomSocket, code: number, reason: string): Promise<void> {
    const metadata = attachment(socket);
    if (metadata) await this.close(socket, metadata.identity, code, reason);
    try { socket.close(code, reason); } catch { /* already closed */ }
  }
  webSocketError(socket: RoomSocket): void { try { socket.close(1011, "Socket error"); } catch { /* already closed */ } }
}
