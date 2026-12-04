import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildOfferedReleases,
  expectedHeadersMatch,
  measurementWindow,
  mediaTypeEssence,
  offeredHeadroom,
  recordOfferedCompletion,
  runOfferedSchedule,
  runPaired,
  selectTelemetryBoundary,
  selectTelemetryPeak,
  orderVariantsForTrial,
  summarizeConnectionIds,
  summarizeMeasuredConnectionReuse,
  summarizeEventLoopLag,
  summarizeLatencies,
  summarizeLatencyOutliers,
  telemetrySnapshot,
  validateConfig,
  type OfferedScore,
} from "./paired-listener";

function config(overrides: Record<string, unknown> = {}) {
  return validateConfig({
    variants: [
      { id: "baseline", sourceRoot: process.cwd(), framework: "rossa", scenario: "guarded-json", guardCount: 0 },
      { id: "candidate", sourceRoot: process.cwd(), framework: "rossa", scenario: "guarded-json", guardCount: 5 },
    ],
    connectionPolicy: "keep-alive",
    warmupRequests: 2,
    warmupMs: 0,
    measurement: { requests: 8, concurrency: 2 },
    trials: 1,
    timeoutMs: 10_000,
    ...overrides,
  });
}

test("paired listener config accepts fixed concurrency and matched offered rate profiles", () => {
  expect(config().measurement).toEqual({ requests: 8, concurrency: 2 });
  expect(config({ measurement: { durationMs: 100, offeredRate: 20, maxInFlight: 2 } }).measurement)
    .toEqual({ durationMs: 100, offeredRate: 20, maxInFlight: 2 });
});

test("paired listener config retains all fixture settings", () => {
  const settings = { guardCount: 1, routeCount: 100, position: "late", method: "POST", overlapMethods: true, size: 2048, encoding: "br" } as const;
  expect(config({ variants: [
    { id: "baseline", sourceRoot: process.cwd(), framework: "rossa", scenario: "route-count", settings },
    { id: "candidate", sourceRoot: process.cwd(), framework: "rossa", scenario: "route-count", settings },
  ] }).variants[0]?.settings).toEqual(settings);
  expect(() => config({ variants: [
    { id: "baseline", sourceRoot: process.cwd(), framework: "rossa", scenario: "route-count", settings: { routeCount: 25 } },
    { id: "candidate", sourceRoot: process.cwd(), framework: "rossa", scenario: "route-count" },
  ] })).toThrow("routeCount is not a supported fixture setting");
});

test("paired listener config rejects duplicate ids and invalid trial orders", () => {
  expect(() => config({ variants: [
    { id: "same", sourceRoot: process.cwd(), framework: "rossa", scenario: "guarded-json" },
    { id: "same", sourceRoot: process.cwd(), framework: "rossa", scenario: "guarded-json" },
  ] })).toThrow("Duplicate variant id");
  expect(() => config({ trialOrder: ["unknown"] })).toThrow("trialOrder");
  expect(() => config({ balancedOrder: "yes" })).toThrow("balancedOrder");
  expect(config().balancedOrder).toBeUndefined();
});

test("balanced variant order rotates across trials while configured order remains the base", () => {
  const variants = [{ id: "a" }, { id: "b" }, { id: "c" }];
  expect(orderVariantsForTrial(variants, 1, true).map((item) => item.id)).toEqual(["a", "b", "c"]);
  expect(orderVariantsForTrial(variants, 2, true).map((item) => item.id)).toEqual(["b", "c", "a"]);
  expect(orderVariantsForTrial(variants, 3, true).map((item) => item.id)).toEqual(["c", "a", "b"]);
  expect(orderVariantsForTrial(variants, 4, true).map((item) => item.id)).toEqual(["a", "b", "c"]);
  expect(orderVariantsForTrial(variants, 2, false).map((item) => item.id)).toEqual(["a", "b", "c"]);
});

test("paired response validation normalizes media type essence", () => {
  expect(mediaTypeEssence("TEXT/PLAIN ; charset=UTF-8")).toBe("text/plain");
  expect(mediaTypeEssence("text/plain;charset=utf-8")).toBe("text/plain");
  expect(mediaTypeEssence("application/json; charset=utf-8")).not.toBe("text/plain");
  expect(mediaTypeEssence(undefined)).toBeUndefined();
  expect(expectedHeadersMatch(new Headers({ "content-type": "application/json; charset=utf-8" }), { "Content-Type": "application/json" })).toBe(true);
  expect(expectedHeadersMatch(new Headers({ "content-type": "application/json; charset=utf-8" }), { "Content-Type": "text/plain" })).toBe(false);
});

