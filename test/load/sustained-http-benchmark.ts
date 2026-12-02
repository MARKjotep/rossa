import { cpus, hostname, release } from "node:os";

type ServerMode = "raw-bun" | "rossa";
const connectionPolicy = "Connection: close";

function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive safe integer`);
  }
  return value;
}

function requiredPositiveInt(name: string): number {
  const raw = process.env[name];
  if (raw === undefined) throw new Error(`${name} is required when staged mode is enabled`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive safe integer`);
  }
  return value;
}

function percentile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!.toFixed(3));
}

function round(value: number, digits = 3): number {
  return Number(value.toFixed(digits));
}

function readConfig() {
  const staged = process.env.BENCH_SUSTAINED_STAGED === "1";
  const config = {
    warmupMs: positiveInt("BENCH_SUSTAINED_WARMUP_MS", 5_000),
    durationMs: positiveInt("BENCH_SUSTAINED_DURATION_MS", 30_000),
    concurrency: positiveInt("BENCH_SUSTAINED_CONCURRENCY", 8),
    samples: positiveInt("BENCH_SUSTAINED_SAMPLES", 3),
    windowMs: positiveInt("BENCH_SUSTAINED_WINDOW_MS", 10_000),
    serverTelemetryMs: positiveInt("BENCH_SUSTAINED_SERVER_TELEMETRY_MS", 5_000),
    requestTimeoutMs: positiveInt("BENCH_SUSTAINED_REQUEST_TIMEOUT_MS", 10_000),
    maxLatencySamplesPerWindow: positiveInt("BENCH_SUSTAINED_MAX_LATENCY_SAMPLES", 50_000),
    connectionPolicy,
    ...(staged ? {
      staged: true,
      rampUpMs: requiredPositiveInt("BENCH_SUSTAINED_RAMP_UP_MS"),
      rampDownMs: requiredPositiveInt("BENCH_SUSTAINED_RAMP_DOWN_MS"),
    } : {}),
  };
  if (config.samples < 3) throw new Error("BENCH_SUSTAINED_SAMPLES must be at least 3");
  if (staged && config.concurrency < 2) throw new Error("Staged mode requires BENCH_SUSTAINED_CONCURRENCY to be at least 2");
  if (staged) {
    const { rampUpMs, rampDownMs } = config;
    if (rampUpMs === undefined || rampDownMs === undefined) {
      throw new Error("Staged ramp durations are required when staged mode is enabled");
    }
    if (rampUpMs < config.concurrency - 1 || rampDownMs < config.concurrency - 1) {
      throw new Error("Staged ramp durations must allow at least 1 ms per concurrency step");
    }
  }
  return config;
}

async function runServer(mode: ServerMode): Promise<void> {
  const startupStarted = performance.now();
  let server: ReturnType<typeof Bun.serve>;
  if (mode === "raw-bun") {
    server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        if (new URL(request.url).pathname !== "/plain" || request.method !== "GET") {
          return new Response("Not Found", { status: 404 });
        }
        return new Response("ok", { headers: { "content-type": "text/plain;charset=utf-8" } });
      },
    });
  } else {
    const { Rossa, Methods, route } = await import("../../src/index");
    @route("/plain")
    class PlainRoute extends Methods {
      get(): Response {
        return new Response("ok", { headers: { "content-type": "text/plain;charset=utf-8" } });
      }
    }
    const app = new Rossa({ Encoding: "none" });
    app.register(PlainRoute);
    server = app.serve({ hostname: "127.0.0.1", port: 0 });
  }

  const startupMs = performance.now() - startupStarted;
  const startedAtMs = Date.now();
  const emitTelemetry = () => {
    const cpu = process.cpuUsage();
    console.log(JSON.stringify({
      type: "telemetry",
      timestampMs: Date.now(),
      elapsedMs: Date.now() - startedAtMs,
      cpuUserMs: round(cpu.user / 1_000, 2),
      cpuSystemMs: round(cpu.system / 1_000, 2),
      rssMiB: round(process.memoryUsage().rss / 1024 / 1024, 2),
    }));
  };
  console.log(JSON.stringify({ type: "ready", mode, port: server.port, startupMs: round(startupMs) }));
  emitTelemetry();
  const telemetryTimer = setInterval(emitTelemetry, readConfig().serverTelemetryMs);
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(telemetryTimer);
    try {
      await server.stop(true);
    } finally {
      emitTelemetry();
      process.exitCode = 0;
    }
  };
  process.on("SIGTERM", () => { void shutdown(); });
  process.on("SIGINT", () => { void shutdown(); });
}

