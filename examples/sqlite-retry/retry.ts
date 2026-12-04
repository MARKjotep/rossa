/**
 * Application-owned SQLite retry example. This helper deliberately accepts
 * one standalone read; it is not a general transaction callback retry API.
 */
export interface SqliteBusyRetryOptions {
  /** Includes the first invocation. Defaults to 3 total attempts. */
  maxAttempts?: number;
  /** Scheduling budget measured with a monotonic clock. Defaults to 2 seconds. */
  timeBudgetMs?: number;
  /** First backoff ceiling. Defaults to 25 ms. */
  baseDelayMs?: number;
  /** Maximum backoff ceiling. Defaults to 250 ms. */
  maxDelayMs?: number;
  signal?: AbortSignal;
  /** Injectable monotonic clock for deterministic verification. */
  now?: () => number;
  /** Injectable jitter source in [0, 1] for deterministic verification. */
  random?: () => number;
  /** Injectable delay for deterministic verification. */
  wait?: (milliseconds: number) => Promise<void>;
}

function isSqliteBusy(error: unknown): error is Error & { code: "SQLITE_BUSY" } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "SQLITE_BUSY"
  );
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException("The operation was aborted.", "AbortError");
}

function defaultWait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Run a side-effect-free SQLite read, retrying only Bun's structured SQLITE_BUSY. */
export async function withSqliteBusyRetry<T>(
  read: () => Promise<T>,
  options: SqliteBusyRetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const timeBudgetMs = options.timeBudgetMs ?? 2_000;
  const baseDelayMs = options.baseDelayMs ?? 25;
  const maxDelayMs = options.maxDelayMs ?? 250;
  const now = options.now ?? (() => performance.now());
  const random = options.random ?? Math.random;
  const wait = options.wait ?? defaultWait;

  for (const [name, value, minimum] of [
    ["maxAttempts", maxAttempts, 1],
    ["timeBudgetMs", timeBudgetMs, 0],
    ["baseDelayMs", baseDelayMs, 0],
    ["maxDelayMs", maxDelayMs, 0],
  ] as const) {
    if (!Number.isSafeInteger(value) || value < minimum) {
      throw new RangeError(`${name} must be a safe integer greater than or equal to ${minimum}.`);
    }
  }
  if (maxDelayMs < baseDelayMs) {
    throw new RangeError("maxDelayMs must be greater than or equal to baseDelayMs.");
  }

  const deadline = now() + timeBudgetMs;
  let lastBusy: (Error & { code: "SQLITE_BUSY" }) | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1 && now() >= deadline) throw lastBusy;
    if (options.signal?.aborted) throw abortReason(options.signal);

    try {
      return await read();
    } catch (error) {
      if (!isSqliteBusy(error)) throw error;
      lastBusy = error;
    }

    if (attempt === maxAttempts) throw lastBusy;
    if (options.signal?.aborted) throw abortReason(options.signal);

    const remainingMs = deadline - now();
    if (remainingMs <= 0) throw lastBusy;

    const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
    const jitter = random();
    if (!Number.isFinite(jitter) || jitter < 0 || jitter > 1) {
      throw new RangeError("random() must return a finite number between 0 and 1.");
    }
    // Full jitter spreads retries from zero through the capped exponential delay.
    const delayMs = Math.floor(ceiling * jitter);
    if (delayMs >= remainingMs) throw lastBusy;
    await wait(delayMs);
  }

  // maxAttempts validation and the loop make this unreachable.
  throw lastBusy;
}
