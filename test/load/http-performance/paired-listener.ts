import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FixtureConfig, Workload } from "./fixtures";

type FixtureSettings = NonNullable<FixtureConfig["settings"]>;
type Variant = { id: string; sourceRoot: string; framework: string; scenario: string; guardCount?: number; settings?: FixtureSettings };
type Fixed = { requests: number; concurrency: number };
type Offered = { durationMs: number; offeredRate: number; maxInFlight: number };
export type PairedConfig = {
  variants: Variant[];
  connectionPolicy: "keep-alive" | "close";
  warmupRequests: number;
  /** Minimum warm-up duration; the requested count is always run and then extended to this floor. */
  warmupMs: number;
  measurement: Fixed | Offered;
  trials: number;
  trialOrder?: string[];
  balancedOrder?: boolean;
  timeoutMs?: number;
  profileServer?: boolean;
  profileDir?: string;
  output?: string;
};
type Ready = { type: "ready"; url: string; workloads: readonly Workload[]; fixtureStartupMs: number };
type Telemetry = { type: "telemetry"; elapsedMs: number; cpuMs: number; rssBytes: number; at: number; lagMs: number };
type Counts = { offered: number; scheduledArrivals: number; started: number; completed: number; failed: number; scoredCompleted?: number; scoredFailed?: number; dropped: number; unfinished: number; dispatchLatenessMs: { max: number; p95: number }; drainMs: number };
export type LatencySummary = { p50: number | null; p95: number | null; p99: number | null };
export type LatencyOutliers = { samples: number; maxMs: number | null; p999Ms: number | null; above10Ms: number; above50Ms: number; above250Ms: number };
export type EventLoopLagSummary = { samples: number; maxMs: number; p95Ms: number; totalOver5Ms: number };
export type MeasurementWindow = { measuredMs: number; recommendedMs: number; sufficient: boolean };
export type OfferedHeadroom = { maxInFlight: number; requiredAtP99: number; requiredAtMax: number; sufficientAtP99: boolean; sufficientAtMax: boolean };
export type ConnectionObservation = { requests: number; sampled: number; available: boolean; socketCount: number; reused: boolean };
export type MeasuredConnectionReuse = ConnectionObservation & { verified: boolean; observed: boolean | null; reason: string | null };
type OfferedPacing = { releaseQuantumMs: number; maxReleaseBatch: number; maxSlotWaitMs: number; lateThresholdMs: number };
type FixedMeasured = Counts & { elapsedMs: number; requestsPerSecond: number; latencyMs: LatencySummary; outliers: LatencyOutliers; window: MeasurementWindow; generatorEventLoopLagMs: EventLoopLagSummary; errors: string[]; connectionPolicy: string };
type OfferedMeasured = Counts & { scoredCompleted: number; scoredFailed: number; elapsedMs: number; requestsPerSecond: number; latencyMs: LatencySummary; outliers: LatencyOutliers; window: MeasurementWindow; generatorEventLoopLagMs: EventLoopLagSummary; pacing: OfferedPacing; headroom: OfferedHeadroom; droppedByReason: Record<OfferedDropReason, number>; lateArrivals: number; errors: string[]; connectionPolicy: string };
type Measured = FixedMeasured | OfferedMeasured;
export type GeneratorResult = {
  warmup: Counts & { errors: string[]; requested: number; rounds: number[]; elapsedMs: number; requestsPerSecond: number; latencyMs: LatencySummary };
  measured: Measured;
  connectionReuse: { policy: string; measuredTraffic: MeasuredConnectionReuse; qualification: { requests: number; observed: boolean | null; available: boolean; socketCount: number }; warmup: ConnectionObservation };
  workloadCounts: { warmup: number[]; measured: number[] };
  actualHeadersByWorkload: Record<string, Record<string, string>>;
  generator: { cpuMs: number; rssBeforeBytes: number; rssAfterBytes: number };
};

/**
 * macOS timers floor at roughly one millisecond and Bun.sleep truncates
 * fractional milliseconds, so a 0.2 ms wait returns immediately. Releases are
 * therefore quantised to this floor and paced from a monotonic schedule.
 */
export const RELEASE_TIMER_FLOOR_MS = 1;
/** Longest an arrival may wait for an in-flight slot before it is reported as saturated. */
export const DEFAULT_MAX_SLOT_WAIT_MS = 50;
/** Dispatch lateness above this value is reported per arrival as late, never excluded. */
export const DEFAULT_LATE_THRESHOLD_MS = 5;
/** Minimum warm-up duration in addition to the requested warm-up count. */
export const DEFAULT_WARMUP_MS = 1_000;
/** A measured window shorter than this cannot observe GC cadence or tail latency. */
export const RECOMMENDED_MEASUREMENT_WINDOW_MS = 2_000;
/** Server CPU/RSS sampling cadence; 100 ms was too coarse for 300 ms windows. */
export const SERVER_TELEMETRY_INTERVAL_MS = 20;
const MAX_WARMUP_ROUNDS = 8;
const TELEMETRY_BOUNDARY_WAIT_MS = 500;
const runnerPath = fileURLToPath(import.meta.url);

function positive(value: unknown, label: string, max = Number.MAX_SAFE_INTEGER): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > max) throw new Error(label + " must be a positive safe integer no greater than " + max);
  return value as number;
}

function nonNegative(value: unknown, label: string, max: number): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > max) throw new Error(label + " must be a safe integer from 0 through " + max);
  return value as number;
}

function fixtureSettings(value: unknown, label: string): FixtureSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(label + " must be an object");
  const settings = value as Record<string, unknown>;
  const choices: Record<string, readonly unknown[]> = {
    guardCount: [0, 1, 5], routeCount: [1, 10, 100, 500], position: ["early", "middle", "late", "miss"],
    method: ["GET", "POST"], size: [512, 1024, 2048], encoding: ["identity", "gzip", "br"],
  };
  for (const [key, setting] of Object.entries(settings)) {
    if (key === "overlapMethods") {
      if (typeof setting !== "boolean") throw new Error(label + ".overlapMethods must be boolean");
    } else if (!choices[key]?.includes(setting)) {
      throw new Error(label + "." + key + " is not a supported fixture setting");
    }
  }
  return { ...(settings as FixtureSettings) };
}

