import { expect, test } from "bun:test";
import { COMPRESSION_FIXTURE_MIN_BYTES, createGuardedJsonApp, createListenerFixture, guardCounts, guardedJsonRequest, type FixtureConfig, type Workload } from "./fixtures";

function expectedGuardTrace(count: number, prefix: "global" | "local"): string[] {
  const beforeOrder = prefix === "global" ? [...Array.from({ length: count }, (_, index) => count - index)] : [...Array.from({ length: count }, (_, index) => index + 1)];
  return [
    ...beforeOrder.map((index) => `${prefix}-${index}:before`),
    ...beforeOrder.reverse().map((index) => `${prefix}-${index}:after`),
  ];
}

async function checkResponse(response: Response, workload: Workload, framework: string): Promise<void> {
  expect(response.status).toBe(workload.expectedStatus ?? 200);
  expect(await response.text()).toBe(workload.expectedBody ?? workload.expected ?? "");
  if (workload.expectedContentType) {
    const actual = response.headers.get("content-type") ?? "";
    // Hono/Elysia format charset capitalization and spacing differently while
    // retaining the same media type and UTF-8 semantics.
    const mediaType = (value: string) => value.split(";", 1)[0]!.trim().toLowerCase();
    expect(mediaType(actual)).toBe(mediaType(workload.expectedContentType));
  }
  for (const [name, value] of Object.entries(workload.expectedHeaders ?? {})) {
    expect(response.headers.get(name)).toBe(value);
  }
  if (framework === "rossa" && workload.path === "/guards") {
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBe(String(Buffer.byteLength(workload.expectedBody ?? "")));
  }
}

async function runFixture(config: FixtureConfig): Promise<{ workloads: readonly Workload[]; guardTrace?: string[] }> {
  const fixture = await createListenerFixture(config);
  const server = fixture.listen();
  try {
    for (const workload of fixture.workloads) {
      const response = await fetch(new URL(workload.path, server.url), {
        method: workload.method ?? "GET",
        headers: { "accept-encoding": "identity", ...workload.requestHeaders },
        ...(workload.body === undefined ? {} : { body: workload.body }),
      });
      await checkResponse(response, workload, config.framework);
    }
  } finally {
    await server.stop();
  }
  return { workloads: fixture.workloads, ...(fixture.guardTrace === undefined ? {} : { guardTrace: fixture.guardTrace }) };
}

for (const count of guardCounts) {
  test(`guarded JSON fixture emits the same identity response with ${count} global guards`, async () => {
    const trace: string[] = [];
    const app = createGuardedJsonApp(count, trace);
    const url = new URL(guardedJsonRequest.path, "http://localhost");
    const response = await app.test(new Request(url, { method: guardedJsonRequest.method, headers: { "accept-encoding": "identity" } }));
    await checkResponse(response, guardedJsonRequest, "rossa");
    expect(trace).toEqual(expectedGuardTrace(count, "global"));
  });

  test(`global guard fixture serves an equivalent real listener response (${count})`, async () => {
    const { workloads, guardTrace } = await runFixture({ framework: "rossa", scenario: "guarded-json", settings: { guardCount: count }, traceGuards: true });
    expect(workloads).toHaveLength(1);
    expect(guardTrace).toEqual(expectedGuardTrace(count, "global"));
  });

  test(`local guard fixture serves an equivalent real listener response (${count})`, async () => {
    const { guardTrace } = await runFixture({ framework: "rossa", scenario: "local-guarded-json", settings: { guardCount: count }, traceGuards: true });
    expect(guardTrace).toEqual(expectedGuardTrace(count, "local"));
  });
}

for (const scenario of ["plain-text", "fixed-json", "cached-json", "dynamic-json", "unguarded-json", "async-text", "mixed"] as const) {
  test(`Rossa listener matches fixture expectations for ${scenario}`, async () => {
    const { workloads } = await runFixture({ framework: "rossa", scenario });
    expect(workloads.length).toBeGreaterThan(0);
  });
}