test("partial server telemetry nulls all snapshot-derived values", () => {
  expect(telemetrySnapshot(undefined, { rssBytes: 22, cpuMs: 3 })).toEqual({ available: false, cpuMs: null, rssBeforeBytes: null, rssAfterBytes: null });
  expect(telemetrySnapshot({ rssBytes: 11, cpuMs: 2 }, { rssBytes: 22, cpuMs: 3 })).toEqual({ available: true, cpuMs: 1, rssBeforeBytes: 11, rssAfterBytes: 22 });
});

test("RSS peak is measured inside the request phase and missing windows are explicit", () => {
  const samples = [
    { at: 9, rssBytes: 500 },
    { at: 10, rssBytes: 100 },
    { at: 15, rssBytes: 300 },
    { at: 20, rssBytes: 200 },
    { at: 21, rssBytes: 600 },
  ];
  expect(selectTelemetryPeak(samples, 10, 20)).toEqual({ rssBytes: 300, samples: 3, reason: null });
  expect(selectTelemetryPeak(samples, undefined, 20)).toEqual({ rssBytes: null, samples: 0, reason: "measurement phase markers missing" });
  expect(selectTelemetryPeak(samples, 11, 14)).toEqual({ rssBytes: null, samples: 0, reason: "no RSS telemetry samples inside measurement window" });
});

test("telemetry boundary selection prefers samples bracketing both phase markers and reports skew", () => {
  const samples = [{ at: 10, cpuMs: 1, rssBytes: 1 }, { at: 20, cpuMs: 2, rssBytes: 1 }, { at: 40, cpuMs: 3, rssBytes: 1 }];

  const bracketed = selectTelemetryBoundary(samples, 22, 35);
  expect(bracketed.before?.at).toBe(20);
  expect(bracketed.after?.at).toBe(40);
  expect(bracketed.startSkewMs).toBe(2);
  expect(bracketed.endSkewMs).toBe(5);
  expect(bracketed.reason).toBeNull();

  const missingEnd = selectTelemetryBoundary(samples, 10, 45);
  expect(missingEnd.before?.at).toBe(10);
  expect(missingEnd.after).toBeUndefined();
  expect(missingEnd.endSkewMs).toBeNull();
  expect(missingEnd.reason).toContain("at or after measurement end");

  const noMarkers = selectTelemetryBoundary(samples, undefined, 35);
  expect(noMarkers.before).toBeUndefined();
  expect(noMarkers.reason).toBe("phase markers missing");
});

test("measurement window reports whether it is long enough to observe GC and tails", () => {
  expect(measurementWindow(285.4)).toEqual({ measuredMs: 285.4, recommendedMs: 2_000, sufficient: false });
  expect(measurementWindow(3_000)).toEqual({ measuredMs: 3_000, recommendedMs: 2_000, sufficient: true });
});

test("per-trial outlier metadata counts slow samples without excluding them", () => {
  expect(summarizeLatencyOutliers([1, 11, 51, 251])).toEqual({ samples: 4, maxMs: 251, p999Ms: 251, above10Ms: 3, above50Ms: 2, above250Ms: 1 });
  expect(summarizeLatencyOutliers([])).toEqual({ samples: 0, maxMs: null, p999Ms: null, above10Ms: 0, above50Ms: 0, above250Ms: 0 });
});

test("generator event-loop lag is summarized so instrument stalls stay attributable", () => {
  expect(summarizeEventLoopLag([0, 2, 12, 100])).toEqual({ samples: 4, maxMs: 100, p95Ms: 100, totalOver5Ms: 102 });
  expect(summarizeEventLoopLag([])).toEqual({ samples: 0, maxMs: 0, p95Ms: 0, totalOver5Ms: 0 });
});