export function validateConfig(raw: unknown): PairedConfig {
  if (!raw || typeof raw !== "object") throw new Error("Config must be a JSON object");
  const c = raw as Record<string, unknown>;
  if (!Array.isArray(c.variants) || c.variants.length < 2) throw new Error("variants must contain at least two variants");
  const ids = new Set<string>();
  const variants = c.variants.map((item, index): Variant => {
    if (!item || typeof item !== "object") throw new Error("variants[" + index + "] must be an object");
    const v = item as Record<string, unknown>;
    for (const key of ["id", "sourceRoot", "framework", "scenario"]) {
      if (typeof v[key] !== "string" || !v[key]) throw new Error("variants[" + index + "]." + key + " must be a non-empty string");
    }
    if (ids.has(v.id as string)) throw new Error("Duplicate variant id: " + String(v.id));
    ids.add(v.id as string);
    const result: Variant = { id: v.id as string, sourceRoot: resolve(v.sourceRoot as string), framework: v.framework as string, scenario: v.scenario as string };
    if (v.settings !== undefined) {
      result.settings = fixtureSettings(v.settings, "variants[" + index + "].settings");
    }
    if (v.guardCount !== undefined) {
      if (!Number.isSafeInteger(v.guardCount) || (v.guardCount as number) < 0 || (v.guardCount as number) > 100) throw new Error("variants[" + index + "].guardCount must be an integer from 0 through 100");
      result.guardCount = v.guardCount as number;
    }
    return result;
  });
  if (c.connectionPolicy !== "keep-alive" && c.connectionPolicy !== "close") throw new Error("connectionPolicy must be keep-alive or close");
  const warmupRequests = positive(c.warmupRequests, "warmupRequests", 10_000_000);
  const warmupMs = c.warmupMs === undefined ? DEFAULT_WARMUP_MS : nonNegative(c.warmupMs, "warmupMs", 3_600_000);
  if (!c.measurement || typeof c.measurement !== "object") throw new Error("measurement must be an object");
  const m = c.measurement as Record<string, unknown>;
  const measurement: Fixed | Offered = m.requests !== undefined || m.concurrency !== undefined
    ? { requests: positive(m.requests, "measurement.requests", 10_000_000), concurrency: positive(m.concurrency, "measurement.concurrency", 100_000) }
    : { durationMs: positive(m.durationMs, "measurement.durationMs", 3_600_000), offeredRate: positive(m.offeredRate, "measurement.offeredRate", 1_000_000), maxInFlight: positive(m.maxInFlight, "measurement.maxInFlight", 100_000) };
  const trials = positive(c.trials, "trials", 10_000);
  if (c.trialOrder !== undefined && (!Array.isArray(c.trialOrder) || c.trialOrder.length !== variants.length ||
      c.trialOrder.some((id) => typeof id !== "string" || !ids.has(id)) || new Set(c.trialOrder).size !== variants.length)) {
    throw new Error("trialOrder must list every variant id exactly once");
  }
  const result: PairedConfig = { variants, connectionPolicy: c.connectionPolicy, warmupRequests, warmupMs, measurement, trials };
  if (Array.isArray(c.trialOrder)) result.trialOrder = c.trialOrder as string[];
  if (c.balancedOrder !== undefined && typeof c.balancedOrder !== "boolean") {
    throw new Error("balancedOrder must be boolean");
  }
  if (c.balancedOrder === true) result.balancedOrder = true;
  if (c.timeoutMs !== undefined) result.timeoutMs = positive(c.timeoutMs, "timeoutMs", 3_600_000);
  if (c.profileServer !== undefined && typeof c.profileServer !== "boolean") throw new Error("profileServer must be boolean");
  if (c.profileServer === true) result.profileServer = true;
  if (c.profileDir !== undefined) {
    if (typeof c.profileDir !== "string" || !c.profileDir) throw new Error("profileDir must be a non-empty path");
    result.profileDir = resolve(c.profileDir);
  }
  if (c.output !== undefined) {
    if (typeof c.output !== "string" || !c.output) throw new Error("output must be a non-empty path");
    result.output = c.output;
  }
  return result;
}

function percentile(values: number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!.toFixed(3));
}

export function summarizeLatencies(values: number[]): { p50: number | null; p95: number | null; p99: number | null } {
  if (!values.length) return { p50: null, p95: null, p99: null };
  const sorted = values.slice().sort((a, b) => a - b);
  const at = (fraction: number) => Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!.toFixed(3));
  return { p50: at(.5), p95: at(.95), p99: at(.99) };
}

export type OfferedDropReason = "saturated" | "late" | "window";

export type OfferedRelease = { due: number; count: number };

export type OfferedScheduleOptions = {
  durationMs: number;
  offeredRate: number;
  maxInFlight: number;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  onWindowStart?: (deadline: number) => void;
  dispatch: () => Promise<void>;
  /** Arrivals wait this long for an in-flight slot before being reported as saturated. */
  maxSlotWaitMs?: number;
  /** Dispatch lateness above this value is counted as late, never excluded from scoring. */
  lateThresholdMs?: number;
};

export type OfferedScheduleResult = {
  scheduledArrivals: number;
  started: number;
  dropped: number;
  droppedByReason: Record<OfferedDropReason, number>;
  unfinished: number;
  dispatchLatenessMs: number[];
  lateArrivals: number;
  maxLatenessMs: number;
  releaseQuantumMs: number;
  maxReleaseBatch: number;
  maxSlotWaitMs: number;
  lateThresholdMs: number;
  drainMs: number;
};

/** Smallest release quantum the platform timer can honour (see RELEASE_TIMER_FLOOR_MS). */
export function offeredReleaseQuantumMs(offeredRate: number): number {
  return Math.max(RELEASE_TIMER_FLOOR_MS, 1000 / offeredRate);
}

/**
 * Builds a monotonic release schedule on the timer floor. Arrivals inside one
 * quantum share a due time; fractional rates accumulate credit so the offered
 * rate stays exact over the window instead of drifting.
 */
export function buildOfferedReleases(began: number, durationMs: number, offeredRate: number): OfferedRelease[] {
  const quantumMs = offeredReleaseQuantumMs(offeredRate);
  const arrivalsPerRelease = (offeredRate * quantumMs) / 1000;
  const releaseCount = Math.ceil(durationMs / quantumMs);
  const releases: OfferedRelease[] = [];
  let credit = 0;
  for (let index = 0; index < releaseCount; index++) {
    credit += arrivalsPerRelease;
    const count = Math.floor(credit + 1e-9);
    if (count < 1) continue;
    credit -= count;
    releases.push({ due: began + index * quantumMs, count });
  }
  return releases;
}

