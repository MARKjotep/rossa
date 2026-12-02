import { Methods, Rossa, SessionAuthInterface, route, session } from "../../src/index";
import type { ctx } from "../../src/index";
import { createRedisSessionStore } from "../../src/adapters";
import { createRedisClient } from "../../src/db";

const [redisUrl, namespace, secret] = Bun.argv.slice(2);
if (!redisUrl || !namespace || !secret) throw new Error("expected Redis URL, namespace, and session secret");
const connection = await createRedisClient(redisUrl, { autoReconnect: false });
const auth = new SessionAuthInterface<Record<string, any>>(
  { COOKIE_SECURE: false },
  secret,
  createRedisSessionStore<Record<string, any>>(connection.client, namespace),
);

@route("/")
class SessionProcessController extends Methods {
  async get({ req, res, session: current }: ctx): Promise<Response> {
    const action = new URL(req.url).searchParams.get("action");
    if (action === "login") {
      (current as any).marker = "shared";
      return res.json({ ok: true });
    }
    if (action === "rotate") {
      await current!.rotate();
      return res.json({ ok: true });
    }
    if (action === "revoke") {
      await current!.clear();
      return res.json({ ok: true });
    }
    return res.json({ found: current!.isFound, ...(current!.isFound ? { marker: current!.data.marker } : {}) });
  }
}

const app = new Rossa();
app.use(session(auth));
app.register(SessionProcessController);
const server = app.serve({ hostname: "127.0.0.1", port: 0, fn: () => {} });
console.log(JSON.stringify({ url: `http://127.0.0.1:${server.port}` }));

process.on("SIGTERM", async () => {
  await server.stop(true);
  connection.close();
  process.exit(0);
});
