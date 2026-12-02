import { cpus, hostname, release } from "node:os";

type ServerMode = "raw-bun" | "rossa";

type Config = {
  peakRps: number;
  warmupMs: number;
  warmupRps: number;
  rampUpMs: number;
  plateauMs: number;
  rampDownMs: number;
  samples: number;
  maxInFlight: number;
  maxScheduleLatenessMs: number;
  requestTimeoutMs: number;
  drainTimeoutMs: number;
  windowMs: number;
  maxLatencySamples: number;
  serverTelemetryMs: number;
  connectionPolicy: "keep-alive";
};

function positiveInt(name: string, fallback: number, maximum = Number.MAX_SAFE_INTEGER): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be a positive safe integer no greater than ${maximum}`);
  }
  return value;
}

function readConfig(): Config {
  const config: Config = {
    peakRps: positiveInt("BENCH_ARRIVAL_PEAK_RPS", 10_000, 1_000_000),
    warmupMs: positiveInt("BENCH_ARRIVAL_WARMUP_MS", 5_000, 3_600_000),
    warmupRps: positiveInt("BENCH_ARRIVAL_WARMUP_RPS", 1_000, 1_000_000),
    rampUpMs: positiveInt("BENCH_ARRIVAL_RAMP_UP_MS", 10_000, 3_600_000),
    plateauMs: positiveInt("BENCH_ARRIVAL_PLATEAU_MS", 30_000, 3_600_000),
    rampDownMs: positiveInt("BENCH_ARRIVAL_RAMP_DOWN_MS", 10_000, 3_600_000),
    samples: positiveInt("BENCH_ARRIVAL_SAMPLES", 3, 100),
    maxInFlight: positiveInt("BENCH_ARRIVAL_MAX_IN_FLIGHT", 2_000, 100_000),
    maxScheduleLatenessMs: positiveInt("BENCH_ARRIVAL_MAX_SCHEDULE_LATENESS_MS", 5, 60_000),
    requestTimeoutMs: positiveInt("BENCH_ARRIVAL_REQUEST_TIMEOUT_MS", 5_000, 300_000),
    drainTimeoutMs: positiveInt("BENCH_ARRIVAL_DRAIN_TIMEOUT_MS", 10_000, 300_000),
    windowMs: positiveInt("BENCH_ARRIVAL_WINDOW_MS", 5_000, 60_000),
    maxLatencySamples: positiveInt("BENCH_ARRIVAL_MAX_LATENCY_SAMPLES", 50_000, 1_000_000),
    serverTelemetryMs: positiveInt("BENCH_ARRIVAL_SERVER_TELEMETRY_MS", 1_000, 60_000),
    connectionPolicy: "keep-alive",
  };
  if (config.warmupRps > config.peakRps) throw new Error("BENCH_ARRIVAL_WARMUP_RPS must not exceed peak RPS");
  if (config.samples < 3) throw new Error("BENCH_ARRIVAL_SAMPLES must be at least 3");
  if (Math.ceil((config.rampUpMs + config.plateauMs + config.rampDownMs) / config.windowMs) > 10_000) {
    throw new Error("Configured duration/window combination would create more than 10,000 metric windows");
  }
  return config;
}

function round(value: number, digits = 3): number {
  return Number(value.toFixed(digits));
}

function percentile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!);
}

// Floyd's algorithm chooses a uniform subset without replacement in O(k)
// expected time and O(k) space, regardless of the population size.
function uniformSubset(populationSize: number, sampleSize: number): number[] {
  const selected = new Set<number>();
  for (let value = populationSize - sampleSize; value < populationSize; value += 1) {
    const candidate = Math.floor(Math.random() * (value + 1));
    selected.add(selected.has(candidate) ? value : candidate);
  }
  return [...selected];
}

// Merge an existing uniform sample of `priorCount` observations with a new
// group, retaining a uniform sample of the combined population. The number of
// prior observations in a uniform final sample is hypergeometric; after drawing
// that count, uniform subsets from each side complete the merge.
function mergeUniformSample<T>(
  sample: T[],
  priorCount: number,
  incomingCount: number,
  capacity: number,
  incomingValueAt: (index: number) => T,
): void {
  const targetSize = Math.min(capacity, priorCount + incomingCount);
  let priorSelected = 0;
  let priorRemaining = priorCount;
  let incomingRemaining = incomingCount;
  for (let draw = 0; draw < targetSize; draw += 1) {
    if (Math.random() * (priorRemaining + incomingRemaining) < priorRemaining) {
      priorSelected += 1;
      priorRemaining -= 1;
    } else {
      incomingRemaining -= 1;
    }
  }

  const priorIndexes = uniformSubset(sample.length, priorSelected);
  const incomingIndexes = uniformSubset(incomingCount, targetSize - priorSelected);
  const merged: T[] = [];
  for (const index of priorIndexes) merged.push(sample[index]!);
  for (const index of incomingIndexes) merged.push(incomingValueAt(index));
  sample.length = 0;
  for (const value of merged) sample.push(value);
}

type WindowMetrics = {
  index: number;
  startOffsetMs: number;
  durationMs: number;
  offered: number;
  started: number;
  completed: number;
  dropped: number;
  lateArrivals: number;
  errors: number;
  latencyCount: number;
  latencies: number[];
};

type ArrivalResult = {
  phase: "warmup" | "measured";
  durationMs: number;
  offered: number;
  started: number;
  completed: number;
  dropped: number;
  lateArrivals: number;
  errors: number;
  timedOutOrUnfinished: number;
  maxObservedInFlight: number;
  schedulerTiming: {
    attemptedDueArrivals: number;
    deadlineToleranceMs: number;
    scheduleLatenessSampleCount: number;
    scheduleLatenessMs: { p50: number | null; p95: number | null; p99: number | null; max: number };
    schedulerWakeups: number;
    schedulerWakeLatenessSampleCount: number;
    schedulerWakeLatenessMs: { p50: number | null; p95: number | null; p99: number | null; max: number };
    maxBatchSize: number;
    maxBatchIssueDurationMs: number;
    expiredGroupCount: number;
    expiredGroupArrivals: number;
    bulkMergeGroupCount: number;
    bulkMergeArrivals: number;
    expiredGroupAccountingDurationMs: number;
    maxExpiredGroupAccountingDurationMs: number;
  };
  latencyMs: { p50: number | null; p95: number | null; p99: number | null };
  windows?: Array<Record<string, unknown>>;
};

function rampRateAt(offsetMs: number, config: Config): number {
  if (offsetMs < config.rampUpMs) {
    return config.peakRps * offsetMs / config.rampUpMs;
  }
  if (offsetMs < config.rampUpMs + config.plateauMs) return config.peakRps;
  const downOffset = offsetMs - config.rampUpMs - config.plateauMs;
  return config.peakRps * Math.max(0, 1 - downOffset / config.rampDownMs);
}

function cumulativeArrivalsAt(offsetMs: number, config: Config): number {
  const elapsedMs = Math.max(0, Math.min(offsetMs, config.rampUpMs + config.plateauMs + config.rampDownMs));
  if (elapsedMs <= config.rampUpMs) {
    return config.peakRps * elapsedMs * elapsedMs / (2_000 * config.rampUpMs);
  }
  const rampUpCount = config.peakRps * config.rampUpMs / 2_000;
  const plateauEndMs = config.rampUpMs + config.plateauMs;
  if (elapsedMs <= plateauEndMs) {
    return rampUpCount + config.peakRps * (elapsedMs - config.rampUpMs) / 1_000;
  }
  const downElapsedMs = elapsedMs - plateauEndMs;
  const plateauCount = config.peakRps * config.plateauMs / 1_000;
  return rampUpCount + plateauCount + config.peakRps *
    (downElapsedMs - downElapsedMs * downElapsedMs / (2 * config.rampDownMs)) / 1_000;
}

// Invert the integrated piecewise-linear rate curve. Each integer arrival number
// gets a fixed due time from the offered schedule; response completion never
// advances, delays, or replenishes the schedule.
function arrivalOffsetFor(index: number, config: Config): number {
  const rampCount = config.peakRps * config.rampUpMs / 2_000;
  const plateauCount = config.peakRps * config.plateauMs / 1_000;
  const downCount = config.peakRps * config.rampDownMs / 2_000;
  const count = index + 1;
  if (count <= rampCount) return Math.sqrt(2 * count * config.rampUpMs * 1_000 / config.peakRps);
  if (count <= rampCount + plateauCount) {
    return config.rampUpMs + (count - rampCount) * 1_000 / config.peakRps;
  }
  const remainder = Math.min(downCount, count - rampCount - plateauCount);
  const remainingRateFraction = Math.sqrt(Math.max(0, 1 - remainder * 2_000 / (config.peakRps * config.rampDownMs)));
  return config.rampUpMs + config.plateauMs + config.rampDownMs * (1 - remainingRateFraction);
}

async function runArrivalPhase(
  url: string,
  phase: "warmup" | "measured",
  config: Config,
): Promise<ArrivalResult> {
  const durationMs = phase === "warmup"
    ? config.warmupMs
    : config.rampUpMs + config.plateauMs + config.rampDownMs;
  const windows: WindowMetrics[] = phase === "measured"
    ? Array.from({ length: Math.ceil(durationMs / config.windowMs) }, (_, index) => ({
      index: index + 1,
      startOffsetMs: index * config.windowMs,
      durationMs: Math.min(config.windowMs, durationMs - index * config.windowMs),
      offered: 0, started: 0, completed: 0, dropped: 0, lateArrivals: 0, errors: 0,
      latencyCount: 0, latencies: [],
    }))
    : [];
  const perWindowLatencyLimit = windows.length === 0
    ? config.maxLatencySamples
    : Math.max(1, Math.floor(config.maxLatencySamples / windows.length));
  const controllers = new Set<AbortController>();
  const pending = new Set<Promise<void>>();
  const latencies: number[] = [];
  const scheduleLatenessSamples: number[] = [];
  const schedulerWakeLatenessSamples: number[] = [];
  const sample = (values: number[], value: number, count: number, limit = config.maxLatencySamples) => {
    if (values.length < limit) values.push(value);
    else {
      const replacement = Math.floor(Math.random() * count);
      if (replacement < values.length) values[replacement] = value;
    }
  };
  let offered = 0;
  let started = 0;
  let completed = 0;
  let dropped = 0;
  let lateArrivals = 0;
  let errors = 0;
  let latencyCount = 0;
  let maxObservedInFlight = 0;
  let scheduleLatenessCount = 0;
  let maxScheduleLatenessMs = 0;
  let schedulerWakeups = 0;
  let maxSchedulerWakeLatenessMs = 0;
  let maxBatchSize = 0;
  let maxBatchIssueDurationMs = 0;
  let expiredGroupCount = 0;
  let expiredGroupArrivals = 0;
  let bulkMergeGroupCount = 0;
  let bulkMergeArrivals = 0;
  let expiredGroupAccountingDurationMs = 0;
  let maxExpiredGroupAccountingDurationMs = 0;
  const phaseStart = performance.now();
  let expectedWakeAt: number | undefined;
  const nominalRps = phase === "warmup" ? Math.min(config.warmupRps, config.peakRps) : 0;
  const dueOffsetFor = (arrivalIndex: number) => phase === "warmup"
    ? arrivalIndex * 1_000 / nominalRps
    : arrivalOffsetFor(arrivalIndex, config);

  const issue = (dueOffsetMs: number, window?: WindowMetrics) => {
    offered += 1;
    if (window) window.offered += 1;
    const latenessMs = performance.now() - (phaseStart + dueOffsetMs);
    scheduleLatenessCount += 1;
    maxScheduleLatenessMs = Math.max(maxScheduleLatenessMs, latenessMs);
    sample(scheduleLatenessSamples, latenessMs, scheduleLatenessCount);
    if (latenessMs > config.maxScheduleLatenessMs || controllers.size >= config.maxInFlight) {
      dropped += 1;
      if (latenessMs > config.maxScheduleLatenessMs) lateArrivals += 1;
      if (window) {
        window.dropped += 1;
        if (latenessMs > config.maxScheduleLatenessMs) window.lateArrivals += 1;
      }
      return;
    }
    const controller = new AbortController();
    controllers.add(controller);
    started += 1;
    if (window) window.started += 1;
    maxObservedInFlight = Math.max(maxObservedInFlight, controllers.size);
    const requestStart = performance.now();
    let task!: Promise<void>;
    task = (async () => {
      try {
        const response = await fetch(url, {
          method: "GET",
          headers: { connection: "keep-alive" },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(config.requestTimeoutMs)]),
        });
        const body = await response.text();
        if (response.status !== 200 || body !== "ok") {
          throw new Error(`Unexpected response ${response.status}: ${body}`);
        }
        const elapsedMs = performance.now() - requestStart;
        completed += 1;
        if (window) window.completed += 1;
        latencyCount += 1;
        sample(latencies, elapsedMs, latencyCount);
        if (window) {
          window.latencyCount += 1;
          sample(window.latencies, elapsedMs, window.latencyCount, perWindowLatencyLimit);
        }
      } catch {
        completed += 1;
        errors += 1;
        if (window) {
          window.completed += 1;
          window.errors += 1;
          window.latencyCount += 1;
          sample(window.latencies, performance.now() - requestStart, window.latencyCount, perWindowLatencyLimit);
        }
        latencyCount += 1;
        sample(latencies, performance.now() - requestStart, latencyCount);
      } finally {
        controllers.delete(controller);
        pending.delete(task);
      }
    })();
    pending.add(task);
  };

  let index = 0;
  while (true) {
    const wakeNow = performance.now();
    if (expectedWakeAt !== undefined) {
      schedulerWakeups += 1;
      const wakeLatenessMs = Math.max(0, wakeNow - expectedWakeAt);
      maxSchedulerWakeLatenessMs = Math.max(maxSchedulerWakeLatenessMs, wakeLatenessMs);
      sample(schedulerWakeLatenessSamples, wakeLatenessMs, schedulerWakeups);
    }
    const elapsedMs = Math.max(0, Math.min(durationMs, performance.now() - phaseStart));
    const cumulativeDue = phase === "warmup"
      ? nominalRps * elapsedMs / 1_000
      : cumulativeArrivalsAt(elapsedMs, config);
    const dueCount = phase === "warmup"
      ? Math.floor(cumulativeDue + Number.EPSILON * Math.max(1, cumulativeDue) * 4) + 1
      : Math.floor(cumulativeDue + Number.EPSILON * Math.max(1, cumulativeDue) * 4);
    const batchStart = performance.now();
    let batchSize = 0;
    while (index < dueCount) {
      const dueOffsetMs = dueOffsetFor(index);
      if (dueOffsetMs >= durationMs || dueOffsetMs > elapsedMs) break;
      // Check again after each request: issuing one can itself make the rest
      // of the batch late. Find the expired prefix at a single observation time.
      const expiredAt = performance.now();
      if (expiredAt - (phaseStart + dueOffsetMs) > config.maxScheduleLatenessMs) {
        const expiredGroupAccountingStart = performance.now();
        let low = index + 1;
        let high = dueCount;
        while (low < high) {
          const middle = low + Math.floor((high - low) / 2);
          const middleDue = dueOffsetFor(middle);
          if (expiredAt - (phaseStart + middleDue) > config.maxScheduleLatenessMs &&
            middleDue < durationMs && middleDue <= elapsedMs) low = middle + 1;
          else high = middle;
        }
        const expiredCount = low - index;
        const window = phase === "measured"
          ? windows[Math.min(Math.floor(Math.max(0, expiredAt - phaseStart) / config.windowMs), windows.length - 1)]
          : undefined;
        offered += expiredCount;
        dropped += expiredCount;
        lateArrivals += expiredCount;
        if (window) {
          window.offered += expiredCount;
          window.dropped += expiredCount;
          window.lateArrivals += expiredCount;
        }
        maxScheduleLatenessMs = Math.max(maxScheduleLatenessMs, expiredAt - (phaseStart + dueOffsetMs));
        const priorScheduleCount = scheduleLatenessCount;
        scheduleLatenessCount += expiredCount;
        if (expiredCount > config.maxLatencySamples) {
          bulkMergeGroupCount += 1;
          bulkMergeArrivals += expiredCount;
          mergeUniformSample(
            scheduleLatenessSamples,
            priorScheduleCount,
            expiredCount,
            config.maxLatencySamples,
            (offset) => expiredAt - (phaseStart + dueOffsetFor(index + offset)),
          );
        } else {
          for (let offset = 0; offset < expiredCount; offset += 1) {
            const arrivalIndex = index + offset;
            const seenCount = priorScheduleCount + offset + 1;
            const slot = scheduleLatenessSamples.length < config.maxLatencySamples
              ? scheduleLatenessSamples.length
              : Math.floor(Math.random() * seenCount);
            if (slot < config.maxLatencySamples) {
              scheduleLatenessSamples[slot] = expiredAt - (phaseStart + dueOffsetFor(arrivalIndex));
            }
          }
        }
        expiredGroupCount += 1;
        expiredGroupArrivals += expiredCount;
        index = low;
        batchSize += expiredCount;
        const groupAccountingDurationMs = performance.now() - expiredGroupAccountingStart;
        expiredGroupAccountingDurationMs += groupAccountingDurationMs;
        maxExpiredGroupAccountingDurationMs = Math.max(
          maxExpiredGroupAccountingDurationMs,
          groupAccountingDurationMs,
        );
        continue;
      }
      const launchOffsetMs = Math.max(0, performance.now() - phaseStart);
      const window = phase === "measured"
        ? windows[Math.min(Math.floor(launchOffsetMs / config.windowMs), windows.length - 1)]
        : undefined;
      issue(dueOffsetMs, window);
      index += 1;
      batchSize += 1;
    }
    maxBatchSize = Math.max(maxBatchSize, batchSize);
    maxBatchIssueDurationMs = Math.max(maxBatchIssueDurationMs, performance.now() - batchStart);
    if (elapsedMs >= durationMs) break;
    const sleepMs = Math.min(1, durationMs - elapsedMs);
    expectedWakeAt = performance.now() + sleepMs;
    await Bun.sleep(sleepMs);
  }

  const measuredEnd = phaseStart + durationMs;
  while (performance.now() < measuredEnd) await Bun.sleep(Math.min(10, measuredEnd - performance.now()));
  const drainDeadline = performance.now() + config.drainTimeoutMs;
  while (pending.size > 0 && performance.now() < drainDeadline) {
    await Promise.race([Promise.allSettled([...pending]), Bun.sleep(10)]);
  }
  const timedOutOrUnfinished = pending.size;
  if (pending.size > 0) {
    for (const controller of controllers) controller.abort();
    await Promise.allSettled([...pending]);
  }
  const result: ArrivalResult = {
    phase,
    durationMs,
    offered,
    started,
    completed,
    dropped,
    lateArrivals,
    errors,
    timedOutOrUnfinished,
    maxObservedInFlight,
    schedulerTiming: {
      attemptedDueArrivals: scheduleLatenessCount,
      deadlineToleranceMs: config.maxScheduleLatenessMs,
      scheduleLatenessSampleCount: scheduleLatenessSamples.length,
      scheduleLatenessMs: {
        p50: percentile(scheduleLatenessSamples, 0.5),
        p95: percentile(scheduleLatenessSamples, 0.95),
        p99: percentile(scheduleLatenessSamples, 0.99),
        max: round(maxScheduleLatenessMs),
      },
      schedulerWakeups,
      schedulerWakeLatenessSampleCount: schedulerWakeLatenessSamples.length,
      schedulerWakeLatenessMs: {
        p50: percentile(schedulerWakeLatenessSamples, 0.5),
        p95: percentile(schedulerWakeLatenessSamples, 0.95),
        p99: percentile(schedulerWakeLatenessSamples, 0.99),
        max: round(maxSchedulerWakeLatenessMs),
      },
      maxBatchSize,
      maxBatchIssueDurationMs: round(maxBatchIssueDurationMs),
      expiredGroupCount,
      expiredGroupArrivals,
      bulkMergeGroupCount,
      bulkMergeArrivals,
      expiredGroupAccountingDurationMs: round(expiredGroupAccountingDurationMs),
      maxExpiredGroupAccountingDurationMs: round(maxExpiredGroupAccountingDurationMs),
    },
    latencyMs: {
      p50: percentile(latencies, 0.5),
      p95: percentile(latencies, 0.95),
      p99: percentile(latencies, 0.99),
    },
  };
  if (phase === "measured") {
    result.windows = windows.map((window) => ({
      index: window.index,
      startOffsetMs: window.startOffsetMs,
      durationMs: window.durationMs,
      targetRateAtStartRps: round(rampRateAt(window.startOffsetMs, config), 2),
      targetRateAtEndRps: round(rampRateAt(window.startOffsetMs + window.durationMs, config), 2),
      offered: window.offered,
      started: window.started,
      completed: window.completed,
      dropped: window.dropped,
      lateArrivals: window.lateArrivals,
      errors: window.errors,
      offeredRateRps: round(window.offered / (window.durationMs / 1_000), 2),
      completedRateRps: round(window.completed / (window.durationMs / 1_000), 2),
      latencySampleCount: window.latencyCount,
      latencyMs: {
        p50: percentile(window.latencies, 0.5),
        p95: percentile(window.latencies, 0.95),
        p99: percentile(window.latencies, 0.99),
      },
    }));
  }
  return result;
}

async function runServer(mode: ServerMode): Promise<void> {
  let server: ReturnType<typeof Bun.serve>;
  if (mode === "raw-bun") {
    server = Bun.serve({
      hostname: "127.0.0.1", port: 0,
      fetch(request) {
        if (request.method !== "GET" || new URL(request.url).pathname !== "/plain") return new Response("Not Found", { status: 404 });
        return new Response("ok", { headers: { "content-type": "text/plain;charset=utf-8" } });
      },
    });
  } else {
    const { Rossa, Methods, route } = await import("../../src/index");
    @route("/plain")
    class PlainRoute extends Methods {
      get(): Response { return new Response("ok", { headers: { "content-type": "text/plain;charset=utf-8" } }); }
    }
    const app = new Rossa({ Encoding: "none" });
    app.register(PlainRoute);
    server = app.serve({ hostname: "127.0.0.1", port: 0 });
  }
  const startedAt = Date.now();
  const telemetry = () => {
    const cpu = process.cpuUsage();
    console.log(JSON.stringify({
      type: "telemetry", timestampMs: Date.now(), elapsedMs: Date.now() - startedAt,
      cpuUserMs: round(cpu.user / 1_000, 2), cpuSystemMs: round(cpu.system / 1_000, 2),
      rssMiB: round(process.memoryUsage().rss / 1024 / 1024, 2),
    }));
  };
  console.log(JSON.stringify({ type: "ready", mode, port: server.port }));
  telemetry();
  const timer = setInterval(telemetry, positiveInt("BENCH_ARRIVAL_SERVER_TELEMETRY_MS", 1_000, 60_000));
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    await server.stop(true);
    telemetry();
  };
  process.on("SIGTERM", () => { void shutdown(); });
  process.on("SIGINT", () => { void shutdown(); });
}

type ServerChild = Bun.Subprocess<"ignore", "pipe", "pipe">;

async function stopChild(child: ServerChild): Promise<void> {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");
  const timer = setTimeout(() => child.kill("SIGKILL"), 2_000);
  try { await child.exited; } finally { clearTimeout(timer); }
}

async function runGenerator(url: string, config: Config): Promise<Record<string, unknown>> {
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  const warmup = await runArrivalPhase(url, "warmup", config);
  const measured = await runArrivalPhase(url, "measured", config);
  const cpu = process.cpuUsage(cpuBefore);
  return {
    warmup,
    measured,
    generatorResources: {
      cpuMs: round((cpu.user + cpu.system) / 1_000, 2),
      rssBeforeMiB: round(rssBefore / 1024 / 1024, 2),
      rssAfterMiB: round(process.memoryUsage().rss / 1024 / 1024, 2),
    },
  };
}

async function runSample(mode: ServerMode, sample: number, config: Config) {
  const server = Bun.spawn([process.execPath, Bun.main, "--server", mode], { stdout: "pipe", stderr: "pipe" });
  const telemetry: Array<Record<string, unknown>> = [];
  let stdoutTail = "";
  let stderrTail = "";
  let resolveReady!: (port: number) => void;
  let rejectReady!: (error: Error) => void;
  const ready = new Promise<number>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const stderrDone = new Response(server.stderr).text().then((text) => { stderrTail = text.slice(-8_000); });
  const outputDone = (async () => {
    const reader = server.stdout.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        stdoutTail = `${stdoutTail}${chunk}`.slice(-8_000);
        buffer += chunk;
        let newline;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          if (!line) continue;
          if (/^http:\/\/127\.0\.0\.1:\d+\/$/.test(line)) continue;
          try {
            const record = JSON.parse(line) as Record<string, unknown>;
            if (record.type === "ready" && Number.isInteger(record.port)) resolveReady(Number(record.port));
            else if (record.type === "telemetry") telemetry.push(record);
          } catch { throw new Error(`Unexpected server output: ${line}`); }
        }
      }
      if (buffer.trim()) throw new Error(`Unexpected server output: ${buffer.trim()}`);
      rejectReady(new Error("Server closed stdout before readiness"));
    } catch (error) { rejectReady(error instanceof Error ? error : new Error(String(error))); }
    finally { reader.releaseLock(); }
  })();
  try {
    const port = await Promise.race([
      ready,
      server.exited.then((code) => { throw new Error(`Server exited ${code}; stdout=${stdoutTail}; stderr=${stderrTail}`); }),
    ]);
    const generator = Bun.spawn([process.execPath, Bun.main, "--generator", `http://127.0.0.1:${port}/plain`, JSON.stringify(config)], {
      stdout: "pipe", stderr: "pipe",
    });
    const [exitCode, stdout, stderr] = await Promise.all([
      generator.exited,
      new Response(generator.stdout).text(),
      new Response(generator.stderr).text(),
    ]);
    if (exitCode !== 0) throw new Error(`Generator exited ${exitCode}: ${stderr.slice(-8_000)}`);
    return { mode, sample, load: JSON.parse(stdout) as Record<string, unknown>, serverTelemetry: telemetry };
  } finally {
    await stopChild(server);
    await Promise.all([outputDone, stderrDone]);
  }
}