/** Per-trial outlier counts keep slow samples attributable instead of excluded. */
export function summarizeLatencyOutliers(values: number[]): LatencyOutliers {
  if (!values.length) return { samples: 0, maxMs: null, p999Ms: null, above10Ms: 0, above50Ms: 0, above250Ms: 0 };
  const sorted = values.slice().sort((a, b) => a - b);
  const at = (fraction: number) => Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!.toFixed(3));
  return {
    samples: values.length,
    maxMs: at(1),
    p999Ms: at(.999),
    above10Ms: values.filter((value) => value > 10).length,
    above50Ms: values.filter((value) => value > 50).length,
    above250Ms: values.filter((value) => value > 250).length,
  };
}

/** Event-loop stalls in the generator are instrument error, not server latency. */
export function summarizeEventLoopLag(delaysMs: number[]): EventLoopLagSummary {
  if (!delaysMs.length) return { samples: 0, maxMs: 0, p95Ms: 0, totalOver5Ms: 0 };
  const sorted = delaysMs.slice().sort((a, b) => a - b);
  const at = (fraction: number) => Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!.toFixed(3));
  return { samples: delaysMs.length, maxMs: at(1), p95Ms: at(.95), totalOver5Ms: Number(delaysMs.reduce((total, delay) => total + Math.max(0, delay - 5), 0).toFixed(3)) };
}

/**
 * Converts observed latency into the in-flight capacity an open-arrival run
 * needed: rate x latency / 1000. Comparing with the configured cap shows
 * whether queueing came from the server or from the generator's own limit.
 */
export function offeredHeadroom(offeredRate: number, maxInFlight: number, latency: LatencySummary, values: number[]): OfferedHeadroom {
  const maximum = values.length ? values.reduce((max, value) => Math.max(max, value), 0) : 0;
  const requiredAtP99 = Math.ceil((offeredRate * (latency.p99 ?? 0)) / 1000);
  const requiredAtMax = Math.ceil((offeredRate * maximum) / 1000);
  return { maxInFlight, requiredAtP99, requiredAtMax, sufficientAtP99: requiredAtP99 <= maxInFlight, sufficientAtMax: requiredAtMax <= maxInFlight };
}

/** Summarizes observed socket identity headers; missing headers stay visible. */
export function summarizeConnectionIds(ids: ReadonlyArray<string | null | undefined>): ConnectionObservation {
  const sampled = ids.filter((id): id is string => typeof id === "string" && id.length > 0);
  const socketCount = new Set(sampled).size;
  return { requests: ids.length, sampled: sampled.length, available: ids.length > 0 && sampled.length === ids.length, socketCount, reused: sampled.length > 1 && socketCount < sampled.length };
}

/**
 * Summarizes measured-phase socket samples. Reuse is only verified when every
 * sample produced an id; zero or partial samples stay explicitly unverified
 * instead of being reported as no reuse.
 */
export function summarizeMeasuredConnectionReuse(samples: ReadonlyArray<string | null | undefined>, requests: number): MeasuredConnectionReuse {
  const summary = summarizeConnectionIds(samples);
  return {
    requests,
    sampled: summary.sampled,
    available: summary.available,
    socketCount: summary.socketCount,
    reused: summary.reused,
    verified: summary.available,
    observed: summary.available && summary.sampled > 1 ? summary.reused : null,
    reason: samples.length === 0 ? "no measured connection samples completed" : summary.available ? null : "sampled responses omitted the connection id header",
  };
}

export function measurementWindow(measuredMs: number): MeasurementWindow {
  return { measuredMs: Number(measuredMs.toFixed(3)), recommendedMs: RECOMMENDED_MEASUREMENT_WINDOW_MS, sufficient: measuredMs >= RECOMMENDED_MEASUREMENT_WINDOW_MS };
}

export type TelemetryBoundary<T> = { before?: T; after?: T; startSkewMs: number | null; endSkewMs: number | null; reason: string | null };

/**
 * Selects the telemetry samples bracketing a phase. Skews are reported so CPU
 * and RSS deltas can be attributed to a known boundary error.
 */
export function selectTelemetryBoundary<T extends { at: number }>(samples: readonly T[], startAt: number | undefined, endAt: number | undefined): TelemetryBoundary<T> {
  if (startAt === undefined || endAt === undefined) return { startSkewMs: null, endSkewMs: null, reason: "phase markers missing" };
  const before = samples.filter((sample) => sample.at <= startAt).at(-1);
  const after = samples.find((sample) => sample.at >= endAt);
  const reason = [before ? null : "no telemetry sample at or before measurement start", after ? null : "no telemetry sample at or after measurement end"].filter(Boolean).join("; ");
  return {
    ...(before === undefined ? {} : { before }),
    ...(after === undefined ? {} : { after }),
    startSkewMs: before === undefined ? null : Number((startAt - before.at).toFixed(3)),
    endSkewMs: after === undefined ? null : Number((after.at - endAt).toFixed(3)),
    reason: reason || null,
  };
}

export function selectTelemetryPeak<T extends { at: number; rssBytes: number }>(
  samples: readonly T[],
  startAt: number | undefined,
  endAt: number | undefined,
): { rssBytes: number | null; samples: number; reason: string | null } {
  if (startAt === undefined || endAt === undefined) {
    return { rssBytes: null, samples: 0, reason: "measurement phase markers missing" };
  }
  const inWindow = samples.filter((sample) => sample.at >= startAt && sample.at <= endAt);
  if (inWindow.length === 0) {
    return { rssBytes: null, samples: 0, reason: "no RSS telemetry samples inside measurement window" };
  }
  return {
    rssBytes: inWindow.reduce((peak, sample) => Math.max(peak, sample.rssBytes), 0),
    samples: inWindow.length,
    reason: null,
  };
}

export function orderVariantsForTrial<T extends { id: string }>(
  variants: readonly T[],
  trial: number,
  balanced: boolean,
): T[] {
  if (!balanced || variants.length < 2) return [...variants];
  const offset = (trial - 1) % variants.length;
  return [...variants.slice(offset), ...variants.slice(0, offset)];
}

export type OfferedScore = {
  completed: number;
  failed: number;
  scoredCompleted: number;
  scoredFailed: number;
  scoredLatencies: number[];
};

