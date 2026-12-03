export type Workload = {
  path: string;
  method?: "GET" | "POST";
  body?: string;
  expected?: string;
  expectedStatus?: number;
  expectedBody?: string;
  expectedContentType?: string;
  requestHeaders?: Record<string, string>;
  expectedHeaders?: Record<string, string>;
};

export type RequestRecord = {
  requestIndex: number;
  latencyMs: number;
  error?: string;
};

type Input = {
  url: string;
  workload: Workload;
  total: number;
  concurrency: number;
  connectionPolicy?: "keep-alive" | "close";
};

function percentile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)]!;
}

async function requestOnce(url: string, workload: Workload, connectionPolicy: "keep-alive" | "close" = "close"): Promise<number> {
  const started = performance.now();
  const response = await fetch(`${url}${workload.path}`, {
    method: workload.method ?? "GET",
    headers: {
      connection: connectionPolicy,
      ...(workload.body === undefined ? {} : { "content-type": "application/json" }),
      ...workload.requestHeaders,
    },
    ...(workload.body === undefined ? {} : { body: workload.body }),
  });
  const body = await response.text();
  const elapsed = performance.now() - started;
  const expectedBody = workload.expectedBody ?? workload.expected;
  const headerMismatch = Object.entries(workload.expectedHeaders ?? {}).find(([name, value]) => response.headers.get(name) !== value);
  if (response.status !== (workload.expectedStatus ?? 200) || body !== expectedBody ||
      (workload.expectedContentType !== undefined && response.headers.get("content-type") !== workload.expectedContentType) || headerMismatch !== undefined) {
    throw new Error(`Expected ${workload.expectedStatus ?? 200}/${workload.expectedContentType ?? "any content type"}/${expectedBody?.length ?? 0} bytes, got ${response.status}/${response.headers.get("content-type")}/${body.length} bytes`);
  }
  return elapsed;
}

async function main(input: Input): Promise<void> {
  let next = 0;
  const records: RequestRecord[] = [];
  const startedAt = performance.now();
  const cpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;

  const workers = Array.from({ length: Math.min(input.concurrency, input.total) }, async () => {
    while (true) {
      const requestIndex = next++;
      if (requestIndex >= input.total) return;
      const started = performance.now();
      try {
        const latencyMs = await requestOnce(input.url, input.workload, input.connectionPolicy ?? "close");
        records.push({ requestIndex, latencyMs });
      } catch (error) {
        records.push({
          requestIndex,
          latencyMs: performance.now() - started,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  });
  await Promise.all(workers);

  const elapsedMs = performance.now() - startedAt;
  const cpu = process.cpuUsage(cpuBefore);
  const rssAfter = process.memoryUsage().rss;
  const latencies = records.filter((record) => record.error === undefined).map((record) => record.latencyMs);
  const result = {
    requests: input.total,
    errors: records.filter((record) => record.error !== undefined).length,
    errorRate: records.filter((record) => record.error !== undefined).length / input.total,
    elapsedSeconds: Number((elapsedMs / 1_000).toFixed(3)),
    requestsPerSecond: Number((input.total / (elapsedMs / 1_000)).toFixed(2)),
    latencyMs: {
      p50: percentile(latencies, 0.5) === null ? null : Number(percentile(latencies, 0.5)!.toFixed(3)),
      p95: percentile(latencies, 0.95) === null ? null : Number(percentile(latencies, 0.95)!.toFixed(3)),
      p99: percentile(latencies, 0.99) === null ? null : Number(percentile(latencies, 0.99)!.toFixed(3)),
    },
    generatorCpuMs: Number(((cpu.user + cpu.system) / 1_000).toFixed(2)),
    generatorRssBeforeMiB: Number((rssBefore / 1024 / 1024).toFixed(2)),
    generatorRssAfterMiB: Number((rssAfter / 1024 / 1024).toFixed(2)),
    clientRecords: records,
  };
  await Bun.write(Bun.stdout, `${JSON.stringify(result)}\n`);
}

export type HttpGeneratorResult = {
  requests: number;
  errors: number;
  errorRate: number;
  elapsedSeconds: number;
  requestsPerSecond: number;
  latencyMs: { p50: number | null; p95: number | null; p99: number | null };
  generatorCpuMs: number;
  generatorRssBeforeMiB: number;
  generatorRssAfterMiB: number;
  clientRecords: RequestRecord[];
};

export async function runGeneratorChildFromArgv(): Promise<void> {
  await main(JSON.parse(process.argv[3] ?? "") as Input);
}

export async function runHttpGenerator(
  url: string,
  workload: Workload,
  total: number,
  concurrency: number,
  timeoutMs: number,
  connectionPolicy?: Input["connectionPolicy"],
): Promise<HttpGeneratorResult> {
  const child = Bun.spawn([process.execPath, Bun.main, "--http-generator-child", JSON.stringify({ url, workload, total, concurrency, connectionPolicy })], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdoutPromise = new Response(child.stdout).text();
  const stderrPromise = new Response(child.stderr).text();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const exitCode = await Promise.race([
      child.exited,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error(`HTTP generator child exceeded ${timeoutMs} ms timeout`));
        }, timeoutMs);
      }),
    ]);
    const [stdout, stderr] = await Promise.all([stdoutPromise, stderrPromise]);
    if (exitCode !== 0) throw new Error(`HTTP generator child exited ${exitCode}: ${stderr.trim()}`);
    let result: HttpGeneratorResult;
    try {
      result = JSON.parse(stdout) as HttpGeneratorResult;
    } catch (error) {
      throw new Error(`Could not parse HTTP generator output: ${error instanceof Error ? error.message : String(error)}; stderr: ${stderr.trim()}`);
    }
    if (!Array.isArray(result.clientRecords) || result.clientRecords.length !== total) {
      throw new Error(`HTTP generator returned ${result.clientRecords?.length ?? "no"} client records for ${total} requests`);
    }
    return result;
  } catch (error) {
    if (child.exitCode === null) {
      child.kill("SIGKILL");
      await child.exited;
    }
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

