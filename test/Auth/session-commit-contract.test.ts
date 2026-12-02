import { describe, expect, it } from "bun:test";
import { SessionAuthInterface } from "../../src/auth/session/auth-interface";
import type { SessionStore, SessionStoreMutation, SessionStoreRecord } from "../../src/auth/session/session-store";
import { requireSession, session } from "../../src/guard/session.guard";
import { isBufferedResponse, markBufferedResponse } from "../../src/core/lifecycle";
import { createGuard } from "../../src/guard/@/base.guard";
import { Rossa, use, wss, Websocket } from "../../src/index";
import { makeContext } from "../helpers";
import { getFreePort } from "../helpers";

type Data = { count?: number; user?: string; marker?: string };

class ControlledStore implements SessionStore<Data> {
  readonly rows = new Map<string, SessionStoreRecord<Data>>();
  readonly commands: SessionStoreMutation<Data>[] = [];
  mode: "ok" | "throw-before" | "apply-then-throw" = "ok";
  loadFailure = false;
  private version = 0;

  async load(sid: string): Promise<SessionStoreRecord<Data> | undefined> {
    if (this.loadFailure) throw new Error("private store detail");
    const row = this.rows.get(sid);
    if (!row || row.expiresAtMs <= Date.now()) return undefined;
    return structuredClone(row);
  }

  async commit(command: SessionStoreMutation<Data>): Promise<"applied" | "conflict"> {
    this.commands.push(structuredClone(command));
    if (this.mode === "throw-before") throw new Error("private commit detail");
    const now = Date.now();
    const apply = (sid: string, data: Partial<Data>, ttlMs: number) => {
      this.rows.set(sid, { data: structuredClone(data), expiresAtMs: now + ttlMs, version: `test-v${++this.version}` });
    };
    let result: "applied" | "conflict";
    if (command.kind === "create") {
      if (this.rows.has(command.next.sid)) result = "conflict";
      else { apply(command.next.sid, command.next.data, command.next.ttlMs); result = "applied"; }
    } else {
      const current = this.rows.get(command.expected.sid);
      if (!current || current.expiresAtMs <= now || current.version !== command.expected.version) result = "conflict";
      else if (command.kind === "update") { apply(command.expected.sid, command.data, command.ttlMs); result = "applied"; }
      else if (command.kind === "revoke") { this.rows.delete(command.expected.sid); result = "applied"; }
      else if (this.rows.has(command.next.sid)) result = "conflict";
      else {
        this.rows.delete(command.expected.sid);
        apply(command.next.sid, command.next.data, command.next.ttlMs);
        result = "applied";
      }
    }
    if (this.mode === "apply-then-throw" && result === "applied") throw new Error("ambiguous store outcome");
    return result;
  }
}

function makeAuth(store = new ControlledStore()) {
  return { store, auth: new SessionAuthInterface<Data>({ COOKIE_SECURE: false }, "guard-contract-secret", store) };
}

function cookieRequest(sid?: string, signal?: AbortSignal): Request {
  return new Request("http://localhost/session", {
    headers: sid ? { cookie: `session=${sid}` } : {},
    ...(signal ? { signal } : {}),
  });
}

async function run(auth: SessionAuthInterface<Data>, request: Request, next: (context: ReturnType<typeof makeContext>) => Response | Promise<Response>) {
  const context = makeContext(request);
  const response = await session(auth)(context, () => next(context));
  return { context, response };
}

async function seed(auth: SessionAuthInterface<Data>, store: ControlledStore, data: Data = { count: 1 }, expiresAtMs = Date.now() + 60_000) {
  const sid = auth.generate();
  store.rows.set(sid, { data: structuredClone(data), version: `seed-v${store.rows.size + 1}`, expiresAtMs });
  return sid;
}

function twoPartyBarrier(): () => Promise<void> {
  let arrived = 0;
  let release!: () => void;
  const open = new Promise<void>((resolve) => { release = resolve; });
  return async () => { if (++arrived === 2) release(); await open; };
}

const handshakeFixture = makeAuth();
const mutateDuringHandshake = createGuard<void>(async (ctx, next) => {
  (ctx.session as any).user = "must-not-save";
  return await next();
})();

@wss("/session-commit-contract")
@use(session(handshakeFixture.auth), mutateDuringHandshake)
class SessionHandshakeSocket extends Websocket {}

