import { expect, test } from "bun:test";
import { createWorker, type WorkerContext } from "../../src/cloudflare/worker";
import { Methods, route, createGuard } from "../../src/router/portable";
import { createPlugin } from "../../src/plugins/portable";

let itemCalls = 0;
@route('/item/:id')
class Item extends Methods {
  get(context: WorkerContext<{ value: string }, object>) {
    itemCalls++;
    return context.res.setCookie('a', '1').setCookie('b', '2').text(`${context.params.id}:${context.bindings.value}`);
  }
}
class Fallback extends Methods { get() { return new Response('fallback', { status: 404 }); } }
const call = (worker: ReturnType<typeof createWorker<{ value: string }, object>>, path: string, method = 'GET', value = 'v') => worker.fetch(new Request(`https://example.test${path}`, { method }), { value }, {});

test('shared routing, guards, fallback, HEAD, 405 and concurrent request isolation', async () => {
  let setups = 0;
  const worker = createWorker<{ value: string }, object>(app => {
    app.use(createGuard(async (context, next) => context.req.headers.has('deny') ? context.res.null(403) : next())());
    app.usePlugin(createPlugin(() => { setups++; }, { id: 'one' })());
    app.register(Item); app.registerFallback(Fallback);
  }, { methodNotAllowed: true });
  const [a, b] = await Promise.all([call(worker, '/item/a', 'GET', 'x'), call(worker, '/item/b', 'GET', 'y')]);
  expect(await a.text()).toBe('a:x'); expect(await b.text()).toBe('b:y'); expect(setups).toBe(1);
  expect(a.headers.getSetCookie()).toHaveLength(2);
  expect(await (await call(worker, '/item/a', 'HEAD')).text()).toBe('');
  const invalid = await call(worker, '/item/a', 'POST'); expect(invalid.status).toBe(405); expect(invalid.headers.get('allow')).toContain('GET');
  expect(await (await call(worker, '/missing')).text()).toBe('fallback');
  const callsBeforeDenial = itemCalls;
  expect((await worker.fetch(new Request('https://example.test/item/a', { headers: { deny: '1' } }), { value: 'x' }, {})).status).toBe(403);
  expect(itemCalls).toBe(callsBeforeDenial);
});

test('failed startup cleans up once and returns generic 503', async () => {
  let cleanup = 0;
  const worker = createWorker(app => { app.usePlugin(
    createPlugin(() => () => { cleanup++; }, { id: 'a' })(),
    createPlugin(() => { throw Error('secret'); }, { id: 'b', dependencies: ['a'] })(),
  ); });
  const results = await Promise.all([worker.fetch(new Request('https://example.test/'), {}, {}), worker.fetch(new Request('https://example.test/'), {}, {})]);
  expect(results.map(x => x.status)).toEqual([503, 503]); expect(await results[0]!.text()).toBe('Service Unavailable'); expect(cleanup).toBe(1);
});

test('operation validation, explicit HEAD, cancellation and plugin routes', async () => {
  const { operation } = await import('../../src/contracts/operation.contract');
  const { z } = await import('../../src/index');
  let calls = 0;
  @route('/limited')
  class Limited extends Methods {
    @operation({ operationId: 'workerLimited', body: { required: true, maxBytes: 2, content: { 'application/json': { codec: 'json', schema: z.object({ ok: z.boolean() }) } } }, responses: { '200': { description: 'ok' } }, security: [] })
    post() { calls++; return new Response('unexpected'); }
    head() { return new Response(null, { status: 204, headers: { 'x-explicit': 'yes' } }); }
  }
  const worker = createWorker(app => { app.usePlugin(createPlugin(context => { context.registerController(Limited); }, { id: 'routes' })()); });
  const request = (body: string) => worker.fetch(new Request('https://example.test/limited', { method: 'POST', headers: { 'content-type': 'application/json' }, body }), {}, {});
  expect((await request('{')).status).toBe(400);
  expect((await request('123')).status).toBe(413);
  expect(calls).toBe(0);
  const head = await worker.fetch(new Request('https://example.test/limited', { method: 'HEAD' }), {}, {});
  expect(head.status).toBe(204); expect(head.headers.get('x-explicit')).toBe('yes');
  const controller = new AbortController(); controller.abort();
  const cancelled = await worker.fetch(new Request('https://example.test/limited', { signal: controller.signal }), {}, {});
  expect(cancelled.status).toBe(499);
});