async function runMain(): Promise<void> {
  const config = readConfig();
  const results = [];
  for (let sample = 1; sample <= config.samples; sample += 1) {
    const modes: ServerMode[] = sample % 2 ? ["raw-bun", "rossa"] : ["rossa", "raw-bun"];
    for (const mode of modes) results.push(await runSample(mode, sample, config));
  }
  console.log(JSON.stringify({
    metadata: {
      bun: Bun.version, os: `${process.platform}-${process.arch} ${release()}`, host: hostname(),
      cpu: cpus()[0]?.model ?? "unreported", logicalCpuCount: cpus().length,
      config,
      notes: [
        "The open schedule assigns arrivals from the configured rate curve using monotonic due times; response completion does not create or delay scheduled arrivals.",
        "Offers exceeding schedule-lateness or in-flight limits are explicitly dropped. Offered, started, completed, dropped, errors, and late arrivals are separate counts; offered rate is not a claim that the target was sustained.",
        "Each server and generator runs in a separate child process. Generator CPU/RSS and server CPU/RSS telemetry are reported separately.",
        "The local profile uses GET /plain expecting status 200 and body ok with explicit keep-alive. It does not establish the owner's production route mix or connection policy.",
        "Latency samples are reservoir-bounded per window and overall. In-flight requests are capped; RSS values are observations, not a proof of a memory bound or absence of leaks.",
      "Scheduler timing records bounded reservoir percentiles and all-observation maxima for due-arrival and wakeup lateness, plus the largest batch and its synchronous issue duration; it does not change scheduling or drop rules.",
      ],
    },
    results,
  }, null, 2));
  const failures = results.some(({ load }) => {
    const value = load as { warmup?: ArrivalResult; measured?: ArrivalResult };
    return (value.warmup?.errors ?? 0) > 0 || (value.measured?.errors ?? 0) > 0 ||
      (value.measured?.dropped ?? 0) > 0 || (value.measured?.lateArrivals ?? 0) > 0;
  });
  if (failures) process.exitCode = 1;
}

const mode = process.argv[2];
if (mode === "--server") {
  const serverMode = process.argv[3];
  if (serverMode !== "raw-bun" && serverMode !== "rossa") throw new Error("Server mode must be raw-bun or rossa");
  await runServer(serverMode);
} else if (mode === "--generator") {
  const url = process.argv[3];
  const config = JSON.parse(process.argv[4] ?? "") as Config;
  if (!url) throw new Error("Generator URL is required");
  console.log(JSON.stringify(await runGenerator(url, config)));
} else {
  await runMain();
}