/** Tracks every settlement while limiting scored results to the measurement window. */
export function recordOfferedCompletion(score: OfferedScore, completedAt: number, deadline: number, latency: number | null): OfferedScore {
  const inWindow = completedAt <= deadline;
  score.completed++;
  if (latency === null) score.failed++;
  if (inWindow) {
    if (latency === null) score.scoredFailed++;
    else {
      score.scoredCompleted++;
      score.scoredLatencies.push(latency);
    }
  }
  return score;
}

/** Runs open arrivals only while the configured measurement window is active. */
export async function runOfferedSchedule(options: OfferedScheduleOptions): Promise<OfferedScheduleResult> {
  const now = options.now ?? (() => performance.now());
  const sleep = options.sleep ?? ((milliseconds: number) => Bun.sleep(milliseconds));
  const maxSlotWaitMs = options.maxSlotWaitMs ?? DEFAULT_MAX_SLOT_WAIT_MS;
  const lateThresholdMs = options.lateThresholdMs ?? DEFAULT_LATE_THRESHOLD_MS;
  const began = now();
  const deadline = began + options.durationMs;
  // Platform timers cannot wake inside one millisecond, so the final release
  // may be attempted a fraction late. Scoring still ends at the deadline; only
  // the dispatch attempt gets the timer-floor grace.
  const offerDeadline = deadline + RELEASE_TIMER_FLOOR_MS;
  options.onWindowStart?.(deadline);
  const releases = buildOfferedReleases(began, options.durationMs, options.offeredRate);
  const scheduledArrivals = releases.reduce((total, release) => total + release.count, 0);
  const active = new Set<Promise<void>>();
  const dispatchLatenessMs: number[] = [];
  const droppedByReason: Record<OfferedDropReason, number> = { saturated: 0, late: 0, window: 0 };
  let started = 0;
  let maxReleaseBatch = 0;
  let lastSettledAt: number | undefined;

  const waitForSlot = async (): Promise<"slot" | OfferedDropReason> => {
    if (active.size < options.maxInFlight) return "slot";
    const slotDeadline = now() + maxSlotWaitMs;
    while (active.size >= options.maxInFlight) {
      if (now() >= offerDeadline) return "window";
      const remaining = Math.min(offerDeadline, slotDeadline) - now();
      if (remaining <= 0) return "saturated";
      await Promise.race([Promise.race(active), sleep(Math.max(RELEASE_TIMER_FLOOR_MS, remaining))]);
    }
    return "slot";
  };

  // A miss within the lateness threshold is a normal window-end event; a
  // larger slip is the generator missing its own schedule. Both are reported.
  const dropOutsideWindow = (releaseIndex: number, offset: number) => {
    for (let index = releaseIndex; index < releases.length; index++) {
      const release = releases[index]!;
      const count = index === releaseIndex ? release.count - offset : release.count;
      const reason: OfferedDropReason = now() - release.due > lateThresholdMs ? "late" : "window";
      droppedByReason[reason] += count;
    }
  };

  let stop = false;
  for (let releaseIndex = 0; releaseIndex < releases.length && !stop; releaseIndex++) {
    const release = releases[releaseIndex]!;
    // Never dispatch an arrival before its scheduled time. A late wake is
    // caught up below by dispatching every release that is already due.
    const waitMs = release.due - now();
    if (waitMs > 0) await sleep(Math.max(RELEASE_TIMER_FLOOR_MS, waitMs));
    if (now() >= offerDeadline) { dropOutsideWindow(releaseIndex, 0); break; }
    // A release that is far behind while slots are free is a scheduler stall,
    // not server saturation; report it with its own reason instead of skipping
    // it silently or attributing it to the server.
    if (now() - release.due > maxSlotWaitMs && active.size < options.maxInFlight) {
      droppedByReason.late += release.count;
      continue;
    }

    let dispatched = 0;
    for (let offset = 0; offset < release.count; offset++) {
      if (now() >= offerDeadline) { dropOutsideWindow(releaseIndex, offset); stop = true; break; }
      const slot = await waitForSlot();
      if (slot === "window") { dropOutsideWindow(releaseIndex, offset); stop = true; break; }
      if (slot === "saturated") { droppedByReason.saturated += release.count - offset; break; }
      const dispatchedAt = now();
      if (dispatchedAt >= offerDeadline) { dropOutsideWindow(releaseIndex, offset); stop = true; break; }
      started++;
      dispatched++;
      dispatchLatenessMs.push(Math.max(0, dispatchedAt - release.due));
      let job!: Promise<void>;
      job = options.dispatch().finally(() => {
        lastSettledAt = now();
        active.delete(job);
      });
      active.add(job);
    }
    maxReleaseBatch = Math.max(maxReleaseBatch, dispatched);
  }

  // The scoring window always ends at its configured deadline, even when the
  // final scheduled arrival is earlier or the scheduler wakes late.
  const untilDeadlineMs = deadline - now();
  if (untilDeadlineMs > 0) await sleep(untilDeadlineMs);
  await Promise.all(active);
  const drainMs = lastSettledAt === undefined ? 0 : Math.max(0, lastSettledAt - deadline);
  return {
    scheduledArrivals,
    started,
    dropped: scheduledArrivals - started,
    droppedByReason,
    unfinished: 0,
    dispatchLatenessMs,
    lateArrivals: dispatchLatenessMs.filter((lateness) => lateness > lateThresholdMs).length,
    maxLatenessMs: Number(dispatchLatenessMs.reduce((max, lateness) => Math.max(max, lateness), 0).toFixed(3)),
    releaseQuantumMs: offeredReleaseQuantumMs(options.offeredRate),
    maxReleaseBatch,
    maxSlotWaitMs,
    lateThresholdMs,
    drainMs,
  };
}

export function mediaTypeEssence(value: string | string[] | undefined): string | undefined {
  if (value === undefined) return undefined;
  const header = Array.isArray(value) ? value.join(",") : value;
  return header.split(";", 1)[0]!.trim().toLowerCase();
}

export function expectedHeadersMatch(actual: Headers, expected: Record<string, string>): boolean {
  return !Object.entries(expected).some(([key, value]) => key.toLowerCase() === "content-type"
    ? mediaTypeEssence(actual.get(key) ?? undefined) !== mediaTypeEssence(value)
    : actual.get(key) !== value);
}

function responseHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => { result[key] = value; });
  return result;
}

export function telemetrySnapshot<T extends { rssBytes: number; cpuMs: number }>(before: T | undefined, after: T | undefined) {
  return before && after
    ? { available: true, cpuMs: Math.max(0, after.cpuMs - before.cpuMs), rssBeforeBytes: before.rssBytes, rssAfterBytes: after.rssBytes }
    : { available: false, cpuMs: null, rssBeforeBytes: null, rssAfterBytes: null };
}