test("offered headroom compares observed latency with the configured in-flight cap", () => {
  expect(offeredHeadroom(5_000, 16, { p50: 1, p95: 2, p99: 2.8 }, [1, 2.8, 38]))
    .toEqual({ maxInFlight: 16, requiredAtP99: 14, requiredAtMax: 190, sufficientAtP99: true, sufficientAtMax: false });
  expect(offeredHeadroom(1_000, 16, { p50: 0.5, p95: 1, p99: 1.2 }, []))
    .toEqual({ maxInFlight: 16, requiredAtP99: 2, requiredAtMax: 0, sufficientAtP99: true, sufficientAtMax: true });
});

test("connection observations distinguish reused sockets from missing instrumentation", () => {
  expect(summarizeConnectionIds(["a", "a", "a"])).toEqual({ requests: 3, sampled: 3, available: true, socketCount: 1, reused: true });
  expect(summarizeConnectionIds(["a", "b"])).toEqual({ requests: 2, sampled: 2, available: true, socketCount: 2, reused: false });
  expect(summarizeConnectionIds(["a", null])).toEqual({ requests: 2, sampled: 1, available: false, socketCount: 1, reused: false });
});

test("measured connection samples verify reuse only when every sample is usable", () => {
  // Repeated ids are the same socket reused during the measured phase.
  expect(summarizeMeasuredConnectionReuse(["a", "a", "a"], 192)).toEqual({
    requests: 192, sampled: 3, available: true, socketCount: 1, reused: true, verified: true, observed: true, reason: null,
  });
  // Distinct ids, as under a close policy, are observed as no reuse.
  expect(summarizeMeasuredConnectionReuse(["a", "b", "c"], 192)).toEqual({
    requests: 192, sampled: 3, available: true, socketCount: 3, reused: false, verified: true, observed: false, reason: null,
  });
  // Missing ids leave the phase unverified rather than claiming no reuse.
  expect(summarizeMeasuredConnectionReuse([null, null], 128)).toEqual({
    requests: 128, sampled: 0, available: false, socketCount: 0, reused: false, verified: false, observed: null, reason: "sampled responses omitted the connection id header",
  });
  expect(summarizeMeasuredConnectionReuse([], 64)).toEqual({
    requests: 64, sampled: 0, available: false, socketCount: 0, reused: false, verified: false, observed: null, reason: "no measured connection samples completed",
  });
});

test("offered schedule reports arrivals left outside the window as window drops", async () => {
  let now = 0;
  let dispatches = 0;
  const result = await runOfferedSchedule({
    durationMs: 100,
    offeredRate: 20,
    maxInFlight: 2,
    // The wake lands exactly on the deadline, so this is a boundary miss, not
    // a generator stall.
    lateThresholdMs: 100,
    now: () => now,
    sleep: async () => { now = 101; },
    dispatch: async () => { dispatches++; },
  });

  expect(result).toMatchObject({ scheduledArrivals: 2, started: 1, dropped: 1, unfinished: 0 });
  expect(dispatches).toBe(1);
  expect(result.dispatchLatenessMs).toEqual([0]);
  expect(result.droppedByReason).toEqual({ saturated: 0, late: 0, window: 1 });
});

test("offered releases stay on a timer-floor grid and never dispatch before their due time", async () => {
  let now = 0;
  const dispatchedAt: number[] = [];
  const result = await runOfferedSchedule({
    durationMs: 10,
    // 0.25 ms spacing is below the platform timer floor; arrivals batch per millisecond.
    offeredRate: 4_000,
    maxInFlight: 64,
    now: () => now,
    sleep: async (milliseconds) => { now += milliseconds; },
    dispatch: async () => { dispatchedAt.push(now); },
  });

  expect(result.releaseQuantumMs).toBe(1);
  expect(result.scheduledArrivals).toBe(40);
  expect(result.started).toBe(40);
  expect(result.dropped).toBe(0);
  expect(result.maxReleaseBatch).toBe(4);
  expect(result.maxLatenessMs).toBe(0);
  expect(result.lateArrivals).toBe(0);
  expect(dispatchedAt.every((at, index) => at >= Math.floor(index / 4))).toBe(true);
});

