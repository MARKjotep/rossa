import { expect, test } from "bun:test";
import { createWorker, type WorkerContext } from "../../src/cloudflare/worker";
import { Methods, route } from "../../src/router/portable";

let cleanup = 0;
let intervalCalls = 0;
@route('/events')
class Events extends Methods {
  get() { return new Response('ordinary'); }
  event({ res }: WorkerContext<object, object>) {
    return res.event.asyncStream(async function* () {
      try { yield 'héllo'; yield 'second'; } finally { cleanup++; }
    });
  }
}
@route('/interval')
class Interval extends Methods {
  event({ res }: WorkerContext<object, object>) {
    return res.event.eStream(() => { intervalCalls++; return { id: 42, event: 'tick', retry: 1, data: '雪' }; }, { interval: 1, onCancel: () => { cleanup++; } });
  }
}
@route('/manual')
class Manual extends Methods {
  event({ res }: WorkerContext<object, object>) {
    return res.header({ 'x-accel-buffering': 'yes' }).event.readableStream(c => { c.enqueue('data: 雪\n\n'); }, () => { cleanup++; });
  }
}
const worker = createWorker(app => { app.register(Events); app.register(Interval); app.register(Manual); });
const request = (path: string, event = true) => worker.fetch(new Request(`https://example.test${path}`, { headers: event ? { accept: 'text/event-stream' } : {} }), {}, {});

test('EVENT routing, incremental UTF-8 and generator cancellation', async () => {
  cleanup = 0;
  expect(await (await request('/events', false)).text()).toBe('ordinary');
  const response = await request('/events');
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  expect(response.headers.get('x-accel-buffering')).toBe('no');
  const reader = response.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: héllo\n\n');
  await reader.cancel();
  await Promise.resolve();
  expect(cleanup).toBe(1);
});

test('interval metadata and cancellation cleanup', async () => {
  cleanup = 0; intervalCalls = 0;
  const response = await request('/interval');
  const reader = response.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('retry: 2000\nid: 42\nevent: tick\ndata: 雪\n\n');
  await reader.cancel();
  expect(cleanup).toBe(1);
  expect(intervalCalls).toBe(1);
}, 5000);

test('manual string producer remains compatible and cancellation runs once', async () => {
  cleanup = 0;
  const response = await request('/manual');
  expect(response.headers.get('x-accel-buffering')).toBe('yes');
  const reader = response.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: 雪\n\n');
  await reader.cancel();
  expect(cleanup).toBe(1);
});

test('normal completion and producer errors propagate', async () => {
  const { PortableReq } = await import('../../src/http/req/portable');
  const { PortableRes } = await import('../../src/http/res/portable');
  const res = new PortableRes({}, new PortableReq(new Request('https://example.test/')));
  expect(await res.event.asyncStream(async function* () { yield 'done'; }).text()).toBe('data: done\n\n');
  const failed = res.event.asyncStream(async function* () { throw new Error('producer failure'); });
  await expect(failed.body!.getReader().read()).rejects.toThrow('producer failure');
});

test('slow reader bounds generator production', async () => {
  const { PortableReq } = await import('../../src/http/req/portable');
  const { PortableRes } = await import('../../src/http/res/portable');
  let produced = 0;
  const res = new PortableRes({}, new PortableReq(new Request('https://example.test/')));
  const response = res.event.asyncStream(async function* () { while (true) { produced++; yield produced; } });
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(produced).toBeLessThanOrEqual(1);
  const reader = response.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: 1\n\n');
  await reader.cancel();
});

test('cancellation during a pending generator await cleans up after it resolves', async () => {
  const { PortableReq } = await import('../../src/http/req/portable');
  const { PortableRes } = await import('../../src/http/res/portable');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let cleaned = 0;
  const res = new PortableRes({}, new PortableReq(new Request('https://example.test/')));
  const reader = res.event.asyncStream(async function* () {
    try { yield 'first'; await gate; yield 'second'; } finally { cleaned++; }
  }).body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: first\n\n');
  const pending = reader.read();
  await Promise.resolve();
  await reader.cancel();
  expect((await pending).done).toBe(true);
  release();
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(cleaned).toBe(1);
});

test('interval backpressure skips production and cancellation clears the timer', async () => {
  const { PortableReq } = await import('../../src/http/req/portable');
  const { PortableRes } = await import('../../src/http/res/portable');
  let calls = 0;
  let cancelled = 0;
  const res = new PortableRes({}, new PortableReq(new Request('https://example.test/')));
  const response = res.event.eStream(() => { calls++; return { data: calls.toString() }; }, { interval: 1, onCancel: () => { cancelled++; } });
  await new Promise(resolve => setTimeout(resolve, 2200));
  expect(calls).toBe(1);
  const reader = response.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: 1\n\n');
  await reader.cancel();
  await new Promise(resolve => setTimeout(resolve, 1100));
  expect(calls).toBe(1);
  expect(cancelled).toBe(1);
}, 6000);