async function serveChild(root: string, variant: Variant): Promise<void> {
  const began = performance.now();
  const cpuStart = process.cpuUsage();
  const fixtureUrl = pathToFileURL(resolve(root, "test/load/http-performance/fixtures.ts")).href;
  const fixtureModule = await import(fixtureUrl) as typeof import("./fixtures");
  const fixture = await fixtureModule.createListenerFixture({
    framework: variant.framework as never,
    scenario: variant.scenario,
    ...(variant.settings === undefined ? {} : { settings: variant.settings }),
    ...(variant.guardCount === undefined ? {} : { guardCount: variant.guardCount as never }),
  });
  const listener = fixture.listen();
  console.log(JSON.stringify({ type: "ready", url: listener.url.href, workloads: fixture.workloads, fixtureStartupMs: performance.now() - began } satisfies Ready));
  let lastTelemetryAt: number | undefined;
  const emitTelemetry = () => {
    const emittedAt = performance.now();
    const cpu = process.cpuUsage(cpuStart);
    // The first sample has no predecessor; counting process start as one made
    // fixture startup look like a 40 ms event-loop stall in every trial.
    const lagMs = lastTelemetryAt === undefined ? 0 : Math.max(0, emittedAt - lastTelemetryAt - SERVER_TELEMETRY_INTERVAL_MS);
    lastTelemetryAt = emittedAt;
    console.log(JSON.stringify({ type: "telemetry", elapsedMs: emittedAt - began, cpuMs: (cpu.user + cpu.system) / 1_000, rssBytes: process.memoryUsage().rss, at: Date.now(), lagMs: Number(lagMs.toFixed(3)) } satisfies Telemetry));
  };
  emitTelemetry();
  // 100 ms sampling could not bracket the ~250-300 ms measured windows that
  // produced the T432 fixed-concurrency rows; 20 ms keeps boundary skew small.
  const timer = setInterval(emitTelemetry, SERVER_TELEMETRY_INTERVAL_MS);
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    try { await listener.stop(); } finally { process.exit(0); }
  };
  process.on("SIGTERM", () => { void stop(); });
  process.on("SIGINT", () => { void stop(); });
}

function round3(value: number): number {
  return Number(value.toFixed(3));
}

/** Samples the generator's own event loop; stalls here inflate measured latency. */
function startEventLoopLagMonitor(intervalMs = 10) {
  const delays: number[] = [];
  let expected = performance.now() + intervalMs;
  const timer = setInterval(() => {
    const at = performance.now();
    delays.push(Math.max(0, at - expected));
    expected = at + intervalMs;
  }, intervalMs);
  return { stop() { clearInterval(timer); return summarizeEventLoopLag(delays); } };
}