type WindowMetrics = {
  index: number;
  durationMs: number;
  attempts: number;
  completed: number;
  errors: number;
  latencyCount: number;
  latencyReservoir: number[];
};

type StagedPhaseMetrics = {
  phase: "ramp-up" | "plateau" | "ramp-down";
  startEpochMs: number;
  endEpochMs: number;
  startConcurrency: number;
  endConcurrency: number;
  windows: WindowMetrics[];
};

async function runLoadGenerator(args: string[]): Promise<void> {
  const [url, warmupRaw, durationRaw, windowRaw, concurrencyRaw, requestTimeoutRaw, reservoirRaw, stagedRaw, rampUpRaw, rampDownRaw] = args;
  const values = [warmupRaw, durationRaw, windowRaw, concurrencyRaw, requestTimeoutRaw, reservoirRaw];
  if (!url || values.some((value) => value === undefined)) throw new Error("Internal load-generator arguments are incomplete");
  const [warmupMs, durationMs, windowMs, concurrency, requestTimeoutMs, reservoirLimit] = values.map((value) => {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1) throw new Error("Internal load-generator options must be positive safe integers");
    return parsed;
  });
  const staged = stagedRaw === "1";
  const stagedDurations = [rampUpRaw, rampDownRaw].map((value) => Number(value));
  if (staged && stagedDurations.some((value) => !Number.isSafeInteger(value) || value < 1)) {
    throw new Error("Internal staged ramp durations must be positive safe integers");
  }
  if (staged && concurrency! < 2) throw new Error("Staged mode requires concurrency of at least 2");
  if (staged && stagedDurations.some((value) => value < concurrency! - 1)) {
    throw new Error("Staged ramp durations must allow at least 1 ms per concurrency step");
  }
  const windows: WindowMetrics[] = Array.from({ length: Math.ceil(durationMs! / windowMs!) }, (_, index) => ({
    index: index + 1,
    durationMs: Math.min(windowMs!, durationMs! - index * windowMs!),
    attempts: 0,
    completed: 0,
    errors: 0,
    latencyCount: 0,
    latencyReservoir: [],
  }));
  let warmupAttempts = 0;
  let warmupErrors = 0;

  const runWorkers = async (measuredStart: number | null, measuredEnd: number | null) => {
    await Promise.all(Array.from({ length: concurrency! }, async () => {
      while (measuredStart === null ? performance.now() < phaseDeadline : performance.now() < measuredEnd!) {
        const requestStarted = performance.now();
        const windowIndex = measuredStart === null
          ? -1
          : Math.floor((requestStarted - measuredStart) / windowMs!);
        const currentWindow = windowIndex >= 0 ? windows[Math.min(windowIndex, windows.length - 1)] : undefined;
        if (measuredStart !== null && (!currentWindow || requestStarted >= measuredEnd!)) break;
        if (measuredStart === null) warmupAttempts += 1;
        if (currentWindow) currentWindow.attempts += 1;
        try {
          const response = await fetch(url, {
            method: "GET",
            headers: { connection: "close" },
            signal: AbortSignal.timeout(requestTimeoutMs!),
          });
          const body = await response.text();
          const elapsedMs = performance.now() - requestStarted;
          if (response.status !== 200 || body !== "ok") throw new Error(`Unexpected response ${response.status}: ${body}`);
          if (currentWindow) recordLatency(currentWindow, elapsedMs, reservoirLimit!);
        } catch {
          if (measuredStart === null) warmupErrors += 1;
          if (currentWindow) {
            currentWindow.errors += 1;
            recordLatency(currentWindow, performance.now() - requestStarted, reservoirLimit!);
          }
        } finally {
          if (currentWindow) currentWindow.completed += 1;
        }
      }
    }));
  };

  const phaseDeadline = performance.now() + warmupMs!;
  await runWorkers(null, null);
  if (staged) {
    const [rampUpMs, rampDownMs] = stagedDurations;
    const phases: StagedPhaseMetrics[] = [
      makePhase("ramp-up", rampUpMs!, 1, concurrency!),
      makePhase("plateau", durationMs!, concurrency!, concurrency!),
      makePhase("ramp-down", rampDownMs!, concurrency!, 1),
    ];
    const totalDuration = rampUpMs! + durationMs! + rampDownMs!;
    const measuredStart = performance.now();
    const measuredStartEpochMs = Date.now();
    const phaseOffsets = [0, rampUpMs!, rampUpMs! + durationMs!];
    const phaseEnds = phaseOffsets.map((offset, index) => offset + phases[index]!.windows.reduce((sum, window) => sum + window.durationMs, 0));
    const measuredEnd = measuredStart + totalDuration;
    const workers = Array.from({ length: concurrency! }, async (_, workerIndex) => {
      while (performance.now() < measuredEnd) {
        const now = performance.now();
        const elapsed = now - measuredStart;
        const phaseIndex = phaseEnds.findIndex((end) => elapsed < end);
        if (phaseIndex < 0) break;
        const phase = phases[phaseIndex]!;
        const localTime = elapsed - phaseOffsets[phaseIndex]!;
        let activeConcurrency = phase.startConcurrency;
        if (phase.phase === "ramp-up") {
          activeConcurrency = Math.min(concurrency!, 1 + Math.floor(localTime * (concurrency! - 1) / rampUpMs!));
        } else if (phase.phase === "ramp-down") {
          activeConcurrency = Math.max(1, concurrency! - Math.ceil(localTime * (concurrency! - 1) / rampDownMs!));
        }
        if (workerIndex >= activeConcurrency) {
          await Bun.sleep(1);
          continue;
        }
        const phaseStarted = performance.now();
        const elapsedAtStart = phaseStarted - measuredStart;
        const activePhaseIndex = phaseEnds.findIndex((end) => elapsedAtStart < end);
        const activePhase = phases[activePhaseIndex];
        if (!activePhase || activePhaseIndex !== phaseIndex) continue;
        const activeOffset = elapsedAtStart - phaseOffsets[activePhaseIndex]!;
        const windowIndex = Math.min(Math.floor(activeOffset / windowMs!), activePhase.windows.length - 1);
        const currentWindow = activePhase.windows[windowIndex];
        if (!currentWindow) continue;
        currentWindow.attempts += 1;
        try {
          const response = await fetch(url, {
            method: "GET",
            headers: { connection: "close" },
            signal: AbortSignal.timeout(requestTimeoutMs!),
          });
          const body = await response.text();
          const elapsedMs = performance.now() - phaseStarted;
          if (response.status !== 200 || body !== "ok") throw new Error(`Unexpected response ${response.status}: ${body}`);
          recordLatency(currentWindow, elapsedMs, reservoirLimit!);
        } catch {
          currentWindow.errors += 1;
          recordLatency(currentWindow, performance.now() - phaseStarted, reservoirLimit!);
        } finally {
          currentWindow.completed += 1;
        }
      }
    });
    await Promise.all(workers);
    const measuredEndEpochMs = Date.now();
    for (let index = 0; index < phases.length; index += 1) {
      phases[index]!.startEpochMs = measuredStartEpochMs + phaseOffsets[index]!;
      phases[index]!.endEpochMs = measuredStartEpochMs + phaseEnds[index]!;
    }
    console.log(JSON.stringify({
      type: "load-result",
      staged: true,
      warmupMs: warmupMs!,
      warmup: { attempts: warmupAttempts, errors: warmupErrors },
      requestedConcurrency: concurrency!,
      measuredStartEpochMs,
      measuredEndEpochMs,
      measuredDurationMs: measuredEndEpochMs - measuredStartEpochMs,
      phases: phases.map((phase) => ({
        phase: phase.phase,
        startEpochMs: phase.startEpochMs,
        endEpochMs: phase.endEpochMs,
        durationMs: phase.windows.reduce((sum, window) => sum + window.durationMs, 0),
        requestedConcurrency: phase.endConcurrency,
        startConcurrency: phase.startConcurrency,
        endConcurrency: phase.endConcurrency,
        activeConcurrency: {
          start: phase.startConcurrency,
          end: phase.endConcurrency,
          target: concurrency!,
        },
        windows: phase.windows.map(formatWindow),
      })),
    }));
    return;

    function makePhase(phase: StagedPhaseMetrics["phase"], duration: number, startConcurrency: number, endConcurrency: number): StagedPhaseMetrics {
      return {
        phase,
        startEpochMs: 0,
        endEpochMs: 0,
        startConcurrency,
        endConcurrency,
        windows: Array.from({ length: Math.ceil(duration / windowMs!) }, (_, index) => ({
          index: index + 1,
          durationMs: Math.min(windowMs!, duration - index * windowMs!),
          attempts: 0,
          completed: 0,
          errors: 0,
          latencyCount: 0,
          latencyReservoir: [],
        })),
      };
    }
  }
  const measuredStart = performance.now();
  const measuredStartEpochMs = Date.now();
  const measuredEnd = measuredStart + durationMs!;
  await runWorkers(measuredStart, measuredEnd);
  const measuredEndEpochMs = Date.now();
  const results = windows.map(formatWindow);
  console.log(JSON.stringify({
    type: "load-result",
    warmupMs: warmupMs!,
    warmup: { attempts: warmupAttempts, errors: warmupErrors },
    measuredStartEpochMs,
    measuredEndEpochMs,
    measuredDurationMs: measuredEndEpochMs - measuredStartEpochMs,
    windows: results,
  }));

  function recordLatency(window: WindowMetrics, elapsedMs: number, maxSamples: number): void {
    window.latencyCount += 1;
    if (window.latencyReservoir.length < maxSamples) {
      window.latencyReservoir.push(elapsedMs);
      return;
    }
    const replacement = Math.floor(Math.random() * window.latencyCount);
    if (replacement < maxSamples) window.latencyReservoir[replacement] = elapsedMs;
  }

  function formatWindow(window: WindowMetrics) {
    return {
      index: window.index,
      durationMs: window.durationMs,
      attempts: window.attempts,
      completed: window.completed,
      errors: window.errors,
      errorRate: window.attempts === 0 ? 0 : round(window.errors / window.attempts, 6),
      requestsPerSecond: round(window.attempts / (window.durationMs / 1_000), 2),
      latencySampleCount: window.latencyCount,
      latencyMs: {
        p50: percentile(window.latencyReservoir, 0.5),
        p95: percentile(window.latencyReservoir, 0.95),
        p99: percentile(window.latencyReservoir, 0.99),
      },
    };
  }
}

