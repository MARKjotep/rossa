import { expect, test } from "bun:test";
import { createListenerFixture } from "./fixtures";
import { peerWorkloadScenarios, type PeerScenario } from "./peer-fixture";

const frameworks = ["rossa", "raw-bun-fetch", "raw-bun-native", "elysia", "hono"] as const;
const scenarios = Object.values(peerWorkloadScenarios) as PeerScenario[];

for (const framework of frameworks) {
  for (const scenario of scenarios) {
    test(`${framework} serves ${scenario} with opt-in socket sampling`, async () => {
      const fixture = await createListenerFixture({ framework, scenario });
      expect(fixture.workloads).toHaveLength(1);
      const workload = fixture.workloads[0]!;
      const server = fixture.listen();
      try {
        const url = new URL(workload.path, server.url);
        const normal = await fetch(url);
        expect(normal.status).toBe(workload.expectedStatus ?? 200);
        expect(normal.headers.get("content-type")?.split(";")[0]?.toLowerCase())
          .toBe(workload.expectedContentType);
        expect(normal.headers.get("x-fixture-connection-id")).toBeNull();
        expect(await normal.text()).toBe(workload.expectedBody!);

        const sampled = await fetch(url, { headers: { "x-fixture-connection-id": "1" } });
        expect(sampled.status).toBe(workload.expectedStatus ?? 200);
        expect(sampled.headers.get("content-type")?.split(";")[0]?.toLowerCase())
          .toBe(workload.expectedContentType);
        const [address, port] = JSON.parse(sampled.headers.get("x-fixture-connection-id") ?? "[]");
        expect(address).toBe("127.0.0.1");
        expect(port).toBeGreaterThan(0);
        expect(await sampled.text()).toBe(workload.expectedBody!);
      } finally {
        await server.stop();
      }
    });
  }
}