async function generate(input: { url: string; workloads: readonly Workload[]; connectionPolicy: "keep-alive" | "close"; warmupRequests: number; warmupMs: number; measurement: Fixed | Offered }): Promise<GeneratorResult> {
  const cpuStart = process.cpuUsage();
  const rssBeforeBytes = process.memoryUsage().rss;
  const errors: string[] = [];
  const actualHeadersByWorkload: Record<string, Record<string, string>> = {};
  const connectionSamples: (string | null)[] = [];
  // Measured samples stay separate from warm-up samples so each phase reports
  // only the sockets it actually observed.
  const measuredConnectionSamples: (string | null)[] = [];
  let workloadIndex = 0;
  let activeCounts = input.workloads.map(() => 0);
  const one = async (options: { qualify?: boolean; sampleConnection?: boolean } = {}): Promise<{ latency: number | null; headers?: Record<string, string>; connectionId?: string }> => {
    const selectedIndex = workloadIndex++ % input.workloads.length;
    const workload = input.workloads[selectedIndex]!;
    const instrumented = options.qualify === true || options.sampleConnection === true;
    activeCounts[selectedIndex] = (activeCounts[selectedIndex] ?? 0) + 1;
    const began = performance.now();
    try {
      const response = await fetch(new URL(workload.path, input.url), {
        method: workload.method ?? "GET",
        headers: { connection: input.connectionPolicy, ...(workload.body === undefined ? {} : { "content-type": "application/json" }), ...workload.requestHeaders, ...(instrumented ? { "x-fixture-connection-id": "1" } : {}) },
        ...(workload.body === undefined ? {} : { body: workload.body }),
      });
      const body = await response.text();
      const expectedBody = workload.expectedBody ?? workload.expected;
      const headersMatch = expectedHeadersMatch(response.headers, workload.expectedHeaders ?? {});
      if (response.status !== (workload.expectedStatus ?? 200) || body !== expectedBody ||
          (workload.expectedContentType !== undefined && mediaTypeEssence(response.headers.get("content-type") ?? undefined) !== mediaTypeEssence(workload.expectedContentType)) || !headersMatch) {
        throw new Error("Response mismatch: status=" + response.status + " content-type=" + response.headers.get("content-type") + " bodyBytes=" + body.length);
      }
      const headers = responseHeaders(response.headers);
      actualHeadersByWorkload[String(selectedIndex)] ??= headers;
      const connectionId = instrumented ? response.headers.get("x-fixture-connection-id") : null;
      return { latency: performance.now() - began, headers, ...(connectionId === null ? {} : { connectionId }) };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      return { latency: null };
    }
  };
  const fixed = async (count: number, concurrency: number, latency: number[], sampleTarget?: (string | null)[]) => {
    let next = 0; let completed = 0; let failed = 0;
    await Promise.all(Array.from({ length: Math.min(count, concurrency) }, async () => {
      while (true) {
        const index = next++;
        if (index >= count) return;
        // Sampled requests carry one extra request/response header for socket
        // identity; unsampled requests keep their existing headers unchanged.
        const sampleConnection = sampleTarget !== undefined && index % 64 === 0;
        const { latency: elapsed, connectionId } = await one({ sampleConnection });
        if (sampleConnection && sampleTarget) sampleTarget.push(connectionId ?? null);
        completed++;
        if (elapsed === null) failed++; else latency.push(elapsed);
      }
    }));
    return { offered: count, scheduledArrivals: count, started: count, completed, failed, dropped: 0, unfinished: 0, dispatchLatenessMs: { max: 0, p95: 0 }, drainMs: 0 };
  };
  const concurrency = "concurrency" in input.measurement ? input.measurement.concurrency : input.measurement.maxInFlight;

  console.log(JSON.stringify({ type: "phase", name: "warmup-start", at: Date.now() }));
  activeCounts = input.workloads.map(() => 0);
  const warmupLatencies: number[] = [];
  const warmupBegan = performance.now();
  const warmupRounds: number[] = [];
  let warmupOffered = 0;
  let warmupCompleted = 0;
  let warmupFailed = 0;
  let warmupElapsedMs = 0;
  let lastRoundCompleted = 0;
  let lastRoundMs = 1;
  do {
    // The requested count is a floor: a JIT/connection-pool ramp that only
    // lasts ~30 ms leaks into the measured window, so warm up to a duration.
    const roundCount = warmupRounds.length === 0
      ? input.warmupRequests
      : Math.max(64, Math.ceil((lastRoundCompleted / Math.max(lastRoundMs, 0.001)) * Math.max(input.warmupMs - warmupElapsedMs + 1, 1)));
    warmupRounds.push(roundCount);
    const roundBegan = performance.now();
    const round = await fixed(roundCount, concurrency, warmupLatencies, connectionSamples);
    lastRoundMs = performance.now() - roundBegan;
    lastRoundCompleted = round.completed;
    warmupOffered += round.offered;
    warmupCompleted += round.completed;
    warmupFailed += round.failed;
    warmupElapsedMs = performance.now() - warmupBegan;
  } while (warmupElapsedMs < input.warmupMs && warmupRounds.length < MAX_WARMUP_ROUNDS);
  const warmupWorkloadCounts = activeCounts.slice();
  const warmupErrors = errors.slice();
  errors.length = 0;
  console.log(JSON.stringify({ type: "phase", name: "warmup-end", at: Date.now() }));

  console.log(JSON.stringify({ type: "phase", name: "measurement-start", at: Date.now() }));
  activeCounts = input.workloads.map(() => 0);
  const latencies: number[] = [];
  const lagMonitor = startEventLoopLagMonitor();
  let measured: Measured;
  if ("requests" in input.measurement) {
    const began = performance.now();
    const counts = await fixed(input.measurement.requests, input.measurement.concurrency, latencies, measuredConnectionSamples);
    const elapsedMs = performance.now() - began;
    const generatorEventLoopLagMs = lagMonitor.stop();
    measured = { ...counts, elapsedMs, requestsPerSecond: (counts.completed - counts.failed) / (elapsedMs / 1000), latencyMs: summarizeLatencies(latencies), outliers: summarizeLatencyOutliers(latencies), window: measurementWindow(elapsedMs), generatorEventLoopLagMs, errors, connectionPolicy: input.connectionPolicy };
  } else {
    const { durationMs, offeredRate, maxInFlight } = input.measurement;
    let deadline = 0;
    const score: OfferedScore = { completed: 0, failed: 0, scoredCompleted: 0, scoredFailed: 0, scoredLatencies: [] };
    const schedule = await runOfferedSchedule({
      durationMs,
      offeredRate,
      maxInFlight,
      onWindowStart: (value) => { deadline = value; },
      dispatch: () => one().then(({ latency }) => {
        const completedAt = performance.now();
        recordOfferedCompletion(score, completedAt, deadline, latency);
      }),
    });
    const generatorEventLoopLagMs = lagMonitor.stop();
    const elapsedMs = durationMs;
    const lateness = schedule.dispatchLatenessMs;
    const latencyMs = summarizeLatencies(score.scoredLatencies);
    measured = {
      offered: schedule.scheduledArrivals, scheduledArrivals: schedule.scheduledArrivals, started: schedule.started,
      completed: score.completed, failed: score.failed, scoredCompleted: score.scoredCompleted, scoredFailed: score.scoredFailed,
      dropped: schedule.dropped, droppedByReason: schedule.droppedByReason, lateArrivals: schedule.lateArrivals,
      unfinished: schedule.started - score.completed,
      dispatchLatenessMs: { max: Number(lateness.reduce((max, value) => Math.max(max, value), 0).toFixed(3)), p95: percentile(lateness, .95) ?? 0 },
      drainMs: schedule.drainMs, elapsedMs, requestsPerSecond: score.scoredCompleted / (elapsedMs / 1000),
      latencyMs, outliers: summarizeLatencyOutliers(score.scoredLatencies),
      window: measurementWindow(elapsedMs),
      pacing: { releaseQuantumMs: schedule.releaseQuantumMs, maxReleaseBatch: schedule.maxReleaseBatch, maxSlotWaitMs: schedule.maxSlotWaitMs, lateThresholdMs: schedule.lateThresholdMs },
      headroom: offeredHeadroom(offeredRate, maxInFlight, latencyMs, score.scoredLatencies),
      generatorEventLoopLagMs, errors, connectionPolicy: input.connectionPolicy,
    };
  }
  const measuredWorkloadCounts = activeCounts.slice();
  console.log(JSON.stringify({ type: "phase", name: "measurement-end", at: Date.now() }));
  const cpu = process.cpuUsage(cpuStart);
  const qualificationBefore = errors.length;
  const qualification = [await one({ qualify: true }), await one({ qualify: true })];
  errors.length = qualificationBefore;
  const ids = qualification.map((entry) => entry.connectionId);
  const observed = input.connectionPolicy !== "keep-alive" ? false : ids.every((id) => id !== undefined) ? ids[0] === ids[1] : null;
  const measuredTraffic: MeasuredConnectionReuse = "requests" in input.measurement
    ? summarizeMeasuredConnectionReuse(measuredConnectionSamples, measured.started)
    : { requests: measured.started, sampled: 0, available: false, socketCount: 0, reused: false, verified: false, observed: null, reason: "offered-load phase is not instrumented" };
  return {
    warmup: {
      offered: warmupOffered, scheduledArrivals: warmupOffered, started: warmupOffered, completed: warmupCompleted, failed: warmupFailed,
      dropped: 0, unfinished: 0, dispatchLatenessMs: { max: 0, p95: 0 }, drainMs: 0, errors: warmupErrors,
      requested: input.warmupRequests, rounds: warmupRounds, elapsedMs: round3(warmupElapsedMs),
      requestsPerSecond: round3(warmupElapsedMs > 0 ? (warmupCompleted / warmupElapsedMs) * 1000 : 0),
      latencyMs: summarizeLatencies(warmupLatencies),
    },
    measured,
    connectionReuse: {
      policy: input.connectionPolicy,
      measuredTraffic,
      qualification: { requests: qualification.length, observed, available: ids.every((id) => id !== undefined), socketCount: ids.every((id) => id !== undefined) ? new Set(ids).size : 0 },
      warmup: summarizeConnectionIds(connectionSamples),
    },
    workloadCounts: { warmup: warmupWorkloadCounts, measured: measuredWorkloadCounts },
    actualHeadersByWorkload,
    generator: { cpuMs: (cpu.user + cpu.system) / 1000, rssBeforeBytes, rssAfterBytes: process.memoryUsage().rss },
  };
}