type ChildProcess = Bun.Subprocess<"ignore", "pipe", "pipe">;

async function stopChild(child: Bun.Subprocess | undefined): Promise<void> {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  const forceTimer = setTimeout(() => child.kill("SIGKILL"), 2_000);
  try {
    await child.exited;
  } finally {
    clearTimeout(forceTimer);
  }
}

function readServer(child: ChildProcess) {
  const telemetry: Array<Record<string, number | string>> = [];
  const diagnosticLimit = 8_000;
  let stdoutTail = "";
  let stderrTail = "";
  let resolveReady!: (line: { port: number; startupMs: number }) => void;
  let rejectReady!: (error: Error) => void;
  let readyState: "pending" | "resolved" | "rejected" = "pending";
  const ready = new Promise<{ port: number; startupMs: number }>((resolve, reject) => {
    resolveReady = (line) => {
      if (readyState !== "pending") return;
      readyState = "resolved";
      resolve(line);
    };
    rejectReady = (error) => {
      if (readyState !== "pending") return;
      readyState = "rejected";
      reject(error);
    };
  });
  const appendTail = (current: string, chunk: string) => `${current}${chunk}`.slice(-diagnosticLimit);
  const stderrDone = (async () => {
    const reader = child.stderr.getReader();
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        stderrTail = appendTail(stderrTail, decoder.decode(value, { stream: true }));
      }
      stderrTail = appendTail(stderrTail, decoder.decode());
    } finally {
      reader.releaseLock();
    }
  })();
  let failureStarted = false;
  const failBeforeReady = (startupError: string) => {
    if (readyState !== "pending" || failureStarted) return;
    failureStarted = true;
    void (async () => {
      let signaled = false;
      const terminateTimer = setTimeout(() => {
        if (child.exitCode === null) {
          signaled = true;
          child.kill("SIGTERM");
        }
      }, 1_000);
      const forceTimer = setTimeout(() => {
        if (child.exitCode === null) child.kill("SIGKILL");
      }, 3_000);
      const exitCode = await child.exited;
      clearTimeout(terminateTimer);
      clearTimeout(forceTimer);
      await stderrDone;
      const stderr = stderrTail.trim() || "<empty>";
      const stdout = stdoutTail.trim() || "<empty>";
      rejectReady(new Error(
        `Server child failed before readiness (exit code ${exitCode}; cleanup signaled: ${signaled}; startup error: ${startupError}). ` +
        `stderr tail: ${stderr}; stdout tail: ${stdout}`,
      ));
    })();
  };
  const done = (async () => {
    const reader = child.stdout.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    const handleLine = (line: string) => {
      if (!line) return;
      let record: Record<string, unknown>;
      try {
        record = JSON.parse(line) as Record<string, unknown>;
      } catch (error) {
        if (/^https?:\/\/127\.0\.0\.1:\d+\/?$/.test(line.trim())) return;
        throw new Error(`Unexpected non-JSON server output: ${line}`, { cause: error });
      }
      if (record.type === "ready") {
        const port = Number(record.port);
        const startupMs = Number(record.startupMs);
        if (!Number.isSafeInteger(port) || port < 1 || !Number.isFinite(startupMs) || startupMs < 0) {
          throw new Error(`Invalid ready record: ${line}`);
        }
        resolveReady({ port, startupMs });
      } else if (record.type === "telemetry") {
        telemetry.push(record as Record<string, number | string>);
      }
    };
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        stdoutTail = appendTail(stdoutTail, chunk);
        buffered += chunk;
        let newline: number;
        while ((newline = buffered.indexOf("\n")) >= 0) {
          const line = buffered.slice(0, newline);
          buffered = buffered.slice(newline + 1);
          handleLine(line);
        }
      }
      buffered += decoder.decode();
      if (buffered.trim()) handleLine(buffered);
      failBeforeReady("stdout closed before a valid ready record was received");
    } catch (error) {
      failBeforeReady(error instanceof Error ? error.message : String(error));
    } finally {
      reader.releaseLock();
    }
  })();
  child.exited.then((code) => {
    if (readyState === "pending") failBeforeReady(`child exited with code ${code} before a valid ready record`);
  });
  return { ready, telemetry, done };
}