test("offered schedule catches up a late wake instead of dropping the backlog", async () => {
  let now = 0;
  let overshoot = 7;
  const result = await runOfferedSchedule({
    durationMs: 20,
    offeredRate: 1_000,
    maxInFlight: 64,
    now: () => now,
    sleep: async (milliseconds) => {
      now += milliseconds;
      if (overshoot > 0) { now += overshoot; overshoot = 0; }
    },
    dispatch: async () => {},
  });

  expect(result.scheduledArrivals).toBe(20);
  expect(result.started).toBe(20);
  expect(result.dropped).toBe(0);
  expect(result.droppedByReason).toEqual({ saturated: 0, late: 0, window: 0 });
  // A 7 ms wake overshoot is caught up and reported, not silently absorbed.
  expect(result.maxLatenessMs).toBe(7);
  expect(result.lateArrivals).toBe(2);
  expect(result.dispatchLatenessMs.filter((lateness) => lateness > 0).length).toBe(7);
});

test("offered schedule reports saturated arrivals when in-flight slots stay occupied", async () => {
  let now = 0;
  const pending: Array<() => void> = [];
  const result = await runOfferedSchedule({
    durationMs: 100,
    offeredRate: 1_000,
    maxInFlight: 1,
    maxSlotWaitMs: 5,
    now: () => now,
    sleep: async (milliseconds) => {
      now += Math.max(1, milliseconds);
      // The single slow request only settles once the window is well underway,
      // so the scheduler exhausts its slot wait and must report saturation.
      if (now >= 40) for (const resolve of pending.splice(0)) resolve();
    },
    dispatch: () => new Promise<void>((resolve) => { pending.push(resolve); }),
  });

  expect(result.droppedByReason.saturated).toBeGreaterThan(0);
  expect(result.started).toBeGreaterThan(0);
  expect(result.started + result.dropped).toBe(result.scheduledArrivals);
  expect(result.droppedByReason.saturated + result.droppedByReason.late + result.droppedByReason.window).toBe(result.dropped);
});

test("offered schedule attributes a scheduler stall to late rather than saturation", async () => {
  let now = 0;
  let overshoot = 80;
  const result = await runOfferedSchedule({
    durationMs: 100,
    offeredRate: 1_000,
    maxInFlight: 16,
    maxSlotWaitMs: 10,
    now: () => now,
    sleep: async (milliseconds) => {
      now += milliseconds;
      if (overshoot > 0) { now += overshoot; overshoot = 0; }
    },
    dispatch: async () => {},
  });

  expect(result.dropped).toBeGreaterThan(0);
  expect(result.droppedByReason.late).toBe(result.dropped);
  expect(result.droppedByReason.saturated).toBe(0);
  expect(result.droppedByReason.window).toBe(0);
});

test("offered schedule uses the timer-floor grace for the final release", async () => {
  let now = 0;
  const result = await runOfferedSchedule({
    durationMs: 2,
    offeredRate: 1_000,
    maxInFlight: 4,
    now: () => now,
    // Wake 1.4 ms past the deadline: inside the one-millisecond timer grace.
    sleep: async (milliseconds) => { now += milliseconds + 1.4; },
    dispatch: async () => {},
  });

  expect(result.scheduledArrivals).toBe(2);
  expect(result.started).toBe(2);
  expect(result.dropped).toBe(0);
  expect(result.maxLatenessMs).toBeCloseTo(1.4, 5);
});

test("offered releases keep the requested rate for fractional and sub-millisecond spacing", () => {
  const count = (rate: number, durationMs: number) => buildOfferedReleases(0, durationMs, rate);
  const total = (rate: number, durationMs: number) => count(rate, durationMs).reduce((sum, release) => sum + release.count, 0);

  expect(total(1_000, 3_000)).toBe(3_000);
  expect(total(5_000, 3_000)).toBe(15_000);
  expect(total(250, 1_000)).toBe(250);
  expect(total(1_500, 1_000)).toBe(1_500);
  expect(Math.max(...count(5_000, 3_000).map((release) => release.count))).toBe(5);
  expect(Math.max(...count(1_500, 1_000).map((release) => release.count))).toBe(2);
  expect(count(1_000, 3_000).at(-1)!.due).toBeLessThan(3_000);
  expect(count(5_000, 3_000).every((release, index) => index === 0 || release.due - count(5_000, 3_000)[index - 1]!.due === 1)).toBe(true);
});

