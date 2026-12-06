/** Lifecycle state for one managed Rossa server. */
export type ServiceState = "starting" | "ready" | "draining" | "stopped";

export interface ShutdownOptions {
  /** Maximum time to let accepted requests and sockets finish. Defaults to 10s. */
  timeoutMs?: number;
  /** Optional UTF-8 WebSocket close reason (at most 123 bytes). */
  reason?: string;
}

type ReadinessCheck = () => boolean;
type ForceClose = () => void | Promise<void>;
// Only responses constructed from the framework's own byte buffer qualify.
const bufferedResponses = new WeakSet<Response>();
export function markBufferedResponse(response: Response): Response {
  bufferedResponses.add(response);
  return response;
}
export function isBufferedResponse(response: Response): boolean {
  return bufferedResponses.has(response);
}
export interface WorkLease {
  release(): void;
  onForceClose(close: ForceClose): () => void;
}

/**
 * Small per-app lifecycle controller. It deliberately installs no process
 * signal handlers: applications decide when to call `shutdown`.
 */
export class ManagedLifecycle {
  private _state: ServiceState = "starting";
  private server: Bun.Server<any> | undefined;
  private checks = new Set<ReadinessCheck>();
  private active = 0;
  private generation = 0;
  private idleWaiters = new Set<() => void>();
  private forceClosers = new Set<ForceClose>();
  private sockets = new Set<{ terminate?: () => void; close?: (code?: number, reason?: string) => void }>();
  private drainReason: string | undefined;
  private immediateDrain = false;
  private shutdownPromise: Promise<void> | undefined;
  private shutdownCleanup: (() => void | Promise<void>) | undefined;
  private startupStop: Promise<void> = Promise.resolve();

  get state(): ServiceState {
    return this._state;
  }

  /** Whether the service is ready and every explicitly registered check passes. */
  isReady(): boolean {
    if (this._state !== "ready") return false;
    for (const check of this.checks) {
      try {
        if (!check()) return false;
      } catch {
        return false;
      }
    }
    return true;
  }

  /** Register a synchronous dependency check. Returns an unregister function. */
  registerReadinessCheck(check: ReadinessCheck): () => void {
    this.checks.add(check);
    return () => this.checks.delete(check);
  }

  /** @internal Called by Rossa when a new listener is bound. */
  start(server: Bun.Server<any>): void {
    if (this._state === "ready" || this._state === "draining") {
      throw new Error("A Rossa managed server is already running");
    }
    this.server = server;
    this.generation += 1;
    this._state = "ready";
    this.active = 0;
    this.forceClosers.clear();
    this.sockets.clear();
    this.idleWaiters.clear();
    this.shutdownPromise = undefined;
  }

  /** @internal Rolls a failed bind or ready callback back to stopped. */
  failStartup(server?: Bun.Server<any>): void {
    try {
      const stop = (server ?? this.server)?.stop(true);
      if (stop) this.startupStop = Promise.resolve(stop).then(() => {}, () => {});
    } finally {
      this.generation += 1;
      this.active = 0;
      this.forceClosers.clear();
      this._state = "stopped";
      this.server = undefined;
      this.notifyIdle();
    }
  }

  /** @internal Used by plugin-backed startup to wait for listener rollback. */
  async waitForStartupStop(): Promise<void> {
    await this.startupStop;
  }

  /** @internal Install the per-app plugin disposer after a successful startup. */
  setShutdownCleanup(cleanup: () => void | Promise<void>): void {
    this.shutdownCleanup = cleanup;
  }

  /** @internal Rejects new framework work after draining begins. */
  acceptsWork(): boolean {
    return this._state === "ready";
  }

  /** @internal Tracks a request/response body until completion or cancellation. */
  trackWork(): WorkLease {
    const generation = this.generation;
    this.active += 1;
    let released = false;
    const leaseClosers = new Set<ForceClose>();
    const release = () => {
      if (released) return;
      released = true;
      if (generation !== this.generation) return;
      this.active = Math.max(0, this.active - 1);
      for (const close of leaseClosers) this.forceClosers.delete(close);
      leaseClosers.clear();
      this.notifyIdle();
    };
    return {
      release,
      onForceClose: (close) => {
        if (released) return () => {};
        leaseClosers.add(close);
        this.forceClosers.add(close);
        return () => {
          leaseClosers.delete(close);
          this.forceClosers.delete(close);
        };
      },
    };
  }

  /** @internal Counts accepted WebSockets as active work. */
  trackSocket(socket: { terminate?: () => void; close?: (code?: number, reason?: string) => void }, lease: WorkLease = this.trackWork()): () => void {
    this.sockets.add(socket);
    lease.onForceClose(() => {
      if (socket.terminate) socket.terminate();
      else socket.close?.(1012, "Server shutting down");
    });
    if (this._state === "stopped" || (this._state === "draining" && this.immediateDrain)) {
      try { socket.terminate?.(); } catch {}
    } else if (this._state === "draining") {
      try { socket.close?.(1001, this.drainReason); } catch {}
    }
    return () => { this.sockets.delete(socket); lease.release(); };
  }

  /**
   * Stop accepting requests, drain active work up to one deadline, then force
   * remaining streams/sockets closed. Concurrent calls share the same promise.
   */
  shutdown({ timeoutMs = 10_000, reason }: ShutdownOptions = {}): Promise<void> {
    if (this.shutdownPromise) return this.shutdownPromise;
    if (this._state === "stopped") return Promise.resolve();
    if (!Number.isFinite(timeoutMs) || timeoutMs < 0) {
      return Promise.reject(new RangeError("timeoutMs must be a non-negative finite number"));
    }

    if (reason !== undefined && new TextEncoder().encode(reason).byteLength > 123) {
      return Promise.reject(new RangeError("WebSocket close reason must be at most 123 UTF-8 bytes"));
    }
    this._state = "draining";
    this.drainReason = reason;
    this.immediateDrain = timeoutMs === 0;
    const server = this.server;
    // Bun stops accepting new connections while leaving active ones alive.
    let serverStopped: Promise<boolean>;
    try {
      serverStopped = Promise.resolve(server?.stop()).then(() => true, () => false);
    } catch {
      serverStopped = Promise.resolve(false);
    }

    if (timeoutMs > 0) {
      for (const socket of this.sockets) {
        try { socket.close?.(1001, reason); } catch {}
      }
    }

    this.shutdownPromise = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let idleWaiter: (() => void) | undefined;
      try {
        const idle = this.active === 0
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              const done = () => {
                this.idleWaiters.delete(done);
                resolve();
              };
              idleWaiter = done;
              this.idleWaiters.add(done);
            });
        const drained = Promise.all([idle, serverStopped]).then(([, stopped]) => stopped);
        const deadline = new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), timeoutMs);
        });
        if (!(await Promise.race([drained, deadline]))) {
          for (const close of [...this.forceClosers]) {
            try {
              void Promise.resolve(close()).catch(() => {});
            } catch {}
          }
          try {
            const stop = server?.stop(true);
            if (stop) void Promise.resolve(stop).catch(() => {});
          } catch {}
        }
      } finally {
        if (timer) clearTimeout(timer);
        if (idleWaiter) this.idleWaiters.delete(idleWaiter);
        this._state = "stopped";
        this.server = undefined;
        this.forceClosers.clear();
        this.sockets.clear();
        this.notifyIdle();
      }
      await this.shutdownCleanup?.();
    })();
    return this.shutdownPromise;
  }

  private notifyIdle(): void {
    if (this.active !== 0) return;
    for (const resolve of this.idleWaiters) resolve();
    this.idleWaiters.clear();
  }
}
