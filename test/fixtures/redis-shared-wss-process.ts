import { createRedisBroadcastTransport, createRedisPresenceStore } from "../../src/adapters";
import { createRedisClient } from "../../src/db";
import { Rossa, Websocket, wss } from "../../src/index";
import type { wssMessage } from "../../src/index";

const [redisUrl, tenantId, room] = Bun.argv.slice(2);
if (!redisUrl || !tenantId || !room) throw new Error("expected redis URL, tenant and room");
const redisEndpoint = redisUrl as string;
const tenant = tenantId as string;
const logicalRoom = room as string;

// The app owns all three connections. Rossa receives capability adapters but
// never closes these caller-owned clients during server shutdown.
const command = await createRedisClient(redisEndpoint, { autoReconnect: false });
const publisher = await createRedisClient(redisEndpoint, { autoReconnect: false });
const subscriber = await createRedisClient(redisEndpoint, { autoReconnect: false });
const instanceId = crypto.randomUUID();

@wss("/shared-wss")
class SharedWssController extends Websocket {
  override async open() {
    this.manager.setSharedTopicConfig(tenant, logicalRoom, { presence: { join: false, leave: false, snapshot: true } });
    await this.manager.subscribeShared(tenant, logicalRoom);
  }

  override async message({ json }: wssMessage) {
    if (json.type === "broadcast") {
      await this.manager.broadcastShared(tenant, [logicalRoom], json.frame);
    } else if (json.type === "list") {
      const members = await this.manager.membersShared(tenant, logicalRoom);
      this.ws.send(JSON.stringify({ instances: members.map(member => member.instanceId) }));
    }
  }
}

const app = new Rossa();
app.registerWSS(SharedWssController);
const server = app.serve(
  { hostname: "127.0.0.1", port: 0, fn: () => {} },
  {
    sharedState: {
      presenceStore: createRedisPresenceStore(command.client, "wss-integration"),
      broadcastTransport: createRedisBroadcastTransport(publisher.client, subscriber.client),
      instanceId,
      leaseTtlMs: 3_000,
      renewIntervalMs: 750,
    },
  },
);

console.log(JSON.stringify({ url: `ws://127.0.0.1:${server.port}/shared-wss`, instanceId, pid: process.pid }));
