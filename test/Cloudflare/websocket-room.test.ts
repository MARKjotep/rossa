import { describe, expect, it } from 'bun:test';
import { roomKey } from '../../src/cloudflare/rooms';

describe('Workers room routing', () => {
  it('uses unambiguous tenant and room keys', () => {
    expect(roomKey('a:b', 'c')).not.toBe(roomKey('a', 'b:c'));
    expect(roomKey('a', 'same')).not.toBe(roomKey('b', 'same'));
    expect(roomKey('tenant', 'room')).toBe(roomKey('tenant', 'room'));
  });
});

import { WorkerRoom } from '../../src/cloudflare/rooms';
import type { RoomSocket, RoomState } from '../../src/cloudflare/rooms';

describe('Workers room lifecycle', () => {
  it('rejects capacity before allocating a socket', async () => {
    class FullRoom extends WorkerRoom { protected override readonly capacity = 0; }
    const state: RoomState = { getWebSockets: () => [], acceptWebSocket: () => { throw new Error('unexpected'); } };
    const result = await new FullRoom(state, {}).fetch(new Request('https://room/', { headers: { 'x-rossa-room': encodeURIComponent(JSON.stringify({ tenant: 'a', room: 'b', principal: 'c', route: 'd' })) } }));
    expect(result.status).toBe(429);
  });
  it('notifies the close hook with restored identity', async () => {
    let observed = '';
    class ObservedRoom extends WorkerRoom {
      protected override close(_socket: RoomSocket, identity: import('../../src/cloudflare/rooms').RoomIdentity, code: number) { observed = `${identity.principal}:${code}`; }
    }
    const socket = { deserializeAttachment: () => ({ version: 1, identity: { tenant: 'a', room: 'b', principal: 'c', route: 'd' } }), close: () => {} } as unknown as RoomSocket;
    const state: RoomState = { getWebSockets: () => [], acceptWebSocket: () => {} };
    await new ObservedRoom(state, {}).webSocketClose(socket, 1000, 'done');
    expect(observed).toBe('c:1000');
  });
  it('closes corrupt attachments and oversized messages', async () => {
    const closed: number[] = [];
    let value: unknown = { version: 2 };
    const socket = { deserializeAttachment: () => value, close: (code: number) => closed.push(code) } as unknown as RoomSocket;
    const state: RoomState = { getWebSockets: () => [], acceptWebSocket: () => {} };
    const room = new WorkerRoom(state, {});
    await room.webSocketMessage(socket, 'ignored');
    value = { version: 1, identity: { tenant: 'a', room: 'b', principal: 'c', route: 'd' } };
    await room.webSocketMessage(socket, 'x'.repeat(1024 * 1024 + 1));
    expect(closed).toEqual([1008, 1009]);
  });
});