function spawnScript(args: string[], cwd: string, profile?: { directory: string; name: string }) {
  return Bun.spawn([process.execPath, ...(profile ? ["--cpu-prof", "--cpu-prof-dir=" + profile.directory, "--cpu-prof-name=" + profile.name] : []), runnerPath, ...args], { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore" });
}

async function readLines(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void): Promise<void> {
  const reader = stream.getReader(); const decoder = new TextDecoder(); let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      pending += decoder.decode(value, { stream: true });
      const parts = pending.split("\n"); pending = parts.pop() ?? "";
      for (const line of parts) if (line.trim()) onLine(line);
    }
    if (pending.trim()) onLine(pending);
  } finally { reader.releaseLock(); }
}

async function waitChild(child: ReturnType<typeof Bun.spawn>, timeoutMs: number): Promise<number> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([child.exited, new Promise<never>((_, reject) => { timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("Child exceeded " + timeoutMs + " ms timeout")); }, timeoutMs); })]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

async function waitReady(child: ReturnType<typeof Bun.spawn>, ready: Promise<Ready>, timeoutMs: number, diagnostics: string[]): Promise<Ready> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      ready,
      child.exited.then((code) => { throw new Error("Server exited before readiness (" + code + "): " + diagnostics.join("\n")); }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => { reject(new Error("Server readiness exceeded " + timeoutMs + " ms: " + diagnostics.join("\n"))); }, timeoutMs); }),
    ]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

/** Waits briefly for a telemetry sample at or after a phase boundary. */
async function waitForTelemetryAfter(samples: () => readonly Telemetry[], at: number, timeoutMs: number): Promise<number> {
  const began = performance.now();
  while (!samples().some((entry) => entry.at >= at)) {
    const elapsed = performance.now() - began;
    if (elapsed >= timeoutMs) return elapsed;
    await Bun.sleep(Math.max(1, Math.min(20, timeoutMs - elapsed)));
  }
  return performance.now() - began;
}

async function runTrial(config: PairedConfig, variant: Variant, trial: number): Promise<Record<string, unknown>> {
  const timeout = config.timeoutMs ?? 300_000;
  const root = resolve(variant.sourceRoot);
  const profile = config.profileServer ? { directory: config.profileDir ?? resolve("test/load/results/paired-profiles"), name: variant.id.replace(/[^a-zA-Z0-9_-]/g, "_") + "-trial-" + trial + ".cpuprofile" } : undefined;
  if (profile) await mkdir(profile.directory, { recursive: true });
  const processSpawnedAt = performance.now();
  const server = spawnScript(["--paired-server-child", root, JSON.stringify(variant)], root, profile);
  const telemetry: Telemetry[] = []; const diagnostics: string[] = [];
  let resolveReady!: (value: Ready) => void;
  const readyPromise = new Promise<Ready>((resolveReadyPromise) => { resolveReady = resolveReadyPromise; });
  const readPromise = readLines(server.stdout as ReadableStream<Uint8Array>, (line) => {
    try {
      const record = JSON.parse(line) as Ready | Telemetry;
      if (record.type === "ready") resolveReady(record); else telemetry.push(record);
    } catch { diagnostics.push(line); }
  });
  const serverError = new Response(server.stderr as ReadableStream<Uint8Array>).text().then((text) => { if (text.trim()) diagnostics.push(text.trim()); });
  let generator: ReturnType<typeof Bun.spawn> | undefined;
  try {
    const ready = await waitReady(server, readyPromise, timeout, diagnostics);
    const serverReadyAt = performance.now();
    if (!ready.workloads.length) throw new Error("Fixture returned no workloads for " + variant.id);
    generator = spawnScript(["--paired-generator-child", JSON.stringify({ url: ready.url, workloads: ready.workloads, connectionPolicy: config.connectionPolicy, warmupRequests: config.warmupRequests, warmupMs: config.warmupMs, measurement: config.measurement })], root);
    const generatorRecords: string[] = [];
    const generatorRead = readLines(generator.stdout as ReadableStream<Uint8Array>, (line) => generatorRecords.push(line));
    const stderrPromise = new Response(generator.stderr as ReadableStream<Uint8Array>).text();
    const code = await waitChild(generator, timeout);
    const [, stderr] = await Promise.all([generatorRead, stderrPromise]);
    if (code !== 0) throw new Error("Generator exited " + code + ": " + stderr.trim());
    const phaseRecords = generatorRecords.map((line) => JSON.parse(line) as { type: string; name?: string; at?: number; result?: GeneratorResult });
    const resultRecord = phaseRecords.find((record) => record.type === "result");
    if (!resultRecord?.result) throw new Error("Generator did not emit a result record");
    const result = resultRecord.result;
    const phaseAt = (name: string) => phaseRecords.find((record) => record.type === "phase" && record.name === name)?.at;
    const measurementEndAt = phaseAt("measurement-end");
    // The server used to be killed before a post-measurement sample existed, so
    // most trials could not bracket both phase boundaries for CPU/RSS deltas.
    const boundaryWaitMs = measurementEndAt === undefined ? 0 : await waitForTelemetryAfter(() => telemetry, measurementEndAt, TELEMETRY_BOUNDARY_WAIT_MS);
    const boundary = selectTelemetryBoundary(telemetry, phaseAt("measurement-start"), measurementEndAt);
    const rssPeak = selectTelemetryPeak(telemetry, phaseAt("measurement-start"), measurementEndAt);
    const finishedAt = performance.now();
    const snapshot = telemetrySnapshot(boundary.before, boundary.after);
    const warnings: string[] = [];
    const window = (result.measured as { window?: MeasurementWindow }).window;
    if (window !== undefined && !window.sufficient) {
      warnings.push("measurement window " + window.measuredMs + " ms is shorter than the " + window.recommendedMs + " ms recommended floor; raise the fixed request count or the offered duration before scoring");
    }
    if (!snapshot.available) warnings.push("server CPU/RSS snapshot unavailable: " + (boundary.reason ?? "unknown"));
    const measured = result.measured;
    const offeredQualification = "headroom" in measured
      ? {
          eligible: measured.window.sufficient &&
            measured.headroom.sufficientAtP99 &&
            measured.headroom.sufficientAtMax &&
            measured.failed === 0 &&
            measured.dropped === 0 &&
            measured.lateArrivals === 0 &&
            measured.unfinished === 0 &&
            result.warmup.failed === 0 &&
            snapshot.available &&
            !profile,
          reasons: [
            ...(!measured.window.sufficient ? ["measurement window is shorter than the recommended floor"] : []),
            ...(!measured.headroom.sufficientAtP99 ? ["configured in-flight capacity is insufficient at p99"] : []),
            ...(!measured.headroom.sufficientAtMax ? ["configured in-flight capacity is insufficient at observed maximum latency"] : []),
            ...(measured.failed > 0 ? ["measured requests failed"] : []),
            ...(measured.dropped > 0 ? ["offered arrivals were dropped"] : []),
            ...(measured.lateArrivals > 0 ? ["offered arrivals were late"] : []),
            ...(measured.unfinished > 0 ? ["requests remained unfinished after drain"] : []),
            ...(result.warmup.failed > 0 ? ["warm-up requests failed"] : []),
            ...(!snapshot.available ? ["server CPU/RSS measurement window is unavailable"] : []),
            ...(profile ? ["CPU profiling was enabled during this trial"] : []),
          ],
        }
      : undefined;
    return {
      variant: variant.id, framework: variant.framework, scenario: variant.scenario, trial,
      startup: { processSpawnToReadyMs: serverReadyAt - processSpawnedAt, fixtureSetupAndBindMs: ready.fixtureStartupMs }, workloads: ready.workloads, settings: variant.settings ?? null, connectionPolicy: config.connectionPolicy, ...result,
      ...(offeredQualification === undefined ? {} : { scoringEligibility: offeredQualification }),
      server: {
        phaseStartAt: phaseAt("measurement-start") ?? null, phaseEndAt: measurementEndAt ?? null, telemetrySamples: telemetry.length,
        telemetryIntervalMs: SERVER_TELEMETRY_INTERVAL_MS, boundaryWaitMs: round3(boundaryWaitMs),
        boundaryStartSkewMs: boundary.startSkewMs, boundaryEndSkewMs: boundary.endSkewMs, boundaryReason: boundary.reason,
        eventLoopLagMs: summarizeEventLoopLag(telemetry.map((entry) => entry.lagMs)),
        ...snapshot,
        rssPeakBytes: rssPeak.rssBytes,
        rssTelemetrySamples: rssPeak.samples,
        rssPeakReason: rssPeak.reason,
        profilingEnabled: Boolean(profile),
        scoringEnabled: !profile && (offeredQualification?.eligible ?? true),
        profileFile: profile ? resolve(profile.directory, profile.name) : null,
      },
      warnings,
      wallMs: finishedAt - processSpawnedAt, childDiagnostics: stderr.trim(),
    };
  } catch (error) {
    if (generator && generator.exitCode === null) { generator.kill("SIGKILL"); await generator.exited; }
    throw error;
  } finally {
    if (server.exitCode === null) {
      server.kill("SIGTERM");
      try { await waitChild(server, 5_000); } catch { if (server.exitCode === null) server.kill("SIGKILL"); await server.exited; }
    }
    await Promise.allSettled([readPromise, serverError]);
  }
}