for (const framework of ["raw-bun-fetch", "raw-bun-native", "elysia", "hono"] as const) {
  test(`${framework} listener supports the fixed JSON control`, async () => {
    const { workloads } = await runFixture({ framework, scenario: "fixed-json" });
    expect(workloads).toHaveLength(1);
  });

  test(`${framework} listener runs the guarded JSON and async controls`, async () => {
    if (framework === "elysia" || framework === "hono") {
      for (const scenario of ["guarded-json", "local-guarded-json", "mixed"] as const) {
        await expect(createListenerFixture({ framework, scenario })).rejects.toThrow(`Unsupported HTTP fixture: ${framework}/${scenario}`);
      }
    } else {
      const guarded = await runFixture({ framework, scenario: "guarded-json", settings: { guardCount: 5 } });
      expect(guarded.workloads[0]?.expectedHeaders).toEqual({ "x-guard-count": "5" });
      await runFixture({ framework, scenario: "local-guarded-json", settings: { guardCount: 5 } });
      await runFixture({ framework, scenario: "mixed" });
    }
    await runFixture({ framework, scenario: "async-text" });
    await runFixture({ framework, scenario: "dynamic-json" });
  });

  test(`${framework} route-count listener resolves overlapping method rows`, async () => {
    const fixture = await createListenerFixture({ framework, scenario: "route-count", settings: { routeCount: 10, overlapMethods: true } });
    const server = fixture.listen();
    try {
      for (const workload of fixture.workloads) {
        const response = await fetch(new URL(workload.path, server.url), { method: workload.method ?? "GET" });
        expect(response.status).toBe(workload.expectedStatus ?? 200);
        expect(await response.text()).toBe(workload.expectedBody ?? "");
      }
    } finally {
      await server.stop();
    }
  });

  test(`${framework} compression listener returns the selected encoding at the policy threshold`, async () => {
    for (const encoding of ["identity", "gzip", "br"] as const) {
      await runFixture({ framework, scenario: "compression", settings: { size: COMPRESSION_FIXTURE_MIN_BYTES, encoding } });
    }
  });
}

test("fixed JSON peer serves the declared JSON body on repeated requests", async () => {
  const fixture = await createListenerFixture({ framework: "raw-bun-fetch", scenario: "fixed-json" });
  const server = fixture.listen();
  let bodies: string[] = [];
  try {
    for (let index = 0; index < 2; index += 1) {
      const response = await fetch(new URL("/json", server.url));
      expect(response.headers.get("content-type")).toContain("application/json");
      bodies.push(await response.text());
    }
  } finally {
    await server.stop();
  }
  expect(bodies).toEqual(['{"ok":true,"value":42}', '{"ok":true,"value":42}']);
});

for (const framework of ["rossa", "raw-bun-fetch", "raw-bun-native", "elysia", "hono"] as const) {
  test(`${framework} exposes a gated server-side connection identifier`, async () => {
    const fixture = await createListenerFixture({ framework, scenario: "plain-text" });
    const server = fixture.listen();
    try {
      const normal = await fetch(new URL("/plain", server.url));
      expect(normal.headers.get("x-fixture-connection-id")).toBeNull();
      const qualified = await fetch(new URL("/plain", server.url), { headers: { "x-fixture-connection-id": "1" } });
      const repeated = await fetch(new URL("/plain", server.url), { headers: { "x-fixture-connection-id": "1" } });
      const firstId = qualified.headers.get("x-fixture-connection-id");
      expect(firstId).not.toBeNull();
      expect(repeated.headers.get("x-fixture-connection-id")).toBe(firstId);
    } finally {
      await server.stop();
    }
  });
}

for (const routeCount of [1, 10, 100, 500] as const) {
  test(`Rossa route-count fixture hits early, middle, late, miss and overlapping methods (${routeCount})`, async () => {
    const fixture = await createListenerFixture({ framework: "rossa", scenario: "route-count", settings: { routeCount, overlapMethods: true } });
    expect(fixture.workloads.map(({ method }) => method)).toEqual(["GET", "POST", "GET", "POST", "GET", "POST", "GET", "POST"]);
    const server = fixture.listen();
    try {
      for (const workload of fixture.workloads) {
        const response = await fetch(new URL(workload.path, server.url), { method: workload.method ?? "GET" });
        expect(response.status).toBe(workload.expectedStatus ?? 200);
        expect(await response.text()).toBe(workload.expectedBody ?? "");
      }
    } finally {
      await server.stop();
    }
  });
}

