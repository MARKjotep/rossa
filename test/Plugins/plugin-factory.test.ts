import { expect, it, spyOn } from "bun:test";
import { Rossa, createPlugin, createServiceToken, healthPlugin, requestLoggingPlugin } from "../../src";

it("uses typed factory options and initializes a reused plugin independently in each app", async () => {
  const service = createServiceToken<{ label: string }>("factory service");
  const values: { label: string }[] = [];
  const disposed: { label: string }[] = [];
  const configure = createPlugin<{ label: string }>((context, options) => {
    const value = { label: options.label };
    values.push(value);
    context.provide(service, value);
    return () => { disposed.push(value); };
  }, { id: "configured" });

  const plugin = configure({ label: "shared configuration" });
  const first = new Rossa().usePlugin(plugin);
  const second = new Rossa().usePlugin(plugin);
  expect(values).toEqual([]);
  try {
    await first.start({ hostname: "127.0.0.1", port: 0, fn() {} });
    await second.start({ hostname: "127.0.0.1", port: 0, fn() {} });
    expect(values).toEqual([{ label: "shared configuration" }, { label: "shared configuration" }]);
    expect(values[0]).not.toBe(values[1]);
  } finally {
    await first.lifecycle.shutdown();
    await second.lifecycle.shutdown();
  }
  expect(disposed).toEqual(values);
});

it("leaves nothing registered when a plugin batch contains a duplicate", () => {
  const app = new Rossa();
  const create = createPlugin(() => {}, { id: "duplicate" });
  expect("registerPlugin" in app).toBe(false);
  expect(() => app.usePlugin(create(), create())).toThrow("Duplicate Rossa plugin id");
  expect(app.usePlugin(create())).toBe(app);
});

it("installs the opt-in liveness route and request logger on startup", async () => {
  const app = new Rossa().usePlugin(
    healthPlugin({ path: "/live" }),
    requestLoggingPlugin("example"),
  );
  const log = spyOn(console, "log").mockImplementation(() => {});
  try {
    expect(() => app.serve({ port: 0 })).toThrow("app.start");
    const server = await app.start({ hostname: "127.0.0.1", port: 0, fn() {} });
    const response = await fetch(new URL("/live", server.url));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
    expect(log.mock.calls.some(([message]) =>
      typeof message === "string" && message.startsWith("GET /live ") && message.endsWith(" | example")
    )).toBe(true);
    expect(() => app.usePlugin(healthPlugin())).toThrow("before the app starts");
  } finally {
    await app.lifecycle.shutdown();
    log.mockRestore();
  }
});