async function spawnLoadGenerator(url: string, config: ReturnType<typeof readConfig>) {
  const child = Bun.spawn([
    process.execPath,
    Bun.main,
    "--load-generator",
    url,
    String(config.warmupMs),
    String(config.durationMs),
    String(config.windowMs),
    String(config.concurrency),
    String(config.requestTimeoutMs),
    String(config.maxLatencySamplesPerWindow),
    config.staged ? "1" : "0",
    String(config.rampUpMs ?? 0),
    String(config.rampDownMs ?? 0),
  ], { stdout: "pipe", stderr: "inherit" });
  try {
    const stdoutPromise = new Response(child.stdout).text();
    const exitCode = await child.exited;
    const stdout = await stdoutPromise;
    if (exitCode !== 0) throw new Error(`Load-generator child exited with code ${exitCode}`);
    const result = JSON.parse(stdout.trim()) as Record<string, unknown>;
    if (result.type !== "load-result") throw new Error("Load-generator child returned an invalid result");
    return result;
  } finally {
    await stopChild(child);
  }
}

async function runSample(mode: ServerMode, sample: number, config: ReturnType<typeof readConfig>) {
  const serverChild = Bun.spawn([process.execPath, Bun.main, "--server", mode], {
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });
  const serverOutput = readServer(serverChild);
  try {
    const { port, startupMs } = await serverOutput.ready;
    const load = await spawnLoadGenerator(`http://127.0.0.1:${port}/plain`, config);
    return {
      mode,
      sample,
      startupMs,
      load,
      serverTelemetry: serverOutput.telemetry,
    };
  } finally {
    await stopChild(serverChild);
    await serverOutput.done;
  }
}

