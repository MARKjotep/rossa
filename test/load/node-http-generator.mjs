import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";

const helperPath = fileURLToPath(import.meta.url);

export async function runHttpGenerator({ url, workload, total, concurrency }) {
  const timeoutMs = positiveInt("BENCH_HTTP_GENERATOR_TIMEOUT_MS", 600_000);
  const child = fork(helperPath, ["--child"], {
    stdio: ["ignore", "ignore", "pipe", "ipc"],
    serialization: "advanced",
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });

  return await new Promise((resolve, reject) => {
    let settled = false;
    let childResult;
    const timeout = setTimeout(() => {
      finish(new Error(`HTTP generator child timed out after ${timeoutMs} ms`), true);
    }, timeoutMs);

    function finish(error, kill = false, result) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      child.removeAllListeners("message");
      child.removeAllListeners("error");
      child.removeAllListeners("exit");
      if (kill && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      if (error) reject(error);
      else resolve(result);
    }

    child.once("error", (error) => finish(new Error(`HTTP generator child failed: ${error.message}`)));
    child.once("message", (message) => {
      if (!message || message.ok !== true) {
        finish(new Error(`HTTP generator child failed: ${message?.error ?? "invalid child response"}${stderr ? `; stderr: ${stderr.trim()}` : ""}`), true);
        return;
      }
      childResult = message.result;
    });
    child.once("exit", (code, signal) => {
      if (settled) return;
      if (code === 0 && childResult) finish(null, false, childResult);
      else finish(new Error(`HTTP generator child exited before returning results (code ${code}, signal ${signal})${stderr ? `; stderr: ${stderr.trim()}` : ""}`));
    });

    const childWorkload = {
      ...workload,
      expected: Buffer.isBuffer(workload.expected)
        ? { bufferBase64: workload.expected.toString("base64") }
        : workload.expected,
    };
    child.send({ url, workload: childWorkload, total, concurrency }, (error) => {
      if (error) finish(new Error(`Could not send HTTP generator work: ${error.message}`), true);
    });
  });
}

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
}

async function requestOnce(url, workload) {
  const started = performance.now();
  try {
    const response = await fetch(`${url}${workload.path}`, {
      method: workload.method ?? "GET",
      headers: {
        connection: "close",
        ...(workload.body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: workload.body,
    });
    const contentType = workload.expectedContentType === undefined
      ? undefined
      : response.headers.get("content-type") ?? "";
    const body = workload.expected instanceof Buffer
      ? Buffer.from(await response.arrayBuffer())
      : await response.text();
    const elapsedMs = performance.now() - started;
    const bodyMatches = workload.expected instanceof Buffer
      ? body.equals(workload.expected)
      : body === workload.expected;
    if (response.status !== (workload.expectedStatus ?? 200) || !bodyMatches ||
        (contentType !== undefined && contentType !== workload.expectedContentType)) {
      throw new Error(`${workload.name} returned ${response.status}${contentType === undefined ? "" : ` (${contentType})`} with unexpected response`);
    }
    return { latencyMs: elapsedMs };
  } catch (error) {
    return {
      latencyMs: performance.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

async function runChild({ url, workload, total, concurrency }) {
  if (workload.expected && typeof workload.expected === "object" && workload.expected.bufferBase64) {
    workload.expected = Buffer.from(workload.expected.bufferBase64, "base64");
  }
  let next = 0;
  const records = new Array(total);
  const workers = Array.from({ length: Math.min(concurrency, total) }, async () => {
    while (true) {
      const index = next++;
      if (index >= total) return;
      records[index] = await requestOnce(url, workload);
    }
  });
  const startedAt = performance.now();
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;
  await Promise.all(workers);
  const elapsedMs = performance.now() - startedAt;
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;
  const latencies = records.filter((record) => !record.error).map((record) => record.latencyMs);
  const errors = records.filter((record) => record.error).length;
  return {
    requests: total,
    errors,
    ...(errors ? { firstError: records.find((record) => record.error).error } : {}),
    errorRate: errors / total,
    elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
    requestsPerSecond: Number((total / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: latencies.length === 0 ? { p50: null, p95: null, p99: null } : {
      p50: Number(percentile(latencies, 0.5).toFixed(3)),
      p95: Number(percentile(latencies, 0.95).toFixed(3)),
      p99: Number(percentile(latencies, 0.99).toFixed(3)),
    },
    processCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
    rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
    rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    generatorMetrics: {
      cpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
      rssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
      rssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    },
    clientRecords: records,
  };
}

if (process.argv[2] === "--child") {
  process.once("message", async (message) => {
    try {
      const result = await runChild(message);
      process.send({ ok: true, result }, () => process.disconnect());
    } catch (error) {
      process.send({ ok: false, error: error instanceof Error ? error.message : String(error) }, () => process.disconnect());
    }
  });
}
