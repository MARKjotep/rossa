import { describe, expect, it } from "bun:test";
import { ManagedLifecycle } from "../../src/core/lifecycle";

type LifecycleBookkeeping = {
  active: number;
  forceClosers: Set<() => void | Promise<void>>;
};

describe("managed lifecycle lease churn", () => {
  it("releases repeated HTTP-style leases without retaining counters or force closers", async () => {
    const lifecycle = new ManagedLifecycle();
    const bookkeeping = lifecycle as unknown as LifecycleBookkeeping;
    const fakeServer = { stop: () => Promise.resolve(true) } as unknown as Bun.Server<any>;
    lifecycle.start(fakeServer);

    const baselineActive = bookkeeping.active;
    const baselineForceClosers = bookkeeping.forceClosers.size;
    let forceCloseCalls = 0;

    expect(baselineActive).toBe(0);
    expect(baselineForceClosers).toBe(0);

    for (let index = 0; index < 1_000; index += 1) {
      const lease = lifecycle.trackWork();
      lease.onForceClose(() => { forceCloseCalls += 1; });

      expect(bookkeeping.active).toBe(baselineActive + 1);
      expect(bookkeeping.forceClosers.size).toBe(baselineForceClosers + 1);

      lease.release();
      lease.release();

      expect(bookkeeping.active).toBe(baselineActive);
      expect(bookkeeping.forceClosers.size).toBe(baselineForceClosers);
    }

    await lifecycle.shutdown({ timeoutMs: 100 });

    expect(lifecycle.state).toBe("stopped");
    expect(bookkeeping.active).toBe(baselineActive);
    expect(bookkeeping.forceClosers.size).toBe(baselineForceClosers);
    expect(forceCloseCalls).toBe(0);
  });
});