for (const size of [512, 1024, 2048] as const) {
  for (const encoding of ["identity", "gzip", "br"] as const) {
    test(`Rossa compression input ${size} bytes with ${encoding}`, async () => {
      const config: FixtureConfig = { framework: "rossa", scenario: "compression", settings: { size, encoding } };
      const fixture = await createListenerFixture(config);
      const server = fixture.listen();
      try {
        const [workload] = fixture.workloads;
        const response = await fetch(new URL(workload!.path, server.url), { headers: workload!.requestHeaders ?? {} });
        expect(response.status).toBe(200);
        expect(await response.text()).toBe("x".repeat(size));
        // The default policy keeps bodies below the shared 2 KiB threshold
        // identity when identity is acceptable; the boundary compresses.
        const compressed = encoding !== "identity" && size >= COMPRESSION_FIXTURE_MIN_BYTES;
        expect(response.headers.get("content-encoding")).toBe(compressed ? encoding : null);
        expect(workload!.expectedHeaders?.["content-encoding"]).toBe(compressed ? encoding : undefined);
        if (!compressed) {
          expect(response.headers.get("content-length")).toBe(String(size));
        }
      } finally {
        await server.stop();
      }
    });
  }
}

test("compression fixture defaults to a body at the 2 KiB policy threshold", async () => {
  const fixture = await createListenerFixture({ framework: "rossa", scenario: "compression" });
  const [workload] = fixture.workloads;
  expect(workload!.path).toBe(`/compression/${COMPRESSION_FIXTURE_MIN_BYTES}`);
  expect(workload!.expectedBody?.length).toBe(COMPRESSION_FIXTURE_MIN_BYTES);
});

test("compression fixture keeps a 1024-byte body identity below the 2 KiB threshold", async () => {
  const fixture = await createListenerFixture({ framework: "rossa", scenario: "compression", settings: { size: 1024, encoding: "br" } });
  const [workload] = fixture.workloads;
  expect(workload!.expectedHeaders?.["content-encoding"]).toBeUndefined();
  const server = fixture.listen();
  try {
    const response = await fetch(new URL(workload!.path, server.url), { headers: workload!.requestHeaders ?? {} });
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBe("1024");
    expect(await response.text()).toBe("x".repeat(1024));
  } finally {
    await server.stop();
  }
});

test("unguarded JSON fixture matches the raw control and carries no guard work", async () => {
  for (const framework of ["rossa", "raw-bun-fetch"] as const) {
    const fixture = await createListenerFixture({ framework, scenario: "unguarded-json" });
    expect(fixture.workloads).toEqual([{ path: "/unguarded", method: "GET", expectedStatus: 200, expectedBody: '{"ok":true,"value":42}', expectedContentType: "application/json; charset=utf-8" }]);
    const server = fixture.listen();
    try {
      const response = await fetch(new URL("/unguarded", server.url), { headers: { "accept-encoding": "identity" } });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('{"ok":true,"value":42}');
      expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
      // No connection-id guard means the harness header is never added, even
      // when the generator asks for it; that proves the guard is absent.
      expect(response.headers.get("x-fixture-connection-id")).toBeNull();
      const qualified = await fetch(new URL("/unguarded", server.url), { headers: { "x-fixture-connection-id": "1" } });
      expect(qualified.headers.get("x-fixture-connection-id")).toBeNull();
    } finally {
      await server.stop();
    }
  }
});

test("unguarded JSON is limited to the frameworks that can omit the guard", async () => {
  for (const framework of ["raw-bun-native", "elysia", "hono"] as const) {
    await expect(createListenerFixture({ framework, scenario: "unguarded-json" })).rejects.toThrow(`Unsupported HTTP fixture: ${framework}/unguarded-json`);
  }
  await expect(createListenerFixture({ framework: "rossa", scenario: "unguarded-json" })).resolves.toBeDefined();
  await expect(createListenerFixture({ framework: "raw-bun-fetch", scenario: "unguarded-json" })).resolves.toBeDefined();
})

test("fixture rejects unsupported framework and scenario combinations with an explicit error", async () => {
  await expect(createListenerFixture({ framework: "rossa", scenario: "not-a-scenario" })).rejects.toThrow("Unsupported HTTP fixture: rossa/not-a-scenario");
});