test("offered schedule waits through the window before measuring drain", async () => {
  let now = 0;
  let finishRequest!: () => void;
  const result = await runOfferedSchedule({
    durationMs: 100,
    offeredRate: 20,
    maxInFlight: 1,
    now: () => now,
    sleep: async (milliseconds) => {
      now += milliseconds;
      if (now >= 100) {
        now = 125;
        finishRequest();
      }
    },
    dispatch: () => new Promise<void>((resolve) => { finishRequest = resolve; }),
  });

  // The final scheduled arrival is at 50 ms; drain is measured from 100 ms.
  expect(result).toMatchObject({ scheduledArrivals: 2, started: 1, dropped: 1, drainMs: 25 });
});

test("offered drain stays zero when work settles before a late deadline wake", async () => {
  let now = 0;
  let finishRequest!: () => void;
  const result = await runOfferedSchedule({
    durationMs: 100,
    offeredRate: 20,
    maxInFlight: 1,
    now: () => now,
    sleep: async (milliseconds) => {
      if (now < 50) {
        now += milliseconds;
        return;
      }
      now = 90;
      finishRequest();
      await Promise.resolve();
      now = 125;
    },
    dispatch: () => new Promise<void>((resolve) => { finishRequest = resolve; }),
  });

  expect(result.drainMs).toBe(0);
});

test("offered scoring includes in-window completion and tracks but excludes post-deadline completion", () => {
  const score: OfferedScore = { completed: 0, failed: 0, scoredCompleted: 0, scoredFailed: 0, scoredLatencies: [] };
  const inWindow = recordOfferedCompletion(score, 99, 100, 12);
  const postDeadline = recordOfferedCompletion(score, 101, 100, 50);

  expect(inWindow).toBe(score);
  expect(postDeadline).toBe(score);
  expect(score).toEqual({ completed: 2, failed: 0, scoredCompleted: 1, scoredFailed: 0, scoredLatencies: [12] });
});

test("offered scoring accumulates many completions linearly and summarizes latencies once", () => {
  const count = 10_000;
  const score: OfferedScore = { completed: 0, failed: 0, scoredCompleted: 0, scoredFailed: 0, scoredLatencies: [] };
  for (let latency = 1; latency <= count; latency++) {
    recordOfferedCompletion(score, 100, 100, latency);
  }

  expect(score).toMatchObject({ completed: count, failed: 0, scoredCompleted: count, scoredFailed: 0 });
  expect(score.scoredLatencies).toHaveLength(count);
  expect(summarizeLatencies(score.scoredLatencies)).toEqual({ p50: 5000, p95: 9500, p99: 9900 });
});

test("paired listener starts fresh server and generator children and accounts for work", async () => {
  const output = await runPaired(config());
  const results = output.results as Array<Record<string, unknown>>;
  expect(results).toHaveLength(2);
  for (const result of results) {
    expect(result.startup).toMatchObject({ processSpawnToReadyMs: expect.any(Number), fixtureSetupAndBindMs: expect.any(Number) });
    expect(result.server).toMatchObject({ profilingEnabled: false });
    const measured = result.measured as { offered: number; started: number; completed: number; failed: number; dropped: number; unfinished: number; elapsedMs: number; latencyMs: { p50: number | null; p95: number | null; p99: number | null } };
    expect(measured).toMatchObject({ offered: 8, started: 8, completed: 8, failed: 0, dropped: 0, unfinished: 0 });
    expect(measured.elapsedMs).toBeGreaterThan(0);
    expect(measured.latencyMs.p50).toBeGreaterThan(0);
    expect(result.connectionReuse).toMatchObject({
      policy: "keep-alive",
      measuredTraffic: { requests: 8, sampled: 1, available: true, socketCount: 1, reused: false, verified: true, observed: null, reason: null },
      qualification: { observed: true, available: true, requests: 2, socketCount: 1 },
      // Warm-up traffic is instrumented, so pool reuse is observed before the
      // scored window instead of only in the trailing qualification pair.
      warmup: { requests: 1, sampled: 1, available: true, socketCount: 1 },
    });
    expect(result.actualHeadersByWorkload).toMatchObject({ "0": { "content-type": expect.any(String) } });
    expect(result.warmup).toMatchObject({ requested: 2, rounds: [2], elapsedMs: expect.any(Number), requestsPerSecond: expect.any(Number), latencyMs: { p50: expect.any(Number) } });
    expect((result.measured as { window: { measuredMs: number; recommendedMs: number; sufficient: boolean } }).window).toMatchObject({ recommendedMs: 2_000, sufficient: false });
    expect((result.measured as { outliers: { samples: number } }).outliers).toMatchObject({ samples: 8 });
    expect((result.measured as { generatorEventLoopLagMs: { samples: number; maxMs: number } }).generatorEventLoopLagMs).toMatchObject({ samples: expect.any(Number), maxMs: expect.any(Number) });
    expect(result.server).toMatchObject({ telemetryIntervalMs: 20, boundaryStartSkewMs: expect.any(Number), boundaryEndSkewMs: expect.any(Number) });
    expect((result.warnings as string[]).some((warning) => warning.includes("measurement window"))).toBe(true);
    expect(result.server).toMatchObject({ available: true, cpuMs: expect.any(Number) });
    const server = result.server as { rssPeakBytes: number | null; rssTelemetrySamples: number; rssPeakReason: string | null };
    if (server.rssTelemetrySamples > 0) {
      expect(server.rssPeakBytes).toBeGreaterThan(0);
      expect(server.rssPeakReason).toBeNull();
    } else {
      expect(server.rssPeakBytes).toBeNull();
      expect(server.rssPeakReason).toBe("no RSS telemetry samples inside measurement window");
    }
  }
});