export async function runPaired(config: PairedConfig): Promise<Record<string, unknown>> {
  const configuredOrder = config.trialOrder?.length ? config.trialOrder.map((id) => config.variants.find((v) => v.id === id)!) : config.variants;
  const results: Record<string, unknown>[] = [];
  const generatedAt = new Date().toISOString();
  const persist = async (failure?: { trial: number; variant: string; message: string }) => {
    if (!config.output) return;
    const artifact = { schemaVersion: 1, generatedAt, status: failure ? "failed" : "running", configuration: config, results, ...(failure ? { failure } : {}) };
    await Bun.write(resolve(config.output), JSON.stringify(artifact, null, 2) + "\n");
  };
  for (let trial = 1; trial <= config.trials; trial++) for (const variant of orderVariantsForTrial(configuredOrder, trial, config.balancedOrder === true)) {
    try {
      results.push(await runTrial(config, variant, trial));
      await persist();
    } catch (error) {
      await persist({ trial, variant: variant.id, message: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }
  const artifact = { schemaVersion: 1, generatedAt, status: "complete", configuration: config, results };
  if (config.output) await Bun.write(resolve(config.output), JSON.stringify(artifact, null, 2) + "\n");
  return artifact;
}

async function smoke(): Promise<Record<string, unknown>> {
  const root = process.cwd();
  return runPaired(validateConfig({
    variants: [
      { id: "raw-bun", sourceRoot: root, framework: "raw-bun-fetch", scenario: "guarded-json" },
      { id: "rossa", sourceRoot: root, framework: "rossa", scenario: "guarded-json", guardCount: 0 },
    ],
    connectionPolicy: "keep-alive", warmupRequests: 4, warmupMs: 0, measurement: { requests: 20, concurrency: 2 }, trials: 1, timeoutMs: 30_000,
  }));
}

async function main(): Promise<void> {
  if (process.argv[2] === "--paired-server-child") {
    await serveChild(process.argv[3]!, JSON.parse(process.argv[4]!) as Variant); return;
  }
  if (process.argv[2] === "--paired-generator-child") {
    console.log(JSON.stringify({ type: "result", result: await generate(JSON.parse(process.argv[3]!)) })); return;
  }
  let result: Record<string, unknown>;
  if (process.argv[2] === "--smoke") result = await smoke();
  else if (process.argv[2] === "--config") {
    const path = process.argv[3]; if (!path) throw new Error("--config requires a JSON file path");
    const config = validateConfig(JSON.parse(await readFile(resolve(path), "utf8")));
    result = await runPaired(config);
  } else throw new Error("Usage: bun run test/load/http-performance/paired-listener.ts --smoke | --config <path>");
  console.log(JSON.stringify(result));
}

if (import.meta.main) main().catch((error) => { console.error(error instanceof Error ? error.stack ?? error.message : String(error)); process.exitCode = 1; });
