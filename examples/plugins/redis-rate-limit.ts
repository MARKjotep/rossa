import {
  createPlugin,
  createRedisClient,
  createRedisRateLimitStore,
  createServiceToken,
  Methods,
  rateLimit,
  Rossa,
  route,
  use,
} from "../../src/index";
import type { ctx, RedisConnection } from "../../src/index";

const redis = createServiceToken<RedisConnection>("Redis connection");

const redisPlugin = createPlugin<{ url: string }>(async (context, { url }) => {
  const connection = await createRedisClient(url);
  try {
    context.provide(redis, connection);
  } catch (error) {
    connection.close();
    throw error;
  }
  return () => connection.close();
}, { id: "redis" });

const limitedEndpointPlugin = createPlugin<{ namespace: string }>((context, { namespace }) => {
  // Resolve the Redis service once. Only this endpoint uses the resulting guard.
  const { client } = context.require(redis);
  const store = createRedisRateLimitStore(client, namespace);

  @route("/limited")
  class LimitedController extends Methods {
    @use(rateLimit({ store, max: 3, windowMs: 60_000 }))
    get({ res }: ctx): Response {
      return res.json({ ok: true });
    }
  }

  context.registerController(LimitedController);
}, { id: "limited-endpoint", dependencies: ["redis"] });

const app = new Rossa().usePlugin(
  limitedEndpointPlugin({
    namespace: process.env.ROSSA_RATE_LIMIT_NAMESPACE ?? `plugin-example-${crypto.randomUUID()}`,
  }),
  redisPlugin({ url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379" }),
);
await app.start({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? "3003"),
  fn(_port, server) {
    console.info(`Redis rate-limit example listening at ${server.url}`);
  },
});

async function shutdown() {
  try {
    await app.lifecycle.shutdown();
  } catch (error) {
    console.error("Example shutdown failed", error);
    process.exitCode = 1;
  }
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