test("balanced paired execution alternates the configured variant order across rounds", async () => {
  const output = await runPaired(config({
    trials: 2,
    balancedOrder: true,
    trialOrder: ["candidate", "baseline"],
  }));
  const rows = output.results as Array<{ variant: string; trial: number }>;
  expect(rows.map(({ trial, variant }) => [trial, variant])).toEqual([
    [1, "candidate"],
    [1, "baseline"],
    [2, "baseline"],
    [2, "candidate"],
  ]);
});

test("warm-up extends past the requested count until the duration floor", async () => {
  const output = await runPaired(config({ warmupRequests: 2, warmupMs: 60, measurement: { requests: 2, concurrency: 1 } }));
  for (const result of output.results as Array<Record<string, unknown>>) {
    const warmup = result.warmup as { requested: number; rounds: number[]; elapsedMs: number; offered: number };
    expect(warmup.requested).toBe(2);
    expect(warmup.rounds.length).toBeGreaterThan(1);
    expect(warmup.elapsedMs).toBeGreaterThanOrEqual(60);
    expect(warmup.offered).toBeGreaterThan(2);
  }
});

test("offered rate reports scheduled dispatch lateness and keeps drain outside scoring window", async () => {
  const durationMs = 80;
  const output = await runPaired(config({ measurement: { durationMs, offeredRate: 200, maxInFlight: 1 } }));
  for (const result of output.results as Array<Record<string, unknown>>) {
    const measured = result.measured as {
      offered: number; scheduledArrivals: number; started: number; dropped: number; elapsedMs: number; drainMs: number;
      dispatchLatenessMs: { max: number; p95: number }; droppedByReason: { saturated: number; late: number; window: number };
      lateArrivals: number; pacing: { releaseQuantumMs: number; maxReleaseBatch: number; maxSlotWaitMs: number; lateThresholdMs: number };
      headroom: { maxInFlight: number; sufficientAtP99: boolean; sufficientAtMax: boolean };
      window: { sufficient: boolean; recommendedMs: number };
      failed: number; unfinished: number;
      outliers: { samples: number };
    };
    expect(measured.scheduledArrivals).toBe(measured.offered);
    expect(measured.elapsedMs).toBe(durationMs);
    expect(measured.drainMs).toBeGreaterThanOrEqual(0);
    expect(measured.dispatchLatenessMs.max).toBeGreaterThanOrEqual(measured.dispatchLatenessMs.p95);
    expect(measured.dispatchLatenessMs.p95).toBeGreaterThanOrEqual(0);
    // Drop accounting is exhaustive and attributed by cause.
    expect(measured.started + measured.dropped).toBe(measured.scheduledArrivals);
    expect(measured.droppedByReason.saturated + measured.droppedByReason.late + measured.droppedByReason.window).toBe(measured.dropped);
    expect(measured.lateArrivals).toBeGreaterThanOrEqual(0);
    expect(measured.pacing).toMatchObject({ releaseQuantumMs: 5, maxReleaseBatch: 1, maxSlotWaitMs: 50, lateThresholdMs: 5 });
    expect(measured.headroom).toMatchObject({ maxInFlight: 1, sufficientAtMax: expect.any(Boolean) });
    const eligibility = result.scoringEligibility as { eligible: boolean; reasons: string[] };
    expect(eligibility.eligible).toBe(
      measured.window.sufficient && measured.headroom.sufficientAtP99 && measured.headroom.sufficientAtMax &&
      measured.failed === 0 && measured.dropped === 0 && measured.lateArrivals === 0 && measured.unfinished === 0,
    );
    if (!eligibility.eligible) expect(eligibility.reasons.length).toBeGreaterThan(0);
    expect(measured.window).toMatchObject({ recommendedMs: 2_000, sufficient: false });
    // Outlier metadata covers scored samples only; post-deadline completions
    // are accounted in completed but excluded from the scoring window.
    expect(measured.outliers.samples).toBeLessThanOrEqual(measured.started);
    expect(measured.outliers.samples).toBeGreaterThan(0);
    expect((measured as unknown as { generatorEventLoopLagMs: { samples: number } }).generatorEventLoopLagMs.samples).toBeGreaterThan(0);
    // Offered-load traffic is not sampled at all, so reuse stays unverified.
    expect(result.connectionReuse).toMatchObject({
      measuredTraffic: { verified: false, observed: null, reason: "offered-load phase is not instrumented" },
    });
  }
});