async function runMain(): Promise<void> {
  const config = readConfig();
  const modesBySample: ServerMode[][] = Array.from({ length: config.samples }, (_, index) =>
    index % 2 === 0 ? ["raw-bun", "rossa"] : ["rossa", "raw-bun"],
  );
  const results = [];
  for (let sampleIndex = 0; sampleIndex < modesBySample.length; sampleIndex += 1) {
    for (const mode of modesBySample[sampleIndex]!) {
      results.push(await runSample(mode, sampleIndex + 1, config));
    }
  }
  console.log(JSON.stringify({
    metadata: {
      bun: Bun.version,
      os: `${process.platform}-${process.arch} ${release()}`,
      host: hostname(),
      cpu: cpus()[0]?.model ?? "unreported",
      logicalCpuCount: cpus().length,
      config,
      notes: [
        "Each server and load generator runs in its own child process; process CPU/RSS telemetry is server-only.",
        "Requests are identical GET /plain calls expecting status 200 and body ok. Short-lived fetch requests send Connection: close to disable connection reuse; this reproducibility profile is not production-representative.",
        "Latency percentiles use a bounded reservoir per time window; latencySampleCount reports the number of observations before reservoir sampling.",
        "RSS values are sampled points, not a proof of a memory bound or absence of leaks.",
      ],
    },
    results,
  }, null, 2));
  if (results.some((result) => {
    const warmup = (result.load as { warmup?: { errors?: number } }).warmup;
    return (warmup?.errors ?? 0) > 0;
  })) {
    process.exitCode = 1;
  }
}

const internalMode = process.argv[2];
if (internalMode === "--server") {
  const mode = process.argv[3];
  if (mode !== "raw-bun" && mode !== "rossa") throw new Error("Server child mode must be raw-bun or rossa");
  await runServer(mode);
} else if (internalMode === "--load-generator") {
  await runLoadGenerator(process.argv.slice(3));
} else {
  await runMain();
}
