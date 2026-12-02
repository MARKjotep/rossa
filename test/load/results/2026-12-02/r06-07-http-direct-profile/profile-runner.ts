import { createGuard, Methods, responseSchema, Rossa, route, use, z } from "../../../../../src/index";
import type { ctx } from "../../../../../src/http/ctx";

const selected = process.argv[2];
if (selected !== "json-route" && selected !== "buffered-validation") {
  throw new Error("Select json-route or buffered-validation");
}

const outputSchema = z.object({ id: z.string(), q: z.string(), active: z.boolean() });

@route("/profile/items/:id")
class JsonRoute extends Methods {
  get({ params, req, res }: ctx): Response {
    return res.json({ id: params.id, q: req.query.q, active: true });
  }
}

@route("/profile/validated")
@use(responseSchema({ 200: outputSchema }))
class BufferedValidationRoute extends Methods {
  get({ res }: ctx): Response {
    return res.json({ id: "item-7", q: "blue", active: true });
  }
}

const passThroughGuard = createGuard(async (_context, next) => next());
const app = new Rossa({ Encoding: "none" });
app.use(passThroughGuard(), passThroughGuard(), passThroughGuard());
app.register(JsonRoute, BufferedValidationRoute);

const path = selected === "json-route"
  ? "/profile/items/item-7?q=blue"
  : "/profile/validated";
const expected = '{"id":"item-7","q":"blue","active":true}';
const request = new Request(`http://localhost${path}`);
const warmupRequests = 500;
const measuredRequests = 3_000;

async function one(): Promise<void> {
  const response = await app.test(request);
  if (response.status !== 200) throw new Error(`${selected}: unexpected status ${response.status}`);
  const body = await response.text();
  if (body !== expected) throw new Error(`${selected}: unexpected body ${body}`);
}

for (let index = 0; index < warmupRequests; index += 1) await one();
const cpuBefore = process.cpuUsage();
const rssBefore = process.memoryUsage().rss;
const started = performance.now();
for (let index = 0; index < measuredRequests; index += 1) await one();
const elapsedMs = performance.now() - started;
const cpu = process.cpuUsage(cpuBefore);
const rssAfter = process.memoryUsage().rss;

console.log(JSON.stringify({
  case: selected,
  runtime: Bun.version,
  warmupRequests,
  measuredRequests,
  concurrency: 1,
  expectedStatus: 200,
  expectedBody: expected,
  elapsedMs: Number(elapsedMs.toFixed(3)),
  requestsPerSecond: Number((measuredRequests / (elapsedMs / 1_000)).toFixed(2)),
  processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(3)),
  rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
  rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
}));