describe("session guard commit contract", () => {
  it("does not let reset make an anonymous session pass requireSession before commit", async () => {
    const { auth, store } = makeAuth();
    const context = makeContext(cookieRequest());
    const response = await session(auth)(context, async () => {
      await (context.session as any).reset({ user: "not-yet-authenticated" });
      expect(context.session!.isNew).toBe(true);
      expect(context.session!.isFound).toBe(false);
      return requireSession()(context, () => new Response("must not run"));
    });
    expect(response.status).toBe(401);
    expect(store.commands).toHaveLength(0);
    expect(store.rows.size).toBe(0);
  });

  it("keeps storage and cookie targets framework-owned despite public session methods", async () => {
    const { auth, store } = makeAuth();
    let frameworkSid = "";
    const { response } = await run(auth, cookieRequest(), async (ctx) => {
      const current = ctx.session as any;
      frameworkSid = current.sid;
      expect(current.renewSid).toBeUndefined();
      expect(current.setRotator).toBeUndefined();
      expect(() => { current.sid = "attacker-selected-sid"; }).toThrow();
      current.user = "saved";
      return new Response("ok");
    });
    expect(store.commands).toHaveLength(1);
    expect((store.commands[0] as any).next.sid).toBe(frameworkSid);
    expect(response.headers.get("set-cookie")).toContain(`session=${frameworkSid}`);
  });

  it("preserves readonly state for missing and invalid session credentials", async () => {
    const { auth, store } = makeAuth();
    const missing = await auth.openSession(undefined, true);
    const invalid = await auth.openSession(`${auth.generate()}-invalid`, true);
    expect(missing.isReadOnly).toBe(true);
    expect(invalid.isReadOnly).toBe(true);
    (missing as any).user = "discarded";
    (invalid as any).user = "discarded";
    expect((missing as any).user).toBeUndefined();
    expect((invalid as any).user).toBeUndefined();
    expect(store.commands).toHaveLength(0);
  });

  it("allows only one concurrent response to update a loaded version", async () => {
    const { auth, store } = makeAuth();
    const sid = await seed(auth, store);
    const meet = twoPartyBarrier();
    const requests = [2, 3].map((count) => run(auth, cookieRequest(sid), async (ctx) => {
      await meet();
      (ctx.session as any).count = count;
      return new Response(`winner-${count}`);
    }));
    const results = await Promise.all(requests);
    expect(results.map((x) => x.response.status).sort()).toEqual([200, 409]);
    expect(results.filter((x) => x.response.headers.has("set-cookie"))).toHaveLength(1);
    expect(store.commands).toHaveLength(2);
    const finalCount = (await store.load(sid))?.data.count;
    expect(finalCount === 2 || finalCount === 3).toBe(true);
  });

  it("stages repeated rotations and reset into one final atomic write", async () => {
    const { auth, store } = makeAuth();
    const oldSid = await seed(auth, store, { user: "before", marker: "discard" });
    let finalSid = "";
    const { response } = await run(auth, cookieRequest(oldSid), async (ctx) => {
      const s = ctx.session as any;
      await s.rotate();
      await s.rotate();
      await s.reset({ user: "after" });
      finalSid = s.sid;
      s.marker = "final";
      return new Response("ok", { status: 201, statusText: "Created", headers: { "x-existing": "yes", "set-cookie": "other=keep; Path=/" } });
    });
    expect(response.status).toBe(201);
    expect(response.statusText).toBe("Created");
    expect(response.headers.get("x-existing")).toBe("yes");
    expect(response.headers.get("set-cookie")).toContain("other=keep");
    expect(response.headers.get("set-cookie")).toContain(`session=${finalSid}`);
    expect(store.commands).toHaveLength(1);
    expect(store.commands[0]?.kind).toBe("rotate");
    expect((store.commands[0] as any).next.data).toEqual({ user: "after", marker: "final" });
    expect(store.rows.has(oldSid)).toBe(false);
    expect((await store.load(finalSid))?.data).toEqual({ user: "after", marker: "final" });
  });

  it("rolls back rotation and revokes the original row for reset-empty or rotate-then-clear", async () => {
    for (const action of ["reset", "rotate-clear"] as const) {
      const { auth, store } = makeAuth();
      const sid = await seed(auth, store, { user: "active" });
      const { response } = await run(auth, cookieRequest(sid), async (ctx) => {
        const s = ctx.session as any;
        if (action === "reset") await s.reset({});
        else { await s.rotate(); await s.clear(); }
        return new Response("ended");
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
      expect(store.commands).toHaveLength(1);
      expect(store.commands[0]?.kind).toBe("revoke");
      expect(await store.load(sid)).toBeUndefined();
      expect(store.rows.size).toBe(0);
    }
  });

  it("discards mutation on error responses, thrown handlers, and pre-commit aborts", async () => {
    for (const status of [400, 500]) {
      const { auth, store } = makeAuth();
      const { response } = await run(auth, cookieRequest(), async (ctx) => {
        (ctx.session as any).user = "discard";
        return new Response("error", { status });
      });
      expect(response.status).toBe(status);
      expect(store.commands).toHaveLength(0);
      expect(response.headers.has("set-cookie")).toBe(false);
    }

    const thrown = makeAuth();
    await expect(run(thrown.auth, cookieRequest(), async (ctx) => {
      (ctx.session as any).user = "discard";
      throw new Error("handler failure");
    })).rejects.toThrow("handler failure");
    expect(thrown.store.commands).toHaveLength(0);

    const aborted = makeAuth();
    const controller = new AbortController();
    const { response } = await run(aborted.auth, cookieRequest(undefined, controller.signal), async (ctx) => {
      (ctx.session as any).user = "discard";
      controller.abort();
      return new Response("ok");
    });
    expect(response.status).toBe(200);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(aborted.store.commands).toHaveLength(0);
  });

  it("returns generic 503 for load and commit outages and suppresses session cookies", async () => {
    const load = makeAuth();
    load.store.loadFailure = true;
    let downstream = 0;
    const context = makeContext(cookieRequest(load.auth.generate()));
    const loadResponse = await session(load.auth)(context, () => { downstream++; return new Response("should not run"); });
    expect(loadResponse.status).toBe(503);
    expect(await loadResponse.text()).toContain("Service Unavailable");
    expect(loadResponse.headers.has("set-cookie")).toBe(false);
    expect(downstream).toBe(0);

    for (const mode of ["throw-before", "apply-then-throw"] as const) {
      const { auth, store } = makeAuth();
      store.mode = mode;
      let cancelled = false;
      let releaseCancellation!: () => void;
      const stalledCancellation = new Promise<void>((resolve) => { releaseCancellation = resolve; });
      const responsePromise = run(auth, cookieRequest(), async (ctx) => {
        (ctx.session as any).user = "candidate";
        return new Response(new ReadableStream({ cancel() { cancelled = true; return stalledCancellation; } }), {
          headers: { "set-cookie": "other=preserve-on-success-only; Path=/" },
        });
      });
      const completedWithoutWaiting = await Promise.race([
        responsePromise.then(() => true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 30)),
      ]);
      releaseCancellation();
      expect(completedWithoutWaiting).toBe(true);
      const { response } = await responsePromise;
      expect(response.status).toBe(503);
      expect(await response.text()).toContain("Service Unavailable");
      expect(response.headers.has("set-cookie")).toBe(false);
      await Promise.resolve();
      expect(cancelled).toBe(true);
      expect(mode === "apply-then-throw" ? store.rows.size : store.rows.size).toBe(mode === "apply-then-throw" ? 1 : 0);
    }
  });

  it("keeps successful response bytes, metadata, repeated cookies, and buffering marker", async () => {
    const { auth, store } = makeAuth();
    const { response } = await run(auth, cookieRequest(), async (ctx) => {
      (ctx.session as any).user = "saved";
      const headers = new Headers();
      headers.append("set-cookie", "first=1; Path=/");
      headers.append("set-cookie", "second=2; Path=/");
      return markBufferedResponse(new Response("unchanged-body", { status: 202, statusText: "Accepted", headers }));
    });
    expect(response.status).toBe(202);
    expect(response.statusText).toBe("Accepted");
    expect(await response.text()).toBe("unchanged-body");
    expect(response.headers.get("set-cookie")).toContain("first=1");
    expect(response.headers.get("set-cookie")).toContain("second=2");
    expect(response.headers.get("set-cookie")).toContain("session=");
    expect(isBufferedResponse(response)).toBe(true);
    expect(store.commands).toHaveLength(1);
  });

  it("does not wrap unchanged or readonly responses, and readonly writes are discarded", async () => {
    const unchanged = makeAuth();
    const plain = await run(unchanged.auth, cookieRequest(), async () => new Response("plain"));
    expect(plain.response.headers.has("set-cookie")).toBe(false);
    expect(isBufferedResponse(plain.response)).toBe(false);
    expect(unchanged.store.commands).toHaveLength(0);

    const readonly = makeAuth();
    const sid = await seed(readonly.auth, readonly.store);
    const { response } = await (async () => {
      const ctx = makeContext(cookieRequest(sid));
      const response = await session({ auth: readonly.auth, readonly: true })(ctx, () => {
        (ctx.session as any).count = 88;
        return new Response("readonly");
      });
      return { ctx, response };
    })();
    expect(response.status).toBe(200);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect((await readonly.store.load(sid))?.data.count).toBe(1);
    expect(readonly.store.commands).toHaveLength(0);
  });

  it("loads WebSocket handshakes readonly even on a writable mount", async () => {
    const { auth, store } = makeAuth();
    const sid = await seed(auth, store, { user: "socket-user" });
    const request = new Request("http://localhost/socket", { headers: { cookie: `session=${sid}`, upgrade: "websocket" } });
    const context = makeContext(request);
    const response = await session(auth)(context, () => {
      (context.session as any).user = "must-not-save";
      return new Response("handshake");
    });
    expect(response.status).toBe(200);
    expect(response.headers.has("set-cookie")).toBe(false);
    expect((await store.load(sid))?.data.user).toBe("socket-user");
    expect(store.commands).toHaveLength(0);
  });

  it("keeps a real loopback WebSocket handshake readonly", async () => {
    const { auth, store } = handshakeFixture;
    const sid = await seed(auth, store, { user: "socket-user" });
    const app = new Rossa({ Encoding: "none" });
    app.registerWSS(SessionHandshakeSocket);
    const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
    const socket = new WebSocket(`ws://127.0.0.1:${server.port}/session-commit-contract`, {
      headers: { Cookie: `session=${sid}` },
    } as any);
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("WebSocket handshake timed out")), 2_000);
        socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
        socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("WebSocket handshake failed")); }, { once: true });
      });
      expect((await store.load(sid))?.data.user).toBe("socket-user");
      expect(store.commands).toHaveLength(0);
    } finally {
      socket.close();
      await server.stop(true);
    }
  });

  it("replaces expired credentials with a fresh anonymous session and preserves anonymous authentication state", async () => {
    const { auth, store } = makeAuth();
    const expiredSid = await seed(auth, store, { user: "expired" }, Date.now() - 1);
    let freshSid = "";
    const { response, context } = await run(auth, cookieRequest(expiredSid), async (ctx) => {
      const s = ctx.session as any;
      freshSid = s.sid;
      expect(s.isNew).toBe(true);
      expect(s.isFound).toBe(false);
      s.user = "new";
      return new Response("created");
    });
    expect(response.status).toBe(200);
    expect(freshSid).not.toBe(expiredSid);
    expect(response.headers.get("set-cookie")).toContain(`session=${freshSid}`);
    expect(store.rows.has(expiredSid)).toBe(true); // expired rows remain available for adapter retention cleanup
    expect((await store.load(freshSid))?.data).toEqual({ user: "new" });
    expect((context.session as any).isNew).toBe(true);
  });

  it("does not let a stale request update the row after a concurrent rotation", async () => {
    const { auth, store } = makeAuth();
    const oldSid = await seed(auth, store, { user: "old" });
    let staleLoaded!: () => void;
    const staleReady = new Promise<void>((resolve) => { staleLoaded = resolve; });
    let rotationCommitted!: () => void;
    const rotationDone = new Promise<void>((resolve) => { rotationCommitted = resolve; });
    const stale = run(auth, cookieRequest(oldSid), async (ctx) => {
      staleLoaded();
      await rotationDone;
      (ctx.session as any).user = "stale";
      return new Response("stale");
    });
    const rotate = run(auth, cookieRequest(oldSid), async (ctx) => {
      await staleReady;
      await (ctx.session as any).rotate();
      (ctx.session as any).user = "rotated";
      return new Response("rotate");
    });
    const rotation = await rotate;
    rotationCommitted();
    const staleResponse = await stale;
    expect(rotation.response.status).toBe(200);
    expect(staleResponse.response.status).toBe(409);
    expect(staleResponse.response.headers.has("set-cookie")).toBe(false);
    expect(await store.load(oldSid)).toBeUndefined();
    expect(store.rows.size).toBe(1);
    expect((await store.load(rotation.context.session!.sid))?.data).toEqual({ user: "rotated" });
  });
});