test("paired output retains completed trials and failure metadata after a later trial fails", async () => {
  const directory = await mkdtemp(join(tmpdir(), "paired-listener-"));
  const outputPath = join(directory, "result.json");
  try {
    const bad = config({ output: outputPath, variants: [
      { id: "completed", sourceRoot: process.cwd(), framework: "rossa", scenario: "guarded-json", guardCount: 0 },
      { id: "failure", sourceRoot: process.cwd(), framework: "not-a-framework", scenario: "missing" },
    ] });
    await expect(runPaired(bad)).rejects.toThrow("Server exited before readiness");
    const artifact = JSON.parse(await readFile(outputPath, "utf8")) as { status: string; results: unknown[]; failure: { variant: string; trial: number; message: string } };
    expect(artifact.status).toBe("failed");
    expect(artifact.results).toHaveLength(1);
    expect(artifact.failure).toMatchObject({ variant: "failure", trial: 1 });
    expect(artifact.failure.message).toContain("Server exited before readiness");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("paired listener forwards route settings and cycles mixed workloads across phases", async () => {
  const settings = { routeCount: 100, position: "late", method: "POST", overlapMethods: true };
  const routed = await runPaired(config({ variants: [
    { id: "baseline", sourceRoot: process.cwd(), framework: "rossa", scenario: "route-count", settings },
    { id: "candidate", sourceRoot: process.cwd(), framework: "raw-bun-fetch", scenario: "route-count", settings },
  ], warmupRequests: 1, measurement: { requests: 1, concurrency: 1 } }));
  for (const result of routed.results as Array<Record<string, unknown>>) {
    expect(result.settings).toEqual(settings);
    expect(result.workloads).toEqual([
      { path: "/routes/100/99", method: "POST", expectedStatus: 200, expectedBody: "route", expectedContentType: "text/plain;charset=utf-8" },
      { path: "/routes/100/99", method: "GET", expectedStatus: 200, expectedBody: "route", expectedContentType: "text/plain;charset=utf-8" },
    ]);
  }

  const mixed = await runPaired(config({ variants: [
    { id: "baseline", sourceRoot: process.cwd(), framework: "raw-bun-fetch", scenario: "mixed" },
    { id: "candidate", sourceRoot: process.cwd(), framework: "rossa", scenario: "mixed" },
  ] }));
  for (const result of mixed.results as Array<Record<string, unknown>>) {
    expect(result.workloadCounts).toEqual({ warmup: [1, 1, 0, 0, 0], measured: [1, 1, 2, 2, 2] });
  }
});

test("paired listener cleans up a server child when fixture startup fails", async () => {
  const bad = config({ variants: [
    { id: "bad", sourceRoot: process.cwd(), framework: "not-a-framework", scenario: "missing" },
    { id: "other", sourceRoot: process.cwd(), framework: "rossa", scenario: "guarded-json" },
  ] });
  await expect(runPaired(bad)).rejects.toThrow("Server exited before readiness");
});
