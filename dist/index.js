// @bun
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __name = (target, name) => {
  Object.defineProperty(target, "name", {
    value: name,
    enumerable: false,
    configurable: true
  });
  return target;
};
var __returnValue = (v) => v;
function __exportSetter(name, newValue) {
  this[name] = __returnValue.bind(null, newValue);
}
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: __exportSetter.bind(all, name)
    });
};
var __knownSymbol = (name, symbol) => (symbol = Symbol[name]) ? symbol : Symbol.for("Symbol." + name);
var __typeError = (msg) => {
  throw TypeError(msg);
};
var __defNormalProp = (obj, key, value) => (key in obj) ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __accessCheck = (obj, member, msg) => member.has(obj) || __typeError("Cannot " + msg);
var __privateIn = (member, obj) => Object(obj) !== obj ? __typeError('Cannot use the "in" operator on this value') : member.has(obj);
var __privateGet = (obj, member, getter) => (__accessCheck(obj, member, "read from private field"), getter ? getter.call(obj) : member.get(obj));
var __privateSet = (obj, member, value, setter) => (__accessCheck(obj, member, "write to private field"), setter ? setter.call(obj, value) : member.set(obj, value), value);
var __privateMethod = (obj, member, method) => (__accessCheck(obj, member, "access private method"), method);
var __decoratorStart = (base) => [, , , __create(base?.[__knownSymbol("metadata")] ?? null)];
var __decoratorStrings = ["class", "method", "getter", "setter", "accessor", "field", "value", "get", "set"];
var __expectFn = (fn) => fn !== undefined && typeof fn !== "function" ? __typeError("Function expected") : fn;
var __decoratorContext = (kind, name, done, metadata, fns) => ({
  kind: __decoratorStrings[kind],
  name,
  metadata,
  addInitializer: (fn) => done._ ? __typeError("Already initialized") : fns.push(__expectFn(fn || null))
});
var __decoratorMetadata = (array, target) => __defNormalProp(target, __knownSymbol("metadata"), array[3]);
var __runInitializers = (array, flags, self, value) => {
  for (var i = 0, fns = array[flags >> 1], n = fns && fns.length;i < n; i++)
    flags & 1 ? fns[i].call(self) : value = fns[i].call(self, value);
  return value;
};
var __decorateElement = (array, flags, name, decorators, target, extra) => {
  var fn, it, done, ctx, access, k = flags & 7, s = !!(flags & 8), p = !!(flags & 16);
  var j = k > 3 ? array.length + 1 : k ? s ? 1 : 2 : 0, key = __decoratorStrings[k + 5];
  var initializers = k > 3 && (array[j - 1] = []), extraInitializers = array[j] || (array[j] = []);
  var desc = k && (!p && !s && (target = target.prototype), k < 5 && (k > 3 || !p) && __getOwnPropDesc(k < 4 ? target : {
    get [name]() {
      return __privateGet(this, extra);
    },
    set [name](x) {
      __privateSet(this, extra, x);
    }
  }, name));
  k ? p && k < 4 && __name(extra, (k > 2 ? "set " : k > 1 ? "get " : "") + name) : __name(target, name);
  for (var i = decorators.length - 1;i >= 0; i--) {
    ctx = __decoratorContext(k, name, done = {}, array[3], extraInitializers);
    if (k) {
      ctx.static = s, ctx.private = p, access = ctx.access = { has: p ? (x) => __privateIn(target, x) : (x) => (name in x) };
      if (k ^ 3)
        access.get = p ? (x) => (k ^ 1 ? __privateGet : __privateMethod)(x, target, k ^ 4 ? extra : desc.get) : (x) => x[name];
      if (k > 2)
        access.set = p ? (x, y) => __privateSet(x, target, y, k ^ 4 ? extra : desc.set) : (x, y) => x[name] = y;
    }
    it = (0, decorators[i])(k ? k < 4 ? p ? extra : desc[key] : k > 4 ? undefined : { get: desc.get, set: desc.set } : target, ctx);
    done._ = 1;
    if (k ^ 4 || it === undefined)
      __expectFn(it) && (k > 4 ? initializers.unshift(it) : k ? p ? extra = it : desc[key] = it : target = it);
    else if (typeof it !== "object" || it === null)
      __typeError("Object expected");
    else
      __expectFn(fn = it.get) && (desc.get = fn), __expectFn(fn = it.set) && (desc.set = fn), __expectFn(fn = it.init) && initializers.unshift(fn);
  }
  return k || __decoratorMetadata(array, target), desc && __defProp(target, name, desc), p ? k ^ 4 ? extra : desc : target;
};

// src/schema/z.ts
var exports_z = {};
__export(exports_z, {
  array: () => array,
  boolean: () => boolean,
  coerce: () => coerce,
  number: () => number,
  object: () => object,
  string: () => string,
  union: () => union
});

// src/http/headr/headr.base.ts
class HeadBase {
  data;
  constructor(initialData = undefined) {
    this.data = initialData === undefined ? {} : { ...initialData };
  }
  _add(key, value) {
    this.data[key] = value;
    return this;
  }
  add(key, value) {
    return this._add(key, value);
  }
}

// src/http/headr/headr.security.ts
class SecurityHead extends HeadBase {
  frameOptions(option = "DENY") {
    return this._add("X-Frame-Options", option);
  }
  noSniff() {
    return this._add("X-Content-Type-Options", "nosniff");
  }
  hsts(maxAge = 31536000) {
    return this._add("Strict-Transport-Security", `max-age=${maxAge}; includeSubDomains; preload`);
  }
  csp(policy = "default-src 'self'") {
    return this._add("Content-Security-Policy", policy);
  }
  referrer(policy = "strict-origin-when-cross-origin") {
    return this._add("Referrer-Policy", policy);
  }
  coop(policy = "same-origin") {
    return this._add("Cross-Origin-Opener-Policy", policy);
  }
  coep(policy = "require-corp") {
    return this._add("Cross-Origin-Embedder-Policy", policy);
  }
  permissions(policy) {
    return this._add("Permissions-Policy", policy);
  }
}

// src/http/headr/headr.traffic.ts
class Traffic extends SecurityHead {
  cors(origin = "*") {
    this._add("Access-Control-Allow-Origin", origin);
    this._add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    this._add("Access-Control-Allow-Headers", "Content-Type, Authorization");
    return this;
  }
  cache(seconds = 3600) {
    return this._add("Cache-Control", `public, max-age=${seconds}`);
  }
  noCache() {
    return this._add("Cache-Control", "no-store, no-cache, must-revalidate");
  }
  etag(val) {
    return this._add("ETag", `"${val}"`);
  }
  serverTiming(name, durMs, desc = "") {
    return this._add("Server-Timing", `${name};dur=${durMs};desc="${desc}"`);
  }
  rateLimit(limit, remaining, resetSeconds) {
    this._add("X-RateLimit-Limit", limit.toString());
    this._add("X-RateLimit-Remaining", remaining.toString());
    return this._add("X-RateLimit-Reset", resetSeconds.toString());
  }
  retryAfter(seconds) {
    return this._add("Retry-After", seconds.toString());
  }
  expires(date) {
    return this._add("Expires", date.toUTCString());
  }
  lastModified(date) {
    return this._add("Last-Modified", date.toUTCString());
  }
}

// src/http/headr/headr.auth.ts
class AuthHead extends Traffic {
  authenticate(scheme, details) {
    const value = details ? `${scheme} ${details}` : scheme;
    return this._add("WWW-Authenticate", value);
  }
  proxyAuthenticate(value) {
    return this._add("Proxy-Authenticate", value);
  }
}

// src/http/headr/headr.content.ts
class Contents extends AuthHead {
  content(options) {
    if (options.length !== undefined)
      this.contentLength(options.length);
    if (options.type)
      this.contentType(options.type);
    if (options.encoding)
      this.contentEncoding(options.encoding);
    if (options.language)
      this.language(options.language);
    if (options.range)
      this.contentRange(options.range);
    if (options.location)
      this.contentLocation(options.location);
    if (options.md5)
      this.contentMD5(options.md5);
    if (options.disposition) {
      this.disposition(options.disposition.type, options.disposition.filename);
    }
    return this;
  }
  contentLength(bytes) {
    return this._add("Content-Length", bytes.toString());
  }
  contentMD5(hash) {
    return this._add("Content-MD5", hash);
  }
  contentType(mime) {
    return this._add("Content-Type", mime);
  }
  contentEncoding(encoding) {
    return this._add("Content-Encoding", encoding);
  }
  contentLocation(url) {
    return this._add("Content-Location", url);
  }
  contentRange(range) {
    return this._add("Content-Range", range);
  }
  contentSecurity(value) {
    return this._add("Content-Security", value);
  }
  disposition(type = "attachment", filename) {
    const value = filename ? `${type}; filename="${filename}"` : type;
    return this._add("Content-Disposition", value);
  }
  vary(...headers) {
    return this._add("Vary", headers.join(", "));
  }
  language(lang) {
    return this._add("Content-Language", lang);
  }
}

// src/http/headr/headr.util.ts
class Utils extends Contents {
  location(url) {
    return this._add("Location", url);
  }
  origin(value = "*") {
    return this._add("Access-Control-Allow-Origin", value);
  }
  date(date = new Date) {
    return this._add("Date", date.toUTCString());
  }
  server(name) {
    return this._add("Server", name);
  }
  connection(value) {
    return this._add("Connection", value);
  }
  keepAlive(value) {
    return this._add("Keep-Alive", String(value));
  }
  cookie(name, value, options = {
    sameSite: "Strict",
    httpOnly: true,
    path: "/"
  }) {
    if (!options.expires) {
      const d = new Date;
      d.setDate(d.getDate() + 31);
      options.expires = d;
    }
    return this._add("Set-Cookie", setCookie(name, value, options));
  }
}
var setCookie = (key, value = "", options = {}) => {
  const { maxAge, expires, path, domain, secure, httpOnly, sameSite } = options;
  const normalizedMaxAge = maxAge instanceof Date ? Math.floor(maxAge.getTime() / 1000) : typeof maxAge === "number" ? maxAge : undefined;
  let normalizedExpires;
  if (expires instanceof Date) {
    normalizedExpires = expires.toUTCString();
  } else if (typeof expires === "number") {
    normalizedExpires = new Date(expires).toUTCString();
  } else if (typeof expires === "string") {
    normalizedExpires = expires;
  } else if (expires === 0) {
    normalizedExpires = new Date().toUTCString();
  }
  const directives = [];
  if (domain)
    directives.push(`Domain=${domain}`);
  if (normalizedExpires)
    directives.push(`Expires=${normalizedExpires}`);
  if (normalizedMaxAge !== undefined)
    directives.push(`Max-Age=${normalizedMaxAge}`);
  if (secure)
    directives.push("Secure");
  if (httpOnly)
    directives.push("HttpOnly");
  if (path != null)
    directives.push(`Path=${path}`);
  if (sameSite != null)
    directives.push(`SameSite=${sameSite}`);
  return [`${key}=${value}`, ...directives].join("; ");
};

// src/http/headr/headr.@.ts
class Heder extends Utils {
  get copy() {
    return new Heder(this.data);
  }
  use(plugin) {
    plugin(this);
    return this;
  }
  merge(_heder) {
    const input = _heder instanceof Heder ? _heder.data : _heder;
    for (const [key, value] of Object.entries(input)) {
      Object.defineProperty(this.data, key, {
        configurable: true,
        enumerable: true,
        value,
        writable: true
      });
    }
    return this;
  }
  static init(initial) {
    return new this(initial);
  }
  static get $() {
    return new this;
  }
  get done() {
    return this.data;
  }
}
// src/http/ctx/ctx.http.ts
class ctx {
  res;
  params = {};
  headr;
  url;
  data = {};
  jwtData = {};
  session;
  body;
  query = {};
  form = {};
  req;
  correlationId;
  traceContext;
  observabilityRouteId;
  synthesizedHead = false;
  method = "GET";
  methods = [];
  clientDirectory = "";
  constructor(res) {
    this.res = res;
    this.headr = new Heder;
    this.req = res.req;
    this.url = this.req.url;
  }
}
// src/core/static-server.ts
import { isAbsolute, relative, resolve, sep } from "path";
import { realpath, stat } from "fs/promises";

// src/core/lifecycle.ts
var bufferedResponses = new WeakSet;
function markBufferedResponse(response) {
  bufferedResponses.add(response);
  return response;
}
function isBufferedResponse(response) {
  return bufferedResponses.has(response);
}

class ManagedLifecycle {
  _state = "starting";
  server;
  checks = new Set;
  active = 0;
  generation = 0;
  idleWaiters = new Set;
  forceClosers = new Set;
  sockets = new Set;
  drainReason;
  immediateDrain = false;
  shutdownPromise;
  shutdownCleanup;
  startupStop = Promise.resolve();
  get state() {
    return this._state;
  }
  isReady() {
    if (this._state !== "ready")
      return false;
    for (const check of this.checks) {
      try {
        if (!check())
          return false;
      } catch {
        return false;
      }
    }
    return true;
  }
  registerReadinessCheck(check) {
    this.checks.add(check);
    return () => this.checks.delete(check);
  }
  start(server) {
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
  failStartup(server) {
    try {
      const stop = (server ?? this.server)?.stop(true);
      if (stop)
        this.startupStop = Promise.resolve(stop).then(() => {}, () => {});
    } finally {
      this.generation += 1;
      this.active = 0;
      this.forceClosers.clear();
      this._state = "stopped";
      this.server = undefined;
      this.notifyIdle();
    }
  }
  async waitForStartupStop() {
    await this.startupStop;
  }
  setShutdownCleanup(cleanup) {
    this.shutdownCleanup = cleanup;
  }
  acceptsWork() {
    return this._state === "ready";
  }
  trackWork() {
    const generation = this.generation;
    this.active += 1;
    let released = false;
    const leaseClosers = new Set;
    const release = () => {
      if (released)
        return;
      released = true;
      if (generation !== this.generation)
        return;
      this.active = Math.max(0, this.active - 1);
      for (const close of leaseClosers)
        this.forceClosers.delete(close);
      leaseClosers.clear();
      this.notifyIdle();
    };
    return {
      release,
      onForceClose: (close) => {
        if (released)
          return () => {};
        leaseClosers.add(close);
        this.forceClosers.add(close);
        return () => {
          leaseClosers.delete(close);
          this.forceClosers.delete(close);
        };
      }
    };
  }
  trackSocket(socket, lease = this.trackWork()) {
    this.sockets.add(socket);
    lease.onForceClose(() => {
      if (socket.terminate)
        socket.terminate();
      else
        socket.close?.(1012, "Server shutting down");
    });
    if (this._state === "stopped" || this._state === "draining" && this.immediateDrain) {
      try {
        socket.terminate?.();
      } catch {}
    } else if (this._state === "draining") {
      try {
        socket.close?.(1001, this.drainReason);
      } catch {}
    }
    return () => {
      this.sockets.delete(socket);
      lease.release();
    };
  }
  shutdown({ timeoutMs = 1e4, reason } = {}) {
    if (this.shutdownPromise)
      return this.shutdownPromise;
    if (this._state === "stopped")
      return Promise.resolve();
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
    let serverStopped;
    try {
      serverStopped = Promise.resolve(server?.stop()).then(() => true, () => false);
    } catch {
      serverStopped = Promise.resolve(false);
    }
    if (timeoutMs > 0) {
      for (const socket of this.sockets) {
        try {
          socket.close?.(1001, reason);
        } catch {}
      }
    }
    this.shutdownPromise = (async () => {
      let timer;
      let idleWaiter;
      try {
        const idle = this.active === 0 ? Promise.resolve() : new Promise((resolve) => {
          const done = () => {
            this.idleWaiters.delete(done);
            resolve();
          };
          idleWaiter = done;
          this.idleWaiters.add(done);
        });
        const drained = Promise.all([idle, serverStopped]).then(([, stopped]) => stopped);
        const deadline = new Promise((resolve) => {
          timer = setTimeout(() => resolve(false), timeoutMs);
        });
        if (!await Promise.race([drained, deadline])) {
          for (const close of [...this.forceClosers]) {
            try {
              Promise.resolve(close()).catch(() => {});
            } catch {}
          }
          try {
            const stop = server?.stop(true);
            if (stop)
              Promise.resolve(stop).catch(() => {});
          } catch {}
        }
      } finally {
        if (timer)
          clearTimeout(timer);
        if (idleWaiter)
          this.idleWaiters.delete(idleWaiter);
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
  notifyIdle() {
    if (this.active !== 0)
      return;
    for (const resolve of this.idleWaiters)
      resolve();
    this.idleWaiters.clear();
  }
}

// src/core/static-server.ts
var fileCache = new Map;
var MAX_CACHE_ENTRIES = 1000;
function ensureCacheCapacity(now) {
  if (fileCache.size < MAX_CACHE_ENTRIES)
    return;
  for (const [key, entry] of fileCache) {
    if (entry.expiresAt <= now)
      fileCache.delete(key);
  }
  while (fileCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = fileCache.keys().next().value;
    if (oldestKey === undefined)
      break;
    fileCache.delete(oldestKey);
  }
}
function opaqueTag(tag) {
  const trimmed = tag.trim();
  return trimmed.startsWith("W/") ? trimmed.slice(2).trim() : trimmed;
}
function matchesIfNoneMatch(header, etag) {
  if (!header)
    return false;
  const field = header.trim();
  if (field === "*")
    return true;
  const current = opaqueTag(etag);
  for (const candidate of field.split(",")) {
    const trimmed = candidate.trim();
    if (!trimmed)
      continue;
    if (opaqueTag(trimmed) === current)
      return true;
  }
  return false;
}
function appendVary(existing, value) {
  if (!existing || !existing.trim())
    return value;
  if (existing.trim() === "*")
    return existing;
  const values = existing.split(",").map((item) => item.trim()).filter(Boolean);
  if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) {
    values.push(value);
  }
  return values.join(", ");
}
var DEFAULT_FILE_EXTENSIONS = new Set([
  ".js",
  ".css",
  ".html",
  ".htm",
  ".css",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".tsx",
  ".xml",
  ".xhtml",
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".avif",
  ".bmp",
  ".tiff",
  ".svg",
  ".txt",
  ".ico",
  ".woff",
  ".woff2",
  ".json"
]);
function normalizeExtension(extension) {
  const trimmed = extension.trim().toLowerCase();
  if (!trimmed)
    return "";
  return trimmed.startsWith(".") ? trimmed : `.${trimmed}`;
}
function isFile(_path, additionalExtensions = new Set) {
  const filename = _path.slice(_path.lastIndexOf("/") + 1).toLowerCase();
  const accepted = [...DEFAULT_FILE_EXTENSIONS, ...additionalExtensions].map(normalizeExtension).filter(Boolean);
  return accepted.some((extension) => filename.endsWith(extension));
}

class StaticFileServer {
  absoluteClientPath;
  additionalExtensions;
  dev;
  SMALL_FILE_THRESHOLD = 50 * 1024;
  CACHE_TTL = 15 * 60 * 1000;
  constructor(resolvedAssetRootPath, additionalExtensions = [], options = {}) {
    this.absoluteClientPath = resolve(resolvedAssetRootPath);
    this.additionalExtensions = new Set(additionalExtensions.map(normalizeExtension).filter(Boolean));
    this.dev = options.dev === true;
  }
  isFile(path) {
    return isFile(path, this.additionalExtensions);
  }
  validators(req, etag, mtimeMs) {
    const headers = {
      ETag: etag,
      "Cache-Control": `public, max-age=${this.CACHE_TTL / 1000}, must-revalidate`
    };
    if (mtimeMs !== undefined) {
      headers["Last-Modified"] = new Date(mtimeMs).toUTCString();
    }
    return {
      headers,
      notModified: matchesIfNoneMatch(req.headers.get("If-None-Match"), etag)
    };
  }
  notModified(res, headers) {
    const encoding = res.configuredEncoding;
    if (encoding && encoding !== "none") {
      headers.Vary = appendVary(headers.Vary, "Accept-Encoding");
    }
    return new Response(null, { status: 304, headers });
  }
  async serve(req, res, lookupPath) {
    let pathname;
    if (lookupPath === undefined) {
      try {
        pathname = decodeURIComponent(req.url.pathname);
      } catch {
        return res.error(400, "Bad Request");
      }
    } else {
      pathname = lookupPath;
    }
    if (pathname.includes("\x00"))
      return res.error(400, "Bad Request");
    const candidate = resolve(this.absoluteClientPath, `.${pathname}`);
    const relativeCandidate = relative(this.absoluteClientPath, candidate);
    if (relativeCandidate === ".." || relativeCandidate.startsWith(`..${sep}`) || isAbsolute(relativeCandidate)) {
      return res.error(403, "Forbidden");
    }
    let rootPath;
    let targetDiskLocation;
    try {
      [rootPath, targetDiskLocation] = await Promise.all([
        realpath(this.absoluteClientPath),
        realpath(candidate)
      ]);
    } catch {
      return res.null(404);
    }
    const relativeTarget = relative(rootPath, targetDiskLocation);
    if (relativeTarget === ".." || relativeTarget.startsWith(`..${sep}`) || isAbsolute(relativeTarget)) {
      return res.error(403, "Forbidden");
    }
    const currentTime = Date.now();
    let cached = this.dev ? undefined : fileCache.get(targetDiskLocation);
    if (cached && currentTime > cached.expiresAt) {
      fileCache.delete(targetDiskLocation);
      cached = undefined;
    }
    if (cached) {
      const entry = cached;
      let stale = false;
      try {
        const { mtimeMs, size } = await stat(targetDiskLocation);
        stale = mtimeMs !== entry.mtimeMs || size !== entry.size;
      } catch {
        stale = true;
      }
      if (stale) {
        fileCache.delete(targetDiskLocation);
        cached = undefined;
      }
    }
    if (!cached) {
      const filePointer = Bun.file(targetDiskLocation);
      if (!await filePointer.exists())
        return res.null(404);
      if (filePointer.size <= this.SMALL_FILE_THRESHOLD) {
        let mtimeMs;
        let size;
        try {
          ({ mtimeMs, size } = await stat(targetDiskLocation));
        } catch {
          return res.null(404);
        }
        const arrayBuffer = await filePointer.arrayBuffer();
        const buffer = new Uint8Array(arrayBuffer);
        cached = {
          buffer,
          contentType: filePointer.type || "application/octet-stream",
          etag: `W/"${Bun.hash(buffer).toString(16)}"`,
          expiresAt: currentTime + this.CACHE_TTL,
          mtimeMs,
          size
        };
        if (!this.dev) {
          ensureCacheCapacity(currentTime);
          fileCache.set(targetDiskLocation, cached);
        }
      }
    }
    if (cached) {
      const { headers, notModified } = this.validators(req, cached.etag, cached.mtimeMs);
      if (notModified) {
        return this.notModified(res, headers);
      }
      const response = await res.file(cached.buffer, {
        type: cached.contentType,
        size: cached.buffer.length,
        ranges: true,
        etag: cached.etag,
        lastModified: cached.mtimeMs
      }, headers);
      return markBufferedResponse(response);
    }
    const largeFilePointer = Bun.file(targetDiskLocation);
    if (await largeFilePointer.exists()) {
      const { size, mtimeMs } = await stat(targetDiskLocation);
      const etag = `W/"${Bun.hash(`${size}-${mtimeMs}`).toString(16)}"`;
      const { headers, notModified } = this.validators(req, etag, mtimeMs);
      if (notModified) {
        return this.notModified(res, headers);
      }
      return res.file(largeFilePointer, undefined, headers);
    }
    return res.null(404);
  }
}

// src/http/res/error.res.ts
var STATUS_MESSAGES = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  413: "Payload Too Large",
  415: "Unsupported Media Type",
  422: "Unprocessable Entity",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable"
};
var HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
var INVALID_HEADER_VALUE = /[^\t\x20-\x7e\x80-\xff]/g;
function safeHeaderSet(input) {
  const output = {};
  for (const [name, value] of Object.entries(input ?? {})) {
    if (!HEADER_NAME_PATTERN.test(name))
      continue;
    output[name] = sanitizeValue(value);
  }
  return output;
}
var sanitizeValue = (value) => String(value ?? "").replace(INVALID_HEADER_VALUE, "");
function sendError(config, details) {
  const code = config.code ?? 400;
  const headers = safeHeaderSet(config.headers);
  if (config.redirect) {
    headers["Location"] = sanitizeValue(config.redirect);
    return new Response(null, {
      status: 302,
      headers
    });
  }
  headers["Content-Type"] = "application/json; charset=utf-8";
  const errorMessage = config.message ?? STATUS_MESSAGES[code] ?? "An unexpected error occurred";
  const payload = JSON.stringify({
    success: false,
    error: errorMessage,
    ...details !== undefined && { details }
  });
  return new Response(payload, {
    status: code,
    headers
  });
}
// src/http/res/res.compressor.ts
var {gzipSync, deflateSync, zstdCompressSync } = globalThis.Bun;
import { brotliCompressSync } from "zlib";
var ENCODINGS = ["br", "gzip", "deflate", "zstd"];
var TEXT_ENCODER = new TextEncoder;
var NEGOTIATION_CACHE_LIMIT = 64;
var negotiationCache = new Map;

class Compressor {
  static negotiate(preferred, acceptEncoding) {
    if (!preferred || preferred === "none" || !acceptEncoding)
      return;
    const quality = new Map;
    for (const part of acceptEncoding.split(",")) {
      const [name, ...parameters] = part.trim().toLowerCase().split(";");
      if (!name)
        continue;
      let q = 1;
      for (const parameter of parameters) {
        const match = parameter.trim().match(/^q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)$/);
        if (match)
          q = Number(match[1]);
      }
      quality.set(name, q);
    }
    const wildcard = quality.get("*");
    const candidates = ENCODINGS.map((encoding, order) => ({
      encoding,
      order,
      q: quality.get(encoding) ?? wildcard ?? 0
    })).filter((candidate) => candidate.q > 0);
    candidates.sort((a, b) => b.q - a.q || a.order - b.order);
    if (quality.get(preferred) === 0)
      return candidates.find((item) => item.encoding !== preferred)?.encoding;
    return candidates.find((item) => item.encoding === preferred)?.encoding ?? candidates[0]?.encoding;
  }
  static negotiateCached(preferred, acceptEncoding) {
    const key = `${preferred ?? "none"}\x00${acceptEncoding ?? ""}`;
    const cached = negotiationCache.get(key);
    if (cached !== undefined)
      return cached ?? undefined;
    const result = Compressor.negotiate(preferred, acceptEncoding) ?? null;
    if (negotiationCache.size >= NEGOTIATION_CACHE_LIMIT) {
      negotiationCache.clear();
    }
    negotiationCache.set(key, result);
    return result ?? undefined;
  }
  static handle(data, type) {
    if (!type || type === "none") {
      return { payload: data };
    }
    try {
      const safeData = data;
      switch (type) {
        case "gzip":
          return { payload: gzipSync(safeData), encoding: "gzip" };
        case "deflate":
          return { payload: deflateSync(safeData), encoding: "deflate" };
        case "br":
          return { payload: brotliCompressSync(safeData), encoding: "br" };
        case "zstd":
          return { payload: zstdCompressSync(safeData), encoding: "zstd" };
        default:
          return { payload: data };
      }
    } catch (error) {
      console.error(`[Compressor] Failed to compress using ${type}:`, error);
      return { payload: data };
    }
  }
  static toUint8(body) {
    if (body === null || body === undefined) {
      return new Uint8Array;
    }
    if (body instanceof Uint8Array) {
      return body;
    }
    if (body instanceof ArrayBuffer) {
      return new Uint8Array(body);
    }
    const str = typeof body === "string" ? body : JSON.stringify(body);
    return TEXT_ENCODER.encode(str);
  }
}

// src/http/res/stream.res.ts
class SSEFormatter {
  static data(data) {
    const payload = typeof data === "object" ? JSON.stringify(data) : String(data);
    return `data: ${payload}

`;
  }
  static event(value) {
    return `event: ${value}
`;
  }
  static id(value) {
    return `id: ${value}
`;
  }
  static retry(value) {
    return `retry: ${value}
`;
  }
}
class eStream {
  intervalIDs = [];
  async push(ctrl, pushFn, interval = 2000) {
    let lastFnResult;
    const safeInterval = Math.max(interval, 1000);
    const timer = setInterval(() => {
      try {
        const { id, retry, data, event, end, fn } = pushFn(lastFnResult);
        if (end) {
          this.close();
          try {
            ctrl.close();
          } catch (e) {}
          return;
        }
        if (retry) {
          ctrl.enqueue(SSEFormatter.retry(Math.max(retry, 2000)));
        }
        if (id) {
          ctrl.enqueue(SSEFormatter.id(id));
        }
        if (event) {
          ctrl.enqueue(SSEFormatter.event(event));
        }
        ctrl.enqueue(SSEFormatter.data(data));
        if (fn) {
          lastFnResult = fn();
        }
      } catch (error) {
        console.error("[eStream Error] Interval iteration failed:", error);
        this.close();
        try {
          ctrl.error(error);
        } catch (e) {}
      }
    }, safeInterval);
    this.intervalIDs.push(timer);
  }
  close() {
    while (this.intervalIDs.length > 0) {
      const timer = this.intervalIDs.pop();
      if (timer)
        clearInterval(timer);
    }
  }
}

// node_modules/@xyrah/u/dist/index.js
var P = new Map;
var _ = (e) => typeof e === "string";
var x = (e) => Array.isArray(e);
var V = (e) => S(e) && typeof e === "object";
var c = (e) => S(e) && V(e) && (Object.getPrototypeOf(e) === Object.prototype || Object.getPrototypeOf(e) === null);
var Ct = (e) => c(e);
var S = (e) => e !== null;
var p = (e) => x(e) ? e : [e];
function b(e = 3) {
  let n = (Error().stack?.split(`
`) ?? [])[e] ?? "", r = /at\s+(?:async\s+)?([^\s(]+)\s*\(/.exec(n);
  if (r?.[1])
    return r[1].split(".").pop()?.trim() || "?";
  let o = /at\s+(?:async\s+)?(.+?):\d+:\d+\s*$/.exec(n);
  if (o?.[1])
    return o[1].split("/").pop() || "?";
  return "?";
}
var R = () => `@ ${new Date().toLocaleTimeString()}`;

class H {
  name;
  constructor(e) {
    this.name = e;
  }
  log = (...e) => {
    console.log(`[${this.name}.${b(3)}]`, ...e);
  };
  info = (...e) => {
    console.info(`[${this.name}.${b(3)}]`, ...e);
  };
  warn = (...e) => {
    console.warn(`[${this.name}.${b(3)}]`, ...e);
  };
  error = (...e) => {
    console.error(`[${this.name}.${b(3)}]`, ...e);
  };
  debug = (...e) => {
    console.log(`[${this.name}.${b(3)}]`, ...e, R());
  };
  set i(e) {
    this.info(...p(e));
  }
}

class se {
  static logger = (e) => new H(_(e) ? e : e.constructor.name);
  static set f(e) {
    console.log(`[${b()}]`, ...p(e));
  }
  static set i(e) {
    console.info(...p(e));
  }
  static set e(e) {
    console.error(...p(e));
  }
  static set w(e) {
    console.warn(...p(e));
  }
  static set d(e) {
    console.log(...p(e), R());
  }
  static get d() {
    console.log(R());
    return;
  }
}
var Y = new Set(["__proto__", "prototype", "constructor"]);
var W = () => {
  if (typeof Reflect.getMetadata !== "function")
    throw Error('Reflect metadata is not available. Import "@xyrah/u/reflect/polyfill" before using Refl.');
};

class f {
  key;
  target;
  propertyKey;
  constructor(e, t, n) {
    this.key = e;
    this.target = t;
    this.propertyKey = n;
  }
  getReflect() {
    return W(), this.propertyKey !== undefined ? Reflect.getMetadata(this.key, this.target, this.propertyKey) : Reflect.getMetadata(this.key, this.target);
  }
  setReflect(e) {
    if (W(), this.propertyKey !== undefined)
      Reflect.defineMetadata(this.key, e, this.target, this.propertyKey);
    else
      Reflect.defineMetadata(this.key, e, this.target);
  }
  static get get() {
    let e = (t, n, r) => new this(f.getContextKey(n, t), r).get();
    return { class(t, n) {
      return e("class", t, n);
    }, method(t, n) {
      return e("method", t, n);
    }, getter(t, n) {
      return e("getter", t, n);
    }, setter(t, n) {
      return e("setter", t, n);
    } };
  }
  get() {
    let e = this.getReflect();
    return Array.isArray(e) ? e : [];
  }
  set(e) {
    return this.setReflect(e), this;
  }
  push(e) {
    let t = this.get();
    return t.push(e), this.set(t);
  }
  unshift(e) {
    let t = this.get();
    return t.unshift(e), this.set(t);
  }
  static getContextKey(e, t) {
    return typeof e === "symbol" ? Symbol.for(`${e.description}:${t}`) : `${e}:${t}`;
  }
  static decorate(e, t, n) {
    return function(r, o) {
      if (!o)
        throw TypeError("Refl.decorate must be applied as a standard decorator");
      let s = o.kind ?? "class";
      if (t !== "all" && !t.includes(s))
        throw Error(`Invalid decorator usage. Expected ${t.join(" or ")}, but applied to a ${s}.`);
      let i = f.getContextKey(e, s), a = n(o);
      if (s === "class" || s === "method" || s === "getter" || s === "setter")
        new f(i, r).push(a);
      else
        o.addInitializer(function() {
          new f(i, this, o.name).push(a);
        });
      return r;
    };
  }
  static decorateClass(e, t) {
    return f.decorate(e, ["class"], t);
  }
  static decorateArray(e, t, n) {
    return function(r, o) {
      if (!n.length)
        return r;
      if (!o)
        throw TypeError("Refl.decorateArray must be applied as a standard decorator");
      let s = o.kind ?? "class";
      if (t !== "all" && !t.includes(s))
        throw Error(`Invalid decorator usage. Expected ${t.join(" or ")}, but applied to a ${s}.`);
      let i = f.getContextKey(e, s);
      if (s === "class" || s === "method" || s === "getter" || s === "setter")
        for (let a of n)
          new f(i, r).push(a);
      else
        o.addInitializer(function() {
          for (let a of n)
            new f(i, this, o.name).push(a);
        });
      return r;
    };
  }
}
var ue = new Set(["__proto__", "prototype", "constructor"]);

// src/http/res/res.http.ts
var HEADER_NAME_PATTERN2 = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
var INVALID_HEADER_VALUE2 = /[^\t\x20-\x7e\x80-\xff]/g;
var isHeaderName = (name) => HEADER_NAME_PATTERN2.test(name);
var sanitizeHeaderValue = (value) => (value === null || value === undefined ? "" : String(value)).replace(INVALID_HEADER_VALUE2, "");
var safeHeaders = (input) => {
  const output = {};
  for (const [name, value] of Object.entries(input)) {
    if (!isHeaderName(name))
      continue;
    output[name] = sanitizeHeaderValue(value);
  }
  return output;
};
var hasHeaderEntries = (headers) => {
  if (!headers)
    return false;
  for (const name in headers) {
    if (Object.hasOwn(headers, name))
      return true;
  }
  return false;
};
var defaultContentType = (contentType) => (contentType.startsWith("text/") || contentType === "application/json") && !contentType.includes("charset=") ? contentType + "; charset=utf-8" : contentType;
var COMPRESSION_THRESHOLD = 2048;
var COMPRESSIBLE_TYPES = new Set([
  "application/json",
  "application/javascript",
  "image/svg+xml"
]);
var isCompressibleContentType = (contentType) => {
  const mediaType = contentType.split(";", 1)[0].trim().toLowerCase();
  return mediaType.startsWith("text/") || mediaType.endsWith("+json") || mediaType.endsWith("+xml") || COMPRESSIBLE_TYPES.has(mediaType);
};
var findHeaderEntry = (headers, name) => {
  if (!headers)
    return;
  const target = name.toLowerCase();
  let match;
  for (const key in headers) {
    if (key.toLowerCase() === target)
      match = [key, headers[key]];
  }
  return match;
};
var mergeVaryHeader = (headers, value) => {
  const existing = headers.get("Vary");
  if (existing === null) {
    headers.set("Vary", value);
    return;
  }
  if (existing.trim() === "*")
    return;
  const members = existing.split(",").map((member) => member.trim()).filter(Boolean);
  if (!members.some((member) => member.toLowerCase() === value.toLowerCase())) {
    members.push(value);
    headers.set("Vary", members.join(", "));
  }
};
var identityAllowed = (acceptEncoding) => {
  if (!acceptEncoding)
    return true;
  let identity;
  let wildcard;
  for (const part of acceptEncoding.split(",")) {
    const [name, ...parameters] = part.trim().toLowerCase().split(";");
    if (!name)
      continue;
    let q = 1;
    for (const parameter of parameters) {
      const match = parameter.trim().match(/^q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)$/);
      if (match)
        q = Number(match[1]);
    }
    if (name === "identity")
      identity = q;
    else if (name === "*")
      wildcard = q;
  }
  if (identity !== undefined)
    return identity > 0;
  if (wildcard !== undefined)
    return wildcard > 0;
  return true;
};
var decodeRedirectTarget = (value) => {
  let decoded = value;
  for (let pass = 0;pass < 3; pass += 1) {
    if (!decoded.includes("%"))
      break;
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      break;
    }
  }
  return decoded;
};
var UNSAFE_REDIRECT_CHARACTERS = /[\u0000-\u001f\u007f\\]/;
var REDIRECT_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
var normalizeLocalRedirectTarget = (url) => {
  if (typeof url !== "string")
    return null;
  if (url.trim() === "" || url !== url.trim())
    return null;
  const decoded = decodeRedirectTarget(url);
  if (UNSAFE_REDIRECT_CHARACTERS.test(decoded))
    return null;
  if (REDIRECT_SCHEME.test(decoded))
    return null;
  if (url.startsWith("/")) {
    return decoded.startsWith("//") ? null : url;
  }
  if (decoded.startsWith("/"))
    return null;
  return `/${url}`;
};
var normalizeExternalRedirectTarget = (url) => {
  if (typeof url !== "string")
    return null;
  if (url.trim() === "" || url !== url.trim())
    return null;
  if (UNSAFE_REDIRECT_CHARACTERS.test(url))
    return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  return parsed.protocol === "http:" || parsed.protocol === "https:" ? url : null;
};
function isLocalRedirectTarget(url) {
  return normalizeLocalRedirectTarget(url) !== null;
}
var parseByteRangeHeader = (header, fileSize) => {
  const headerMatch = /^\s*([!#$%&'*+\-.^_`|~0-9A-Za-z]+)\s*=(.*)$/.exec(header);
  if (!headerMatch)
    return null;
  if ((headerMatch[1] ?? "").toLowerCase() !== "bytes")
    return null;
  for (const rawEntry of (headerMatch[2] ?? "").split(",")) {
    const entry = rawEntry.trim();
    if (entry === "")
      continue;
    const entryMatch = /^(\d*)-(\d*)$/.exec(entry);
    if (!entryMatch)
      continue;
    const rawStart = entryMatch[1] ?? "";
    const rawEnd = entryMatch[2] ?? "";
    if (rawStart === "" && rawEnd === "")
      continue;
    let start;
    let end;
    if (rawStart === "") {
      const suffixLength = Number(rawEnd);
      if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0)
        continue;
      start = Math.max(fileSize - suffixLength, 0);
      end = fileSize - 1;
    } else {
      start = Number(rawStart);
      end = rawEnd === "" ? fileSize - 1 : Number(rawEnd);
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= fileSize) {
      continue;
    }
    return { start, end: Math.min(end, fileSize - 1) };
  }
  return null;
};
var opaqueEtag = (value) => {
  const match = /^(?:W\/)?\s*(".*")\s*$/.exec(value.trim());
  return match?.[1] ?? null;
};
var weakEtagMatches = (candidate, current) => {
  const left = opaqueEtag(candidate);
  const right = opaqueEtag(current);
  return left !== null && left === right;
};
var ifNoneMatchMatches = (header, currentEtag) => {
  const value = header.trim();
  if (value === "*")
    return true;
  return value.split(",").some((entry) => weakEtagMatches(entry, currentEtag));
};
var ifRangeAllowsRange = (value, etag, lastModified) => {
  const trimmed = value.trim();
  const looksLikeEtag = trimmed.startsWith('"') || trimmed.startsWith("W/");
  if (!looksLikeEtag) {
    const parsed = Date.parse(trimmed);
    if (Number.isFinite(parsed) && lastModified !== undefined) {
      return Math.floor(lastModified / 1000) <= Math.floor(parsed / 1000);
    }
  }
  if (looksLikeEtag && etag !== undefined) {
    return weakEtagMatches(trimmed, etag);
  }
  return true;
};

class res {
  req;
  staticServer;
  server;
  _code = 200;
  _headers;
  _cookies;
  _encoding;
  _configuredEncoding;
  _encodingExplicit = false;
  _autoContentEncoding = false;
  constructor(options = {}, req, staticServer, server) {
    this.req = req;
    this.staticServer = staticServer;
    this.server = server;
    if (options.encoding) {
      this._configuredEncoding = options.encoding;
      this._setEncoding(Compressor.negotiateCached(options.encoding, req.headers.get("accept-encoding")) ?? "none", false);
    }
  }
  _setEncoding(type, explicit) {
    this._encoding = type;
    this._encodingExplicit = explicit;
    if (type !== "none") {
      (this._headers ??= {})["Content-Encoding"] = type;
      this._autoContentEncoding = true;
    } else {
      delete this._headers?.["Content-Encoding"];
      this._autoContentEncoding = false;
    }
  }
  _mergeVary(value) {
    const headers = this._headers ??= {};
    const entry = findHeaderEntry(headers, "vary");
    if (!entry) {
      headers.Vary = value;
      return;
    }
    const existing = entry[1];
    if (existing.trim() === "*") {
      headers[entry[0]] = existing;
      return;
    }
    const values = existing.split(",").map((item) => item.trim()).filter(Boolean);
    if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      values.push(value);
    }
    headers[entry[0]] = values.join(", ");
  }
  get configuredEncoding() {
    return this._configuredEncoding ?? this._encoding;
  }
  status(code) {
    this._code = code;
    return this;
  }
  encode(type) {
    this._setEncoding(type, true);
    return this;
  }
  header(input) {
    const headers = input instanceof Heder ? input.done : input;
    for (const [name, rawValue] of Object.entries(headers)) {
      if (!isHeaderName(name))
        continue;
      const value = sanitizeHeaderValue(rawValue);
      const lowerName = name.toLowerCase();
      if (lowerName === "vary") {
        for (const item of value.split(",")) {
          const member = item.trim();
          if (member)
            this._mergeVary(member);
        }
        continue;
      }
      if (lowerName === "content-encoding") {
        this._autoContentEncoding = false;
      }
      (this._headers ??= {})[name] = value;
    }
    return this;
  }
  setCookie(name, value, options = {}) {
    const resolved = { path: "/", ...options };
    (this._cookies ??= []).push(sanitizeHeaderValue(setCookie(name, value, resolved)));
    return this;
  }
  clearCookie(name, options = {}) {
    return this.setCookie(name, "", {
      ...options,
      maxAge: 0,
      expires: new Date(0)
    });
  }
  _buildHeaders() {
    const headers = new Headers(this._headers && safeHeaders(this._headers));
    if (this._cookies) {
      for (const cookie of this._cookies) {
        headers.append("Set-Cookie", cookie);
      }
    }
    return headers;
  }
  _assemble(body, contentType) {
    const raw = Compressor.toUint8(body);
    const configured = this._configuredEncoding;
    if (configured && configured !== "none") {
      this._mergeVary("Accept-Encoding");
    }
    const identity = this._encoding === undefined || this._encoding === "none";
    if (identity && !this._cookies?.length && !hasHeaderEntries(this._headers)) {
      return markBufferedResponse(new Response(raw, {
        status: this._code,
        headers: {
          "Content-Type": defaultContentType(contentType),
          "Content-Length": raw.length.toString()
        }
      }));
    }
    let requested = this._encoding;
    if (requested && requested !== "none" && !this._encodingExplicit) {
      const declaredType = findHeaderEntry(this._headers, "content-type")?.[1] ?? contentType;
      if (raw.length < COMPRESSION_THRESHOLD || !isCompressibleContentType(declaredType)) {
        if (identityAllowed(this.req.headers.get("accept-encoding"))) {
          requested = undefined;
        }
      }
    }
    const { payload, encoding } = Compressor.handle(raw, requested);
    if (encoding) {
      (this._headers ??= {})["Content-Encoding"] = encoding;
      this._autoContentEncoding = true;
    } else if (this._autoContentEncoding) {
      delete this._headers?.["Content-Encoding"];
    }
    const headers = this._buildHeaders();
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", defaultContentType(contentType));
    }
    if (!headers.has("Content-Length")) {
      headers.set("Content-Length", payload.length.toString());
    }
    return markBufferedResponse(new Response(payload, {
      status: this._code,
      headers
    }));
  }
  null(status = this._code) {
    return new Response(null, {
      status,
      headers: this._buildHeaders()
    });
  }
  json(data) {
    return this._assemble(data, "application/json");
  }
  html(body) {
    return this._assemble(body, "text/html");
  }
  text(body = "") {
    return this._assemble(body, "text/plain");
  }
  error(code, message) {
    this._code = code;
    let _message = "";
    let _type = "text/plain";
    if (Ct(message)) {
      _message = JSON.stringify(message);
      _type = "application/json";
    } else {
      _message = String(message);
    }
    return this._assemble(_message, _type);
  }
  success(code = 200, data, message) {
    this._code = code;
    return this.json({
      success: true,
      ...message && { message },
      ...data !== undefined && { data }
    });
  }
  _invalidRedirect() {
    const headers = this._headers;
    if (headers) {
      for (const name of Object.keys(headers)) {
        if (name.toLowerCase() === "location")
          delete headers[name];
      }
    }
    return this.error(400, {
      success: false,
      error: "Invalid redirect target"
    });
  }
  _redirectTo(target, status) {
    const headers = this._buildHeaders();
    headers.set("Location", sanitizeHeaderValue(target));
    return new Response(null, {
      status,
      headers
    });
  }
  redirect(url, status = 302) {
    const target = normalizeLocalRedirectTarget(url);
    if (target === null)
      return this._invalidRedirect();
    return this._redirectTo(target, status);
  }
  redirectExternal(url, status = 302) {
    const target = normalizeExternalRedirectTarget(url);
    if (target === null)
      return this._invalidRedirect();
    return this._redirectTo(target, status);
  }
  redirectLocal(url, status = 302) {
    return this.redirect(url, status);
  }
  async fileServer() {
    return this.staticServer.serve(this.req, this);
  }
  async file(file, meta, extraHeaders) {
    if (extraHeaders)
      this.header(extraHeaders);
    const isBunFile = "slice" in file && "type" in file;
    if (isBunFile && !await file.exists()) {
      return this.error(404, { success: false, error: "File Not Found" });
    }
    const metaSize = meta?.size;
    const fileSize = isBunFile ? file.size : typeof metaSize === "number" && Number.isSafeInteger(metaSize) && metaSize >= 0 && metaSize === file.length ? metaSize : file.length;
    const fileType = isBunFile ? file.type : meta?.type ?? "application/octet-stream";
    const supportsRanges = isBunFile || meta?.ranges === true;
    const baseHeaders = this._buildHeaders();
    if (!baseHeaders.has("Content-Type")) {
      baseHeaders.set("Content-Type", fileType);
    }
    if (!baseHeaders.has("Accept-Ranges")) {
      baseHeaders.set("Accept-Ranges", supportsRanges ? "bytes" : "none");
    }
    if (meta?.etag !== undefined && !baseHeaders.has("ETag")) {
      baseHeaders.set("ETag", meta.etag);
    }
    if (meta?.lastModified !== undefined && !baseHeaders.has("Last-Modified")) {
      baseHeaders.set("Last-Modified", new Date(meta.lastModified).toUTCString());
    }
    const currentEtag = baseHeaders.get("ETag") ?? undefined;
    const lastModified = meta?.lastModified;
    const negotiatedEncoding = this._configuredEncoding ?? this._encoding;
    const ifNoneMatch = this.req.headers.get("if-none-match");
    if (ifNoneMatch !== null && currentEtag !== undefined && ifNoneMatchMatches(ifNoneMatch, currentEtag)) {
      const notModifiedHeaders = new Headers(baseHeaders);
      if (negotiatedEncoding && negotiatedEncoding !== "none") {
        mergeVaryHeader(notModifiedHeaders, "Accept-Encoding");
      }
      return new Response(null, { status: 304, headers: notModifiedHeaders });
    }
    const ifModifiedSince = this.req.headers.get("if-modified-since");
    const haveIfNoneMatchDecision = ifNoneMatch !== null && currentEtag !== undefined;
    if (!haveIfNoneMatchDecision && ifModifiedSince !== null && lastModified !== undefined) {
      const since = Date.parse(ifModifiedSince);
      if (Number.isFinite(since) && Math.floor(lastModified / 1000) <= Math.floor(since / 1000)) {
        const notModifiedHeaders = new Headers(baseHeaders);
        if (negotiatedEncoding && negotiatedEncoding !== "none") {
          mergeVaryHeader(notModifiedHeaders, "Accept-Encoding");
        }
        return new Response(null, { status: 304, headers: notModifiedHeaders });
      }
    }
    const rangeHeader = supportsRanges ? this.req.headers.get("range") : null;
    if (rangeHeader !== null && rangeHeader.trim() !== "") {
      const ifRange = this.req.headers.get("if-range");
      const rangeAllowed = ifRange === null || ifRangeAllowsRange(ifRange, currentEtag, lastModified);
      if (rangeAllowed) {
        const range = parseByteRangeHeader(rangeHeader, fileSize);
        if (!range) {
          const headers416 = new Headers(baseHeaders);
          headers416.set("Content-Range", `bytes */${fileSize}`);
          return new Response(null, { status: 416, headers: headers416 });
        }
        const rangeHeaders = new Headers(baseHeaders);
        rangeHeaders.delete("Content-Encoding");
        rangeHeaders.set("Content-Range", `bytes ${range.start}-${range.end}/${fileSize}`);
        rangeHeaders.set("Content-Length", (range.end - range.start + 1).toString());
        const body = isBunFile ? file.slice(range.start, range.end + 1) : file.slice(range.start, range.end + 1);
        return new Response(body, {
          status: 206,
          headers: rangeHeaders
        });
      }
    }
    let body = file;
    const finalHeaders = new Headers(baseHeaders);
    if (this._encoding && this._encoding !== "none") {
      try {
        const fileBuffer = isBunFile ? new Uint8Array(await file.arrayBuffer()) : file;
        const { payload, encoding: enc } = Compressor.handle(fileBuffer, this._encoding);
        body = payload;
        if (enc)
          finalHeaders.set("Content-Encoding", enc);
        else
          finalHeaders.delete("Content-Encoding");
        finalHeaders.set("Content-Length", payload.length.toString());
      } catch (error) {
        return this.error(500, "Error reading file");
      }
    } else {
      finalHeaders.set("Content-Length", fileSize.toString());
    }
    if (negotiatedEncoding && negotiatedEncoding !== "none") {
      mergeVaryHeader(finalHeaders, "Accept-Encoding");
    }
    return new Response(body, {
      status: this._code,
      headers: finalHeaders
    });
  }
  _eventHeaders(accelBuffering = true) {
    const headers = this._buildHeaders();
    headers.delete("Content-Encoding");
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "text/event-stream");
    }
    if (!headers.has("Cache-Control")) {
      headers.set("Cache-Control", "no-cache");
    }
    if (!headers.has("Connection")) {
      headers.set("Connection", "keep-alive");
    }
    if (accelBuffering && !headers.has("X-Accel-Buffering")) {
      headers.set("X-Accel-Buffering", "no");
    }
    return headers;
  }
  get event() {
    const disableTimeout = () => {
      this.server?.timeout(this.req.request, 0);
    };
    return {
      asyncStream: (generator, options = {}) => {
        if (!this.server)
          return this.null(500);
        disableTimeout();
        const iter = generator();
        const stream = new ReadableStream({
          async start(controller) {
            try {
              for await (const chunk of iter) {
                const payload = typeof chunk === "object" ? JSON.stringify(chunk) : String(chunk);
                controller.enqueue(Buffer.from(`data: ${payload}

`));
              }
              controller.close();
            } catch (e) {
              controller.error(e);
            }
          },
          cancel() {
            iter.return?.();
          }
        });
        return new Response(stream, {
          headers: this._eventHeaders(options.accelBuffering)
        });
      },
      eStream: (push, {
        interval = 2000,
        onCancel,
        accelBuffering
      } = {}) => {
        if (!this.server)
          return this.null(500);
        disableTimeout();
        const ES = new eStream;
        const stream = new ReadableStream({
          async start(controller) {
            await ES.push(controller, push, interval);
          },
          cancel() {
            ES.close();
            onCancel?.();
          }
        });
        return new Response(stream, {
          headers: this._eventHeaders(accelBuffering)
        });
      },
      readableStream: (producer, onCancel, options = {}) => {
        if (!this.server)
          return this.null(500);
        disableTimeout();
        const stream = new ReadableStream({
          async start(controller) {
            await producer(controller);
          },
          cancel() {
            onCancel?.();
          }
        });
        return new Response(stream, {
          headers: this._eventHeaders(options.accelBuffering)
        });
      }
    };
  }
}
// src/guard/shared/body-cap.util.ts
var DEFAULT_MAX_SIZE = 1 * 1024 * 1024;
var exactBodyCache = new WeakMap;
function cachedBodyBytes(request) {
  return exactBodyCache.get(request);
}
function resolveMaxSize(maxSize) {
  return typeof maxSize === "number" && maxSize > 0 ? maxSize : DEFAULT_MAX_SIZE;
}
function payloadTooLarge(maxAllowedBytes) {
  return sendError({
    code: 413,
    message: `Payload exceeded maximum allowed size of ${maxAllowedBytes / 1024} KB`
  });
}
function checkContentLength(headers, maxAllowedBytes) {
  const contentLengthHeader = headers.get("content-length");
  if (contentLengthHeader === null)
    return null;
  if (!/^\d+$/.test(contentLengthHeader)) {
    return sendError({
      code: 400,
      message: "Invalid Content-Length header"
    });
  }
  const contentLength = Number(contentLengthHeader);
  if (!Number.isSafeInteger(contentLength) || contentLength < 0) {
    return sendError({
      code: 400,
      message: "Invalid Content-Length header"
    });
  }
  if (contentLength > maxAllowedBytes)
    return payloadTooLarge(maxAllowedBytes);
  return null;
}
async function readBodyWithinLimit(request, maxAllowedBytes) {
  const cached = exactBodyCache.get(request);
  if (cached)
    return cached.byteLength > maxAllowedBytes ? payloadTooLarge(maxAllowedBytes) : cached;
  if (request.bodyUsed)
    throw new TypeError("Request body was consumed without a compatible exact-byte cache");
  if (!request.body)
    return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done)
      break;
    if (!value)
      continue;
    total += value.byteLength;
    if (total > maxAllowedBytes) {
      await reader.cancel().catch(() => {});
      return payloadTooLarge(maxAllowedBytes);
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  exactBodyCache.set(request, body);
  return body;
}

// src/router/route-path.ts
function toRoutePath(pathname) {
  if (pathname.endsWith("/") && pathname.length > 1) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

// src/http/req/client-ip.ts
import { isIP } from "net";
function resolveClientIP(peer, forwarded, policy) {
  if (!peer || !policy || !forwarded || !isIP(peer.address))
    return peer;
  const chain = forwarded.split(",").map((part) => part.trim());
  if (chain.some((address) => !isIP(address)))
    return peer;
  let address = peer.address;
  for (let i = chain.length - 1, hops = 0;i >= 0 && hops < policy.maxHops; i--, hops++) {
    if (!policy.trust(address))
      break;
    address = chain[i];
  }
  return address === peer.address ? peer : { ...peer, address, family: isIP(address) === 4 ? "IPv4" : "IPv6" };
}

// src/http/req/req.http.ts
function resolveRawBodyLimit(options) {
  if (options?.maxSize === undefined)
    return;
  if (!Number.isSafeInteger(options.maxSize) || options.maxSize <= 0) {
    throw new RangeError("maxSize must be a positive safe integer");
  }
  return options.maxSize;
}
function rawBodyTooLarge(maxSize) {
  return new RequestBodyTooLargeError(maxSize);
}

class RequestBodyTooLargeError extends Error {
  maxSize;
  constructor(maxSize) {
    super(`Request body exceeds maximum size of ${maxSize} bytes`);
    this.maxSize = maxSize;
    this.name = "RequestBodyTooLargeError";
  }
}

class req {
  request;
  server;
  fileDetector;
  params = {};
  routePath;
  _url;
  _query;
  _cookies;
  _formData;
  _json;
  _txt;
  _autoBody;
  constructor(request, server, fileDetector = isFile, peer, trustProxy) {
    this.request = request;
    this.server = server;
    this.fileDetector = fileDetector;
    this.peerIP = peer === undefined ? server?.requestIP(request) ?? null : peer;
    this.clientIP = resolveClientIP(this.peerIP, request.headers.get("x-forwarded-for"), trustProxy);
    this.routePath = toRoutePath(this.url.pathname);
  }
  async text(options) {
    const maxSize = resolveRawBodyLimit(options);
    if (this._txt !== undefined) {
      if (maxSize !== undefined && new TextEncoder().encode(this._txt).byteLength > maxSize) {
        throw rawBodyTooLarge(maxSize);
      }
      return this._txt;
    }
    if (maxSize !== undefined) {
      const bytes = await readBodyWithinLimit(this.request, maxSize);
      if (bytes instanceof Response)
        throw rawBodyTooLarge(maxSize);
      this._txt = new TextDecoder().decode(bytes);
      return this._txt;
    }
    try {
      const bytes = await readBodyWithinLimit(this.request, Number.MAX_SAFE_INTEGER);
      if (bytes instanceof Response)
        return this._txt = "";
      return this._txt = new TextDecoder().decode(bytes);
    } catch {
      return this._txt = "";
    }
  }
  async json(options) {
    const maxSize = resolveRawBodyLimit(options);
    if (this._json !== undefined) {
      if (maxSize !== undefined)
        await this.text(options);
      return this._json;
    }
    const rawText = await this.text(options);
    try {
      this._json = rawText ? JSON.parse(rawText) : {};
      return this._json;
    } catch {
      return this._json = {};
    }
  }
  async form(options) {
    const maxSize = resolveRawBodyLimit(options);
    if (!this.isForm)
      return new FormData;
    if (this._formData !== undefined)
      return this._formData;
    if (this._txt !== undefined) {
      if (maxSize !== undefined && new TextEncoder().encode(this._txt).byteLength > maxSize) {
        throw rawBodyTooLarge(maxSize);
      }
      return this._formData = new FormData;
    }
    try {
      const bytes = await readBodyWithinLimit(this.request, maxSize ?? Number.MAX_SAFE_INTEGER);
      if (bytes instanceof Response) {
        if (maxSize !== undefined)
          throw rawBodyTooLarge(maxSize);
        return this._formData = new FormData;
      }
      this._txt = new TextDecoder().decode(bytes);
      return this._formData = await new Response(bytes, {
        headers: { "content-type": this.headers.get("content-type") ?? "" }
      }).formData().catch(() => new FormData);
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError)
        throw error;
      return this._formData = new FormData;
    }
  }
  async autoBody(options = {}) {
    const maxSize = typeof options.maxSize === "number" && options.maxSize > 0 ? options.maxSize : DEFAULT_MAX_SIZE;
    if (this._autoBody !== undefined) {
      if (this._txt !== undefined) {
        const cachedBytes = new TextEncoder().encode(this._txt).byteLength;
        if (cachedBytes > maxSize) {
          throw new Error(`Payload exceeded maximum allowed size of ${maxSize / 1024} KB`);
        }
      }
      return this._autoBody;
    }
    const declaredLength = this.headers.get("content-length");
    if (declaredLength !== null) {
      if (!/^\d+$/.test(declaredLength)) {
        throw new Error("Invalid Content-Length header");
      }
      if (Number(declaredLength) > maxSize) {
        throw new Error(`Payload exceeded maximum allowed size of ${maxSize / 1024} KB`);
      }
    }
    const contentType = (this.headers.get("content-type") ?? "").split(";", 1)[0].trim().toLowerCase();
    let result;
    let bodyBytes;
    let raw;
    if (this.isForm && this._formData !== undefined) {
      const form = this._formData;
      const firstEntry = form.entries().next();
      result = firstEntry.done ? { body: null, parsedWith: "empty" } : { body: form, parsedWith: "form" };
      this._autoBody = result;
      return result;
    } else if (this._txt !== undefined) {
      const exact = cachedBodyBytes(this.request);
      raw = this._txt;
      bodyBytes = exact ?? new TextEncoder().encode(raw);
      if (bodyBytes.byteLength > maxSize) {
        throw new Error(`Payload exceeded maximum allowed size of ${maxSize / 1024} KB`);
      }
    } else {
      const boundedBytes = await readBodyWithinLimit(this.request, maxSize);
      if (boundedBytes instanceof Response) {
        throw new Error(`Payload exceeded maximum allowed size of ${maxSize / 1024} KB`);
      }
      bodyBytes = boundedBytes;
      raw = new TextDecoder().decode(bodyBytes);
      this._txt = raw;
    }
    if (this.isForm) {
      const form = await new Response(bodyBytes, {
        headers: { "content-type": this.headers.get("content-type") ?? "" }
      }).formData().catch(() => new FormData);
      this._formData = form;
      const firstEntry = form.entries().next();
      result = firstEntry.done ? { body: null, parsedWith: "empty" } : { body: form, parsedWith: "form" };
    } else {
      if (raw.length === 0) {
        result = { body: null, parsedWith: "empty" };
      } else if (contentType === "application/json" || contentType.endsWith("+json")) {
        try {
          result = { body: JSON.parse(raw), parsedWith: "json" };
        } catch {
          result = { body: raw, parsedWith: "text" };
        }
      } else {
        result = { body: raw, parsedWith: "text" };
      }
    }
    this._autoBody = result;
    return result;
  }
  get url() {
    return this._url ??= new URL(this.request.url);
  }
  get query() {
    if (this._query)
      return this._query;
    this._query = Object.fromEntries(this.url.searchParams.entries());
    return this._query;
  }
  get cookies() {
    if (!this._cookies) {
      const raw = this.request.headers.get("cookie");
      this._cookies = new Map;
      if (raw) {
        raw.split(";").forEach((pair) => {
          const [key, ...val] = pair.trim().split("=");
          this._cookies.set(key, val.join("="));
        });
      }
    }
    return this._cookies;
  }
  get auth() {
    const header = this.request.headers.get("authorization");
    if (!header?.startsWith("Bearer "))
      return;
    return header.substring(7);
  }
  get method() {
    return this.request.method.toUpperCase();
  }
  get headers() {
    return this.request.headers;
  }
  header(key) {
    return this.request.headers.get(key);
  }
  peerIP;
  clientIP;
  get ip() {
    return this.clientIP;
  }
  get path() {
    return this.url.pathname;
  }
  get isForm() {
    const ct = this.request.headers.get("content-type");
    return !!ct && (ct.includes("multipart/form-data") || ct.includes("application/x-www-form-urlencoded"));
  }
  get isWSS() {
    return this.request.headers.get("upgrade")?.toLowerCase() === "websocket";
  }
  get isEventStream() {
    if (this.request.method.toUpperCase() !== "GET")
      return false;
    const accept = this.request.headers.get("accept");
    if (!accept || accept === "*/*")
      return false;
    return accept.split(",").some((range) => {
      const [mediaType, ...parameters] = range.trim().split(";");
      if (mediaType?.trim().toLowerCase() !== "text/event-stream")
        return false;
      for (const parameter of parameters) {
        const match = parameter.trim().match(/^q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)$/i);
        if (match && Number(match[1]) === 0)
          return false;
      }
      return true;
    });
  }
  get isFile() {
    return this.fileDetector(this.path);
  }
  async getAuthCredentials() {
    const formData = this.isForm ? await this.form() : null;
    return {
      sid: this.cookies.get("session") ?? "",
      jwt: this.auth ?? "",
      refresh: formData?.get("refresh_token")?.toString() ?? ""
    };
  }
  upgrade(data = {}) {
    return this.server?.upgrade(this.request, { data }) ?? false;
  }
}
// src/router/methods.router.ts
var METHODS = [
  "GET",
  "POST",
  "PUT",
  "HEAD",
  "DELETE",
  "PATCH",
  "EVENT",
  "OPTIONS"
];

class Methods {
  options({ res, methods }) {
    const allowedMethods = [...new Set([...methods])];
    return res.header({ Allow: allowedMethods.join(", ") }).null(204);
  }
}
// src/router/@/@.router.ts
var ROUTE_KEY = "rossa:route";
function route(basePath = "/", options = {}) {
  return f.decorateClass(ROUTE_KEY, () => ({
    basePath,
    ...options.headFallback === undefined ? {} : { headFallback: options.headFallback }
  }));
}
function wss(basePath = "/") {
  return f.decorateClass(ROUTE_KEY, () => ({
    basePath,
    wss: true
  }));
}
// src/contracts/operation.contract.ts
var OPERATION_KEY = "rossa:operation";
var DECLARABLE_METHOD_NAMES = new Set([
  "get",
  "post",
  "put",
  "head",
  "delete",
  "patch",
  "options"
]);
function operation(spec) {
  const decorate = f.decorateArray(OPERATION_KEY, ["method"], [spec]);
  return function(target, context) {
    if (context?.kind !== "method") {
      throw new Error("Invalid decorator usage. Expected an HTTP method, but applied to a " + context.kind + ".");
    }
    if (typeof target !== "function") {
      throw new Error("Invalid @operation usage: target must be a method.");
    }
    if (context.static || typeof context.name !== "string" || !DECLARABLE_METHOD_NAMES.has(context.name)) {
      throw new Error("Invalid @operation usage: decorate an instance HTTP handler named get, post, put, head, delete, patch, or options.");
    }
    return decorate(target, context);
  };
}
var activeOperationInputs = new WeakMap;
function operationInput(context, spec) {
  const active = activeOperationInputs.get(context);
  if (!active || active.spec !== spec) {
    throw new Error("operationInput must be called with the matching spec during its annotated handler invocation.");
  }
  return active.value;
}
async function withOperationInput(context, spec, value, run) {
  const current = activeOperationInputs.get(context);
  if (current && (current.spec !== spec || current.value !== value)) {
    throw new Error("An operation input binding is already active for this request context.");
  }
  const record = current ?? { spec, value: Object.freeze(value), activeCalls: 0 };
  record.activeCalls++;
  activeOperationInputs.set(context, record);
  try {
    return await run();
  } finally {
    record.activeCalls--;
    if (record.activeCalls === 0)
      activeOperationInputs.delete(context);
  }
}
function invalid(ctx, code = 400) {
  const error = code === 413 ? "Operation body too large" : code === 415 ? "Unsupported operation media type" : "Invalid operation input";
  return ctx.res.error(code, { success: false, error });
}
function declarationCodecNeedsText(declaration) {
  return declaration?.codec === "json" || declaration?.codec === "text";
}
function captureRuntimeSchema(contract, snapshot) {
  const standard = contract.schema["~standard"];
  return Object.freeze({
    wire: snapshot.wire,
    validate: standard.validate.bind(standard)
  });
}
async function prepareOperationInput(context, runtime, rawParams, paramNames) {
  const output = Object.create(null);
  const validateAt = async (contract, raw) => {
    const schema = contract.wire;
    const required = Array.isArray(schema.required) ? schema.required : [];
    if (required.some((name) => !Object.hasOwn(raw, name)))
      return { response: invalid(context) };
    const resultValue = await contract.validate(raw);
    const result = !resultValue || typeof resultValue !== "object" ? (() => {
      throw new Error("Invalid Standard Schema result");
    })() : ("issues" in resultValue) && resultValue.issues ? { ok: false } : ("value" in resultValue) ? { ok: true, value: resultValue.value } : (() => {
      throw new Error("Invalid Standard Schema result");
    })();
    return result.ok ? { value: result.value } : { response: invalid(context) };
  };
  if (runtime.params) {
    const raw = Object.create(null);
    try {
      for (const name of paramNames) {
        const decoded = decodeURIComponent(rawParams[name] ?? "");
        if (decoded.split("/").some((segment) => !segment || segment === "." || segment === ".."))
          return invalid(context);
        raw[name] = decoded;
      }
    } catch {
      return invalid(context);
    }
    const result = await validateAt(runtime.params, raw);
    if (result.response)
      return result.response;
    output.params = result.value;
  }
  if (runtime.query) {
    const raw = Object.create(null);
    const url = new URL(context.req.request.url);
    for (const [key, mode] of Object.entries(runtime.query.fields)) {
      const values = url.searchParams.getAll(key);
      if (!values.length)
        continue;
      if (mode === "scalar") {
        if (values.length !== 1)
          return invalid(context);
        raw[key] = values[0];
      } else
        raw[key] = values;
    }
    const result = await validateAt(runtime.query, raw);
    if (result.response)
      return result.response;
    output.query = result.value;
  }
  if (runtime.headers) {
    const raw = Object.create(null);
    const props = runtime.headers.wire.properties;
    for (const key of Object.keys(props)) {
      const value = context.req.headers.get(key);
      if (value !== null)
        raw[key] = value;
    }
    const result = await validateAt(runtime.headers, raw);
    if (result.response)
      return result.response;
    output.headers = result.value;
  }
  if (runtime.body) {
    const body = runtime.body;
    const request = context.req.request;
    const cached = cachedBodyBytes(request);
    const hasBody = request.body !== null || cached !== undefined;
    if (!hasBody) {
      if (body.required)
        return invalid(context);
      output.body = undefined;
      return output;
    }
    const mediaMap = body.content;
    const length = context.req.headers.get("content-length");
    if (length !== null && !/^\d+$/.test(length))
      return invalid(context);
    if (length !== null && !Number.isSafeInteger(Number(length)))
      return invalid(context);
    if ((request.bodyUsed || request.body?.locked) && cached === undefined)
      throw new Error("Operation request body was consumed or locked without an exact-byte cache");
    const header = context.req.headers.get("content-type");
    const parts = header?.split(";") ?? [];
    const media = parts.shift()?.trim().toLowerCase();
    const declaration = media ? mediaMap[media] : undefined;
    if (declaration?.codec === "stream") {
      if (request.bodyUsed || !request.body || request.body.locked)
        throw new Error("Operation request stream is already consumed or locked");
      output.body = Object.freeze({ contentType: media, value: request.body });
      return output;
    }
    const max = body.maxBytes;
    if (length !== null && Number(length) > max)
      return invalid(context, 413);
    let bytes;
    try {
      const read = await readBodyWithinLimit(request, max);
      if (read instanceof Response)
        return invalid(context, 413);
      bytes = read;
    } catch {
      return invalid(context);
    }
    if (!bytes.byteLength) {
      if (body.required)
        return invalid(context);
      output.body = undefined;
      return output;
    }
    if (!header || !media || !declaration)
      return invalid(context, 415);
    const charsets = parts.map((part) => {
      const equals = part.indexOf("=");
      const name = (equals < 0 ? part : part.slice(0, equals)).trim().toLowerCase();
      const value = equals < 0 ? "" : part.slice(equals + 1).trim().replace(/^"|"$/g, "").toLowerCase();
      return name === "charset" ? value : undefined;
    }).filter((value) => value !== undefined);
    if (declarationCodecNeedsText(declaration) && charsets.some((charset) => charset !== "utf-8"))
      return invalid(context, 415);
    if (declaration.codec === "bytes")
      output.body = Object.freeze({ contentType: media, value: bytes });
    else {
      let text;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        return invalid(context);
      }
      let value = text;
      if (declaration.codec === "json") {
        try {
          value = JSON.parse(text);
        } catch {
          return invalid(context);
        }
      }
      if (!declaration.validate)
        return invalid(context, 415);
      const result = await declaration.validate(value);
      if (!result || typeof result !== "object")
        throw new Error("Invalid Standard Schema result");
      if ("issues" in result && result.issues)
        return invalid(context);
      if (!("value" in result))
        throw new Error("Invalid Standard Schema result");
      output.body = Object.freeze({ contentType: media, value: result.value });
    }
  }
  return output;
}
var HTTP_OPERATION_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "HEAD",
  "DELETE",
  "PATCH",
  "OPTIONS"
]);
function cloneAndFreeze(value, where, seen = new WeakSet) {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return value;
  if (typeof value === "number" && Number.isFinite(value))
    return value;
  if (typeof value !== "object") {
    throw new Error("[Contract Error] " + where + " must contain JSON-compatible data.");
  }
  if (seen.has(value)) {
    throw new Error("[Contract Error] " + where + " cannot contain circular references.");
  }
  seen.add(value);
  let copy;
  if (Array.isArray(value)) {
    copy = value.map((entry, index) => cloneAndFreeze(entry, where + "[" + index + "]", seen));
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("[Contract Error] " + where + " must contain plain JSON objects.");
    }
    const record = {};
    for (const [key, entry] of Object.entries(value)) {
      record[key] = cloneAndFreeze(entry, where + "." + key, seen);
    }
    copy = record;
  }
  seen.delete(value);
  return Object.freeze(copy);
}
function projectSchema(contract, location) {
  const validator = contract?.schema;
  const converters = validator?.["~standard"]?.jsonSchema;
  if (!validator || typeof validator["~standard"]?.validate !== "function") {
    throw new Error("[Contract Error] " + location + " must provide a Standard Schema validator.");
  }
  let wire;
  let output;
  try {
    wire = contract.wireSchema ?? converters?.input?.({ target: "draft-2020-12" });
    output = contract.outputSchema ?? converters?.output?.({ target: "draft-2020-12" });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error("[Contract Error] " + location + " schema projection failed: " + reason);
  }
  if (!wire || typeof wire !== "object" || Array.isArray(wire)) {
    throw new Error("[Contract Error] " + location + " wire schema must be a JSON Schema object.");
  }
  return {
    schema: {
      wire: cloneAndFreeze(wire, location + " wire schema"),
      ...output && typeof output === "object" && !Array.isArray(output) ? { output: cloneAndFreeze(output, location + " output schema") } : {}
    },
    validator
  };
}
function copyOptionalMetadata(spec) {
  const result = {};
  if (spec.tags !== undefined)
    result.tags = cloneAndFreeze(spec.tags, "operation tags");
  if (spec.summary !== undefined)
    result.summary = spec.summary;
  if (spec.description !== undefined)
    result.description = spec.description;
  if (spec.deprecated !== undefined)
    result.deprecated = spec.deprecated;
  if (spec.examples !== undefined)
    result.examples = cloneAndFreeze(spec.examples, "operation examples");
  if (spec.components !== undefined)
    result.components = cloneAndFreeze(spec.components, "operation components");
  return result;
}
function validateRequiredNames(schema, fields, location) {
  const required = schema.required;
  if (required === undefined)
    return [];
  if (!Array.isArray(required) || required.some((name) => typeof name !== "string" || !fields.includes(name)) || new Set(required).size !== required.length) {
    throw new Error("[Contract Error] " + location + " required must contain unique declared field names.");
  }
  return required;
}
function resolveOperation(spec, method, path, paramNames) {
  if (!HTTP_OPERATION_METHODS.has(method)) {
    throw new Error("[Contract Error] @operation is not supported on " + method + " handlers.");
  }
  if (!spec || typeof spec !== "object")
    throw new Error("[Contract Error] @operation requires a declaration object.");
  if (typeof spec.operationId !== "string" || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(spec.operationId)) {
    throw new Error("[Contract Error] operationId must be an explicit case-sensitive TypeScript identifier.");
  }
  const operationId = spec.operationId;
  if (!spec.responses || typeof spec.responses !== "object" || Array.isArray(spec.responses) || Object.keys(spec.responses).length === 0) {
    throw new Error("[Contract Error] operation " + operationId + " must declare at least one concrete response status.");
  }
  if (!Array.isArray(spec.security)) {
    throw new Error("[Contract Error] operation " + operationId + " must explicitly declare security (use [] for public access).");
  }
  for (const [index, requirement] of spec.security.entries()) {
    if (!requirement || typeof requirement !== "object" || Array.isArray(requirement) || Object.keys(requirement).length === 0) {
      throw new Error("[Contract Error] operation " + operationId + " security[" + index + "] must name at least one scheme.");
    }
    for (const [scheme, scopes] of Object.entries(requirement)) {
      if (!scheme || !Array.isArray(scopes) || scopes.some((scope) => typeof scope !== "string")) {
        throw new Error("[Contract Error] operation " + operationId + " has an invalid security scheme declaration.");
      }
    }
  }
  for (const [key, value] of Object.entries({ summary: spec.summary, description: spec.description })) {
    if (value !== undefined && typeof value !== "string") {
      throw new Error("[Contract Error] operation " + operationId + " " + key + " must be a string.");
    }
  }
  if (spec.deprecated !== undefined && typeof spec.deprecated !== "boolean") {
    throw new Error("[Contract Error] operation " + operationId + " deprecated must be a boolean.");
  }
  if (spec.tags !== undefined && (!Array.isArray(spec.tags) || spec.tags.some((tag) => typeof tag !== "string" || !tag))) {
    throw new Error("[Contract Error] operation " + operationId + " tags must be nonempty strings.");
  }
  const projectInput = (contract, location) => {
    if (!contract)
      return;
    const projected = projectSchema(contract, "operation " + operationId + " " + location);
    return projected.schema;
  };
  const params = projectInput(spec.params, "params");
  if (paramNames.length > 0 && !params) {
    throw new Error("[Contract Error] operation " + operationId + " must declare params for: " + paramNames.join(", ") + ".");
  }
  if (params) {
    const properties = params.wire.properties;
    if (!properties || typeof properties !== "object" || Array.isArray(properties)) {
      throw new Error("[Contract Error] operation " + operationId + " params must provide an enumerable object wire shape.");
    }
    const propertyShapes = properties;
    const declared = Object.keys(propertyShapes);
    const missing = paramNames.filter((name) => !declared.includes(name));
    const extra = declared.filter((name) => !paramNames.includes(name));
    if (missing.length || extra.length) {
      throw new Error("[Contract Error] operation " + operationId + " params must exactly match path names (" + (paramNames.join(", ") || "none") + "); missing: " + (missing.join(", ") || "none") + "; extra: " + (extra.join(", ") || "none") + ".");
    }
    const required = validateRequiredNames(params.wire, declared, "operation " + operationId + " params");
    const optional = paramNames.filter((name) => !required.includes(name));
    if (optional.length) {
      throw new Error("[Contract Error] operation " + operationId + " path params must be required: " + optional.join(", ") + ".");
    }
    for (const name of paramNames)
      if (propertyShapes[name]?.type !== "string") {
        throw new Error("[Contract Error] operation " + operationId + " path param " + name + " must accept a string wire value.");
      }
    params.fields = Object.freeze(Object.fromEntries(paramNames.map((name) => [name, Object.freeze({ required: true })])));
  }
  const query = projectInput(spec.query, "query");
  if (query) {
    const properties = query.wire.properties;
    const keys = properties ? Object.keys(properties) : [];
    const declared = Object.keys(spec.query.fields ?? {});
    if (!properties || keys.length !== declared.length || keys.some((key) => !Object.hasOwn(spec.query.fields, key))) {
      throw new Error("[Contract Error] operation " + operationId + " query fields must exactly match its enumerable wire properties.");
    }
    validateRequiredNames(query.wire, keys, "operation " + operationId + " query");
    const fields = {};
    for (const key of keys) {
      const mode = spec.query.fields[key];
      const shape = properties[key];
      const type = shape?.type;
      if (mode !== "scalar" && mode !== "repeat" || mode === "scalar" && type !== "string" || mode === "repeat" && (type !== "array" || shape?.items?.type !== "string")) {
        throw new Error("[Contract Error] operation " + operationId + " query field " + key + " has ambiguous wire cardinality.");
      }
      fields[key] = mode;
    }
    query.fields = Object.freeze(fields);
  }
  const headers = projectInput(spec.headers, "headers");
  if (headers) {
    const properties = headers.wire.properties;
    if (!properties || typeof properties !== "object" || Array.isArray(properties))
      throw new Error("[Contract Error] operation " + operationId + " headers must provide an enumerable object wire shape.");
    const keys = properties ? Object.keys(properties) : [];
    const required = validateRequiredNames(headers.wire, keys, "operation " + operationId + " headers");
    const fields = {};
    for (const key of keys) {
      const shape = properties[key];
      if (key !== key.toLowerCase() || !/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(key) || ["accept", "content-type", "authorization"].includes(key) || shape?.type !== "string") {
        throw new Error("[Contract Error] operation " + operationId + " header " + key + " must be a lowercase string field and cannot declare accept, content-type, or authorization.");
      }
      fields[key] = Object.freeze({ required: required.includes(key) });
    }
    headers.fields = Object.freeze(fields);
  }
  let body;
  if (spec.body !== undefined) {
    if (spec.body.required !== undefined && typeof spec.body.required !== "boolean") {
      throw new Error("[Contract Error] operation " + operationId + " body required must be a boolean.");
    }
    if (!spec.body.content || typeof spec.body.content !== "object" || Array.isArray(spec.body.content) || !Object.keys(spec.body.content).length)
      throw new Error("[Contract Error] operation " + operationId + " body requires a nonempty media map.");
    if (spec.body.maxBytes !== undefined && (!Number.isSafeInteger(spec.body.maxBytes) || spec.body.maxBytes <= 0))
      throw new Error("[Contract Error] operation " + operationId + " body maxBytes must be a positive safe integer.");
    if (method === "GET" || method === "HEAD")
      throw new Error("[Contract Error] operation " + operationId + " cannot declare a request body on " + method + ".");
    const content = {};
    for (const [media, declaration] of Object.entries(spec.body.content)) {
      if (media !== media.toLowerCase() || !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(media))
        throw new Error("[Contract Error] operation " + operationId + " has invalid body media " + media + ".");
      let schema;
      if (declaration.codec === "json" || declaration.codec === "text")
        schema = projectInput(declaration, "body " + media);
      else if (declaration.codec !== "bytes" && declaration.codec !== "stream")
        throw new Error("[Contract Error] operation " + operationId + " has an unknown body codec.");
      content[media] = Object.freeze({ codec: declaration.codec, ...schema ? { schema } : {} });
    }
    body = Object.freeze({ content: cloneAndFreeze(content, "operation " + operationId + " body"), required: spec.body.required ?? true, maxBytes: spec.body.maxBytes ?? DEFAULT_MAX_SIZE });
  }
  const responses = {};
  for (const [status, response] of Object.entries(spec.responses)) {
    if (!/^[1-5][0-9]{2}$/.test(status)) {
      throw new Error("[Contract Error] operation " + operationId + " response status " + status + " must be a concrete HTTP status.");
    }
    if (!response || typeof response.description !== "string" || !response.description.trim()) {
      throw new Error("[Contract Error] operation " + operationId + " response " + status + " requires a description.");
    }
    const content = {};
    for (const [mediaType, contract] of Object.entries(response.content ?? {})) {
      if (!mediaType.trim())
        throw new Error("[Contract Error] operation " + operationId + " response " + status + " has an empty media type.");
      const projected = projectSchema(contract, "operation " + operationId + " response " + status + " " + mediaType);
      if (projected.schema.output)
        content[mediaType] = projected.schema.output;
    }
    responses[status] = Object.freeze({
      description: response.description,
      ...Object.keys(content).length ? { content: cloneAndFreeze(content, "operation " + operationId + " responses") } : {}
    });
  }
  const descriptor = {
    operationId,
    method,
    path,
    ...params ? { params } : {},
    ...query ? { query } : {},
    ...headers ? { headers } : {},
    ...body ? { body } : {},
    responses: cloneAndFreeze(responses, "operation " + operationId + " responses"),
    security: cloneAndFreeze(spec.security, "operation " + operationId + " security"),
    ...copyOptionalMetadata(spec)
  };
  const runtimeContent = {};
  if (spec.body) {
    for (const [media, declaration] of Object.entries(spec.body.content)) {
      const schemaSnapshot = body?.content[media]?.schema;
      const captured = (declaration.codec === "json" || declaration.codec === "text") && schemaSnapshot ? captureRuntimeSchema(declaration, schemaSnapshot) : undefined;
      runtimeContent[media] = Object.freeze({
        codec: declaration.codec,
        ...captured ? { wire: captured.wire, validate: captured.validate } : {}
      });
    }
  }
  const runtime = Object.freeze({
    operationId,
    ...spec.params && params ? { params: captureRuntimeSchema(spec.params, params) } : {},
    ...spec.query && query ? { query: Object.freeze({ ...captureRuntimeSchema(spec.query, query), fields: Object.freeze({ ...spec.query.fields }) }) } : {},
    ...spec.headers && headers ? { headers: captureRuntimeSchema(spec.headers, headers) } : {},
    ...spec.body && body ? { body: Object.freeze({ required: body.required, maxBytes: body.maxBytes, content: Object.freeze(runtimeContent) }) } : {}
  });
  return {
    descriptor: cloneAndFreeze(descriptor, "operation " + operationId),
    binding: Object.freeze({ spec, runtime, paramNames: Object.freeze([...paramNames]) })
  };
}

// src/guard/@/@.guard.ts
import"reflect-metadata";
var GUARD_KEY = "rossa:guard";
function use(...middlewares) {
  const methodDecorator = f.decorateArray(GUARD_KEY, ["method"], middlewares);
  return function(target, context) {
    const kind = context?.kind ?? "class";
    if (kind === "method") {
      return methodDecorator(target, context);
    }
    if (kind !== "class") {
      throw new Error(`Invalid decorator usage. Expected class or method, but applied to a ${kind}.`);
    }
    if (middlewares.length === 0)
      return target;
    const metadataKey = `${GUARD_KEY}:class`;
    const inheritedOrExisting = new f(metadataKey, target).get();
    new f(metadataKey, target).set([
      ...inheritedOrExisting,
      ...middlewares
    ]);
    return target;
  };
}

// src/guard/@/merge.guard.ts
function mergeGuards(classGuards, cs) {
  const methodGuard = f.get.method(GUARD_KEY, cs);
  const finalCombinedWrappers = [];
  const methodWrappersMap = new Map;
  for (const mw of methodGuard) {
    if (mw._middlewareId) {
      methodWrappersMap.set(mw._middlewareId, mw);
    }
  }
  for (const classWrapper of classGuards) {
    if (classWrapper._middlewareId && methodWrappersMap.has(classWrapper._middlewareId)) {
      finalCombinedWrappers.push(methodWrappersMap.get(classWrapper._middlewareId));
      methodWrappersMap.delete(classWrapper._middlewareId);
    } else {
      finalCombinedWrappers.push(classWrapper);
    }
  }
  for (const mw of methodGuard) {
    if (!mw._middlewareId || methodWrappersMap.has(mw._middlewareId)) {
      finalCombinedWrappers.push(mw);
      if (mw._middlewareId)
        methodWrappersMap.delete(mw._middlewareId);
    }
  }
  return finalCombinedWrappers;
}

// src/observability/diagnostics.ts
function safeDiagnosticId(value) {
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value)) {
    return;
  }
  return value;
}
function createDiagnosticsSnapshot(routes, globalGuards, plugins) {
  return Object.freeze({
    schemaVersion: 1,
    routes: Object.freeze(routes.map((route) => Object.freeze({
      transport: route.transport,
      path: route.path,
      methods: Object.freeze([...route.methods]),
      guards: Object.freeze(Object.fromEntries(Object.entries(route.guards).map(([scope, ids]) => [
        scope,
        Object.freeze([...ids])
      ])))
    }))),
    guards: Object.freeze({ global: Object.freeze([...globalGuards]) }),
    plugins: Object.freeze(plugins.map((plugin) => Object.freeze({
      id: plugin.id,
      dependencies: Object.freeze([...plugin.dependencies]),
      state: plugin.state
    })))
  });
}

// src/mcp/@.mcp.ts
var MCP_KEY = "rossa:mcp";
function getMcpMeta(target) {
  const entries = f.get.class(MCP_KEY, target);
  return entries.at(-1);
}
function mcp(path = "/", options = {}) {
  return f.decorateClass(MCP_KEY, () => ({
    path,
    options: { ...options }
  }));
}
// src/mcp/mcp.controller.ts
class McpController {
}
// src/mcp/mcp.http.ts
import { AsyncLocalStorage as AsyncLocalStorage2 } from "async_hooks";
import {
  createMcpHandler,
  originValidationResponse,
  McpServer
} from "@modelcontextprotocol/server";

// src/observability/index.ts
import { AsyncLocalStorage } from "async_hooks";
import { randomUUID } from "crypto";
var METRIC_HISTOGRAM_BOUNDS_MS = Object.freeze([1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000]);
var MAX_METRIC_SERIES = 256;
var outcomes = ["success", "short_circuit", "unmatched_route", "malformed_input", "admission_rejected", "error", "tool_error", "cancelled", "input_required"];

class MetricsRegistry {
  counters = new Map;
  histograms = new Map;
  droppedSeries = 0;
  record(kind, outcome, durationMs, operation) {
    const safeKind = kind;
    const safeOutcome = outcomes.includes(outcome) ? outcome : "error";
    const key = kind === "db" ? `db.${operation ?? "read"}.${safeOutcome}` : `${safeKind}.${safeOutcome}`;
    if (!this.counters.has(key) && this.counters.size >= MAX_METRIC_SERIES) {
      this.droppedSeries++;
      return;
    }
    this.counters.set(key, (this.counters.get(key) ?? 0) + 1);
    const hist = this.histograms.get(safeKind) ?? Array(METRIC_HISTOGRAM_BOUNDS_MS.length + 1).fill(0);
    let bucket = METRIC_HISTOGRAM_BOUNDS_MS.findIndex((bound) => durationMs <= bound);
    if (bucket < 0)
      bucket = hist.length - 1;
    hist[bucket] = hist[bucket] + 1;
    this.histograms.set(safeKind, hist);
  }
  snapshot() {
    return Object.freeze({
      scope: "app",
      counters: Object.freeze(Object.fromEntries(this.counters)),
      latencyMs: Object.freeze(Object.fromEntries([...this.histograms].map(([key, value]) => [key, Object.freeze([...value])]))),
      droppedSeries: this.droppedSeries
    });
  }
}
async function observeDatabase(metrics, operation, run) {
  const started = performance.now();
  try {
    const result = await run();
    metrics.record("db", "success", Math.max(0, performance.now() - started), operation);
    return result;
  } catch (error) {
    metrics.record("db", "error", Math.max(0, performance.now() - started), operation);
    throw error;
  }
}
var exchangeStorage = new AsyncLocalStorage;
var validId = /^[A-Za-z0-9_-]{1,64}$/;
var validToolName = /^[A-Za-z0-9_.-]{1,128}$/;
var validTraceparent = /^00-[0-9a-f]{32}-[0-9a-f]{16}-0[0-9a-f]$/;
function resolveCorrelationId(request, runtime) {
  const incoming = runtime.options.trustIncomingCorrelationId ? request.headers.get("x-request-id") : null;
  return incoming && validId.test(incoming) ? incoming : randomUUID();
}
function trustedTraceContext(request, runtime) {
  if (!runtime.options.trustIncomingTraceContext)
    return;
  const traceparent = request.headers.get("traceparent");
  if (!traceparent || !validTraceparent.test(traceparent))
    return;
  const traceId = traceparent.slice(3, 35);
  const spanId = traceparent.slice(36, 52);
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId))
    return;
  const rawState = request.headers.get("tracestate");
  if (!rawState)
    return Object.freeze({ traceparent });
  const members = rawState.split(",");
  if (rawState.length > 512 || members.length > 32 || members.some((member) => {
    const match = /^[ \t]*([a-z0-9][_0-9a-z*./-]{0,255}(?:@[a-z0-9][_0-9a-z*./-]{0,13})?)=([^,=]+)[ \t]*$/.exec(member);
    return !match || !/^[\x20-\x7e]+$/.test(match[2]);
  }))
    return;
  return Object.freeze({ traceparent, tracestate: rawState });
}
function emitHttpOutcome(runtime, correlationId, routeId, statusCode, durationMs, outcome) {
  emitEvent(runtime, Object.freeze({ type: "http.request.outcome", correlationId, routeId, statusCode, durationMs, outcome }));
}
function createObservabilityRuntime(options) {
  return options ? { options, inFlight: 0, ...options.metrics ? { metrics: new MetricsRegistry } : {} } : undefined;
}
function runWithMcpExchange(context, routeId, runtime, run) {
  const request = context.req.request;
  const correlationId = context.correlationId ?? (runtime ? resolveCorrelationId(request, runtime) : randomUUID());
  context.correlationId = correlationId;
  if (runtime)
    context.traceContext = trustedTraceContext(request, runtime);
  return exchangeStorage.run({ context, routeId, correlationId, signal: request.signal, runtime }, run);
}
function classify(result) {
  try {
    if (result !== null && typeof result === "object") {
      const value = result;
      if (value.resultType === "input_required")
        return "input_required";
      if (value.isError === true)
        return "tool_error";
    }
    return "success";
  } catch {
    return "error";
  }
}
function emit(exchange, toolName, started, outcome) {
  const runtime = exchange.runtime;
  if (!runtime)
    return;
  const event = Object.freeze({
    type: "mcp.tool.outcome",
    correlationId: exchange.correlationId,
    routeId: exchange.routeId,
    toolName: validToolName.test(toolName) ? toolName : "<unlabelled>",
    durationMs: Math.max(0, performance.now() - started),
    outcome
  });
  runtime.metrics?.record("mcp", outcome, event.durationMs);
  emitEvent(runtime, event);
}
function emitEvent(runtime, event) {
  if (event.type === "http.request.outcome")
    runtime.metrics?.record("http", event.outcome, event.durationMs);
  if (runtime.inFlight >= 64)
    return;
  runtime.inFlight++;
  let delivery;
  try {
    delivery = runtime.options.sink(event);
  } catch {
    runtime.inFlight--;
    return;
  }
  let then;
  try {
    then = delivery && delivery.then;
  } catch {
    runtime.inFlight--;
    return;
  }
  if (typeof then === "function") {
    Promise.resolve(delivery).then(() => {
      runtime.inFlight--;
    }, () => {
      runtime.inFlight--;
    });
  } else {
    runtime.inFlight--;
  }
}
async function observeMcpTool(context, toolName, run, signal) {
  const exchange = exchangeStorage.getStore();
  if (!exchange || exchange.context !== context || !exchange.runtime)
    return await run();
  const started = performance.now();
  const httpSignal = exchange.signal;
  const signals = signal && signal !== httpSignal ? [httpSignal, signal] : [httpSignal];
  let settled = false;
  let terminal = false;
  const listening = [];
  const removeAbortListeners = () => {
    for (const item of listening.splice(0))
      item.removeEventListener("abort", onAbort);
  };
  const finish = (outcome) => {
    if (terminal)
      return;
    terminal = true;
    removeAbortListeners();
    emit(exchange, toolName, started, outcome);
  };
  const onAbort = () => {
    if (!settled)
      finish("cancelled");
  };
  for (const item of signals) {
    if (item.aborted) {
      onAbort();
      break;
    }
    item.addEventListener("abort", onAbort, { once: true });
    listening.push(item);
  }
  try {
    const value = await run();
    settled = true;
    finish(classify(value));
    return value;
  } catch (error) {
    settled = true;
    finish("error");
    throw error;
  } finally {
    removeAbortListeners();
  }
}

// src/mcp/mcp.http.ts
function createMcpControllerFactory(controllerClass) {
  const Controller = typeof controllerClass === "function" ? controllerClass : controllerClass.constructor;
  const createController = typeof controllerClass === "function" ? () => new controllerClass : () => controllerClass;
  return async (_mcpContext, requestContext) => {
    const controller = createController();
    const server = new McpServer({
      name: Controller.name || "McpController",
      version: "0.0.0"
    });
    await controller.build(server, requestContext);
    return server;
  };
}
var SCHEME_WILDCARD = /^([a-z][a-z0-9+.-]*):\/\/\*$/i;
function compileOrigins(origin) {
  const allowlist = {
    origins: new Set,
    schemes: new Set,
    hostnames: []
  };
  for (const entry of Array.isArray(origin) ? origin : [origin]) {
    const value = entry.trim();
    if (!value)
      continue;
    const wildcard = SCHEME_WILDCARD.exec(value);
    if (wildcard) {
      const scheme = `${wildcard[1].toLowerCase()}:`;
      if (scheme === "http:" || scheme === "https:") {
        allowlist.schemes.add(scheme);
      } else {
        allowlist.hostnames.push(value);
      }
      continue;
    }
    try {
      allowlist.origins.add(new URL(value).origin);
    } catch {
      allowlist.hostnames.push(value);
    }
  }
  return allowlist;
}
function validateOrigin(request, allowlist) {
  const originHeader = request.headers.get("origin");
  if (!originHeader)
    return;
  try {
    const origin = new URL(originHeader);
    if (allowlist.origins.has(origin.origin))
      return;
    if (allowlist.schemes.has(origin.protocol))
      return;
  } catch {}
  return originValidationResponse(request, allowlist.hostnames);
}
function createMcpRoute(factory, options = {}, routeId = "", observability) {
  const requestContextStorage = new AsyncLocalStorage2;
  const handler = createMcpHandler((mcpContext) => {
    return factory(mcpContext, requestContextStorage.getStore());
  });
  const allowlist = options.origin === undefined ? undefined : compileOrigins(options.origin);
  return async (ctx) => {
    if (allowlist) {
      const rejected = validateOrigin(ctx.req.request, allowlist);
      if (rejected)
        return rejected;
    }
    return runWithMcpExchange(ctx, routeId, observability, () => requestContextStorage.run(ctx, () => handler.fetch(ctx.req.request)));
  };
}
// src/router/router.main.ts
function routeSegmentCount(path) {
  const start = path.startsWith("/") ? 1 : 0;
  if (start >= path.length)
    return 0;
  let count = 1;
  for (let index = start;index < path.length; index += 1) {
    if (path.charCodeAt(index) === 47)
      count += 1;
  }
  return count;
}
function buildParams(paramNames, match) {
  const params = {};
  paramNames.forEach((name, index) => {
    Object.defineProperty(params, name, {
      value: match?.[index + 1] ?? "",
      enumerable: true,
      configurable: true,
      writable: true
    });
  });
  return params;
}
function requestSegmentCount(path) {
  const trimmed = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  return routeSegmentCount(trimmed);
}
function firstRouteSegment(path) {
  if (!path.startsWith("/"))
    return "";
  const end = path.indexOf("/", 1);
  return end === -1 ? path.slice(1) : path.slice(1, end);
}

class RouterManager {
  globalBasePath;
  httpRoutes = [];
  wssRoutes = [];
  globalGuards = [];
  registeredSignatures = new Set;
  programmaticRoutes = new Set;
  httpOperations = Object.freeze([]);
  operationBindings = new Map;
  httpIndex = {
    staticByMethod: new Map,
    dynamicByMethod: new Map
  };
  httpIndexDirty = true;
  httpIndexRouteCount = 0;
  fallbackRoute;
  constructor(globalBasePath = "") {
    this.globalBasePath = globalBasePath.startsWith("/") ? globalBasePath : `/${globalBasePath}`;
    if (this.globalBasePath === "/") {
      this.globalBasePath = "";
    }
  }
  getMcpObservabilityRuntime() {
    return;
  }
  use(...guards) {
    for (const midd of guards) {
      this.globalGuards.unshift(midd);
    }
  }
  fullRoutePath(path, routeKind, controller, methods) {
    const displayPath = typeof path === "string" ? JSON.stringify(path) : String(path);
    const fail = (reason) => {
      throw new Error(`[Router Error] Invalid ${routeKind} route for controller ${controller} ` + `(methods: ${methods}; path: ${displayPath}): ${reason}`);
    };
    if (typeof path !== "string")
      return fail("path must be a string");
    if (path.length === 0)
      return fail("path must not be empty");
    if (/[?#\s\\\x00-\x1f\x7f]/.test(path)) {
      return fail("path cannot contain query/fragment delimiters, whitespace, control characters, or backslashes");
    }
    const joinedPath = path.startsWith("/") ? `${this.globalBasePath}${path}` : `${this.globalBasePath}/${path}`;
    const normalized = joinedPath.replace(/\/+/g, "/").replace(/\/$/, "") || "/";
    const names = new Set;
    for (const segment of normalized.split("/")) {
      if (!segment.includes(":"))
        continue;
      if (!/^:[A-Za-z0-9_]+$/.test(segment)) {
        return fail("parameters must be complete :name path segments using letters, digits, and underscores");
      }
      const name = segment.slice(1);
      if (names.has(name))
        return fail(`duplicate parameter name :${name}`);
      names.add(name);
    }
    return normalized;
  }
  compiler(_path) {
    const paramNames = [];
    const regexString = _path.replace(/[.*+?^${}()|[\]\\]|:([a-zA-Z0-9_]+)/g, (match, paramName) => {
      if (paramName) {
        paramNames.push(paramName);
        return "([^/]+)";
      }
      return `\\${match}`;
    });
    return { regex: new RegExp(`^${regexString}\\/?$`), paramNames };
  }
  assertSignatureAvailable(path, controller, methods, type = "http", pending, replacing = false) {
    const signature = `${type}:${path}`;
    if (!replacing && this.registeredSignatures.has(signature) || pending?.has(signature)) {
      throw new Error(`[Router Error] Duplicate ${type} route collision detected: ${path} ` + `in controller ${controller} (methods: ${methods}; path: ${path})`);
    }
    pending?.add(signature);
  }
  registerWSS(...ControllerClass) {
    const pending = new Set;
    const planned = [];
    for (const _cs of ControllerClass) {
      const classMeta = f.get.class(ROUTE_KEY, _cs);
      const classGuards = f.get.class(GUARD_KEY, _cs);
      if (!classMeta.length)
        continue;
      for (const _rmeta of classMeta) {
        const methods = ["open", "message", "close"].filter((method) => typeof _cs.prototype[method] === "function").join(", ") || "none";
        const controllerPath = _rmeta.basePath === undefined ? "/" : _rmeta.basePath;
        const fullBasePath = this.fullRoutePath(controllerPath, "WSS", _cs.name || "Anonymous", methods);
        this.assertSignatureAvailable(fullBasePath, _cs.name || "Anonymous", methods, "wss", pending);
        const { regex, paramNames } = this.compiler(fullBasePath);
        planned.push({
          path: fullBasePath,
          regex,
          paramNames,
          instance: _cs,
          guards: classGuards
        });
      }
    }
    for (const signature of pending)
      this.registeredSignatures.add(signature);
    this.wssRoutes.push(...planned);
  }
  register(...ControllerClass) {
    const pending = new Set;
    const planned = [];
    const plannedOperations = [];
    const plannedBindings = [];
    const operationIds = new Set(this.httpOperations.map(({ operationId }) => operationId));
    for (const _cs of ControllerClass) {
      const classMeta = f.get.class(ROUTE_KEY, _cs);
      if (!classMeta.length)
        continue;
      const routes = {};
      const classInstance = new _cs;
      const methodKeys = new Set;
      const CMGuards = {};
      const classGuards = f.get.class(GUARD_KEY, _cs);
      const methodOperations = new Map;
      for (const methodName of METHODS) {
        const tfn = classInstance[methodName.toLowerCase()];
        if (typeof tfn !== "function")
          continue;
        const operationMeta = f.get.method(OPERATION_KEY, tfn);
        if (operationMeta.length > 1) {
          throw new Error(`[Contract Error] ${_cs.name || "Anonymous"}.${methodName.toLowerCase()} has multiple @operation declarations.`);
        }
        if (operationMeta.length === 1) {
          if (methodName === "EVENT") {
            throw new Error(`[Contract Error] @operation is not supported on EVENT handlers (${_cs.name || "Anonymous"}).`);
          }
          methodOperations.set(methodName, operationMeta[0]);
        }
        CMGuards[methodName] = {
          guards: mergeGuards(classGuards, tfn),
          handler: tfn.bind(classInstance)
        };
        if (methodName !== "EVENT")
          methodKeys.add(methodName);
      }
      const methods = [...methodKeys].join(", ") || "none";
      for (const _rmeta of classMeta) {
        const controllerPath = _rmeta.basePath === undefined ? "/" : _rmeta.basePath;
        const fullBasePath = this.fullRoutePath(controllerPath, "HTTP", _cs.name || "Anonymous", methods);
        this.assertSignatureAvailable(fullBasePath, _cs.name || "Anonymous", methods, "http", pending);
        const { regex, paramNames } = this.compiler(fullBasePath);
        const operations = {};
        for (const [method, spec] of methodOperations) {
          const resolved = resolveOperation(spec, method, fullBasePath, paramNames);
          if (operationIds.has(resolved.descriptor.operationId)) {
            throw new Error(`[Contract Error] duplicate operationId ${resolved.descriptor.operationId} in registration batch.`);
          }
          operationIds.add(resolved.descriptor.operationId);
          operations[method] = resolved.descriptor;
          plannedOperations.push(resolved.descriptor);
          plannedBindings.push([resolved.descriptor.operationId, resolved.binding]);
        }
        routes[fullBasePath] = {
          regex,
          paramNames,
          controller: _cs,
          operations: Object.freeze(operations),
          headFallback: _rmeta.headFallback !== false
        };
      }
      for (const [ky, cnt] of Object.entries(routes)) {
        planned.push({
          path: ky,
          ...cnt,
          methods: CMGuards,
          methodKeys: [...methodKeys]
        });
      }
    }
    for (const signature of pending)
      this.registeredSignatures.add(signature);
    this.httpRoutes.push(...planned);
    this.httpIndexDirty = true;
    this.httpOperations = Object.freeze([...this.httpOperations, ...plannedOperations]);
    for (const [operationId, binding] of plannedBindings) {
      this.operationBindings.set(operationId, binding);
    }
  }
  getHttpOperations() {
    return this.httpOperations;
  }
  getOpenAPISnapshot() {
    const routes = Object.freeze(this.httpRoutes.map((route) => Object.freeze({
      path: route.path,
      methods: Object.freeze(Object.keys(route.methods))
    })));
    return Object.freeze({ operations: this.httpOperations, routes });
  }
  getDiagnosticsRoutes() {
    const routes = this.httpRoutes.map((route) => {
      const guards = {};
      for (const [method, entry] of Object.entries(route.methods)) {
        guards[method] = Object.freeze((entry?.guards ?? []).map((guard) => safeDiagnosticId(guard?._middlewareId ?? guard?.id)).filter((id) => id !== undefined));
      }
      return Object.freeze({
        transport: "http",
        path: route.path,
        methods: Object.freeze([...route.methodKeys]),
        guards: Object.freeze(guards)
      });
    });
    for (const route of this.wssRoutes) {
      routes.push(Object.freeze({
        transport: "websocket",
        path: route.path,
        methods: Object.freeze(["open", "message", "close"].filter((method) => typeof route.instance.prototype[method] === "function")),
        guards: Object.freeze({ websocket: Object.freeze(route.guards.map((guard) => safeDiagnosticId(guard?._middlewareId ?? guard?.id)).filter((id) => id !== undefined)) })
      }));
    }
    return Object.freeze(routes);
  }
  getDiagnosticsGlobalGuards() {
    return Object.freeze([...this.globalGuards].map((guard) => safeDiagnosticId(guard?._middlewareId ?? guard?.id)).filter((id) => id !== undefined));
  }
  getOperationBinding(operationId) {
    return this.operationBindings.get(operationId);
  }
  inspectHttpPath(url) {
    const cleanUrl = this.stripQuery(url);
    const matching = this.httpRoutes.filter((candidate) => candidate.regex.test(cleanUrl));
    if (!matching.length)
      return;
    const methods = new Set;
    for (const route of matching) {
      for (const method of route.methodKeys) {
        if (method !== "EVENT")
          methods.add(method);
      }
    }
    const getWinner = matching.find((route) => Boolean(route.methods.GET));
    if (getWinner) {
      methods.add("GET");
      if (getWinner.headFallback)
        methods.add("HEAD");
    }
    return { methods: METHODS.filter((method) => methods.has(method) && method !== "EVENT"), headFallback: Boolean(getWinner?.headFallback) };
  }
  registerFallback(ControllerClass) {
    if (this.fallbackRoute)
      throw new Error("[Router Error] A fallback controller is already registered.");
    if (!(ControllerClass.prototype instanceof Methods))
      throw new TypeError("[Router Error] Fallback controller must extend Methods.");
    const instance = new ControllerClass;
    const getHandler = instance.get;
    const headHandler = instance.head;
    if (typeof getHandler !== "function")
      throw new Error("[Router Error] Fallback controller must define get().");
    for (const [method, handler] of [["GET", getHandler], ["HEAD", headHandler]]) {
      if (typeof handler !== "function")
        continue;
      if (f.get.method(OPERATION_KEY, handler).length) {
        throw new Error(`[Contract Error] @operation is not supported on fallback ${method.toLowerCase()} handlers.`);
      }
    }
    const classGuards = f.get.class(GUARD_KEY, ControllerClass);
    const methods = {};
    const methodKeys = [];
    for (const method of ["GET", "HEAD"]) {
      const handler = method === "GET" ? getHandler : headHandler;
      if (typeof handler !== "function")
        continue;
      methods[method] = { guards: mergeGuards(classGuards, handler), handler: handler.bind(instance) };
      methodKeys.push(method);
    }
    this.fallbackRoute = { controller: ControllerClass, methods, methodKeys };
  }
  getFallback(url) {
    if (!this.fallbackRoute)
      return;
    const path = this.stripQuery(url);
    const basePath = this.globalBasePath.replace(/\/+$/, "");
    return !basePath || path === basePath || path.startsWith(`${basePath}/`) ? this.fallbackRoute : undefined;
  }
  registerMCP(...ControllerClasses) {
    const mcpPlans = [];
    const virtualProgrammatic = new Set(this.programmaticRoutes);
    const virtualHttpPaths = new Set(this.httpRoutes.map((route) => route.path));
    for (const ControllerClass of ControllerClasses) {
      const meta = getMcpMeta(ControllerClass);
      if (!meta) {
        throw new Error(`[MCP Error] ${ControllerClass.name || "Controller"} is missing the @mcp decorator. ` + `Decorate it with @mcp("/path").`);
      }
      const methods = "POST, GET, DELETE, EVENT";
      const fullPath = this.fullRoutePath(meta.path, "MCP", ControllerClass.name || "Anonymous", methods);
      if (virtualHttpPaths.has(fullPath) && !virtualProgrammatic.has(fullPath)) {
        throw new Error(`[Router Error] MCP route collision detected: ${fullPath} is already registered as an HTTP route ` + `(controller ${ControllerClass.name || "Anonymous"}; methods: ${methods}; path: ${fullPath}).`);
      }
      virtualHttpPaths.add(fullPath);
      virtualProgrammatic.add(fullPath);
      const classGuards = f.get.class(GUARD_KEY, ControllerClass);
      const handler = createMcpRoute(createMcpControllerFactory(ControllerClass), meta.options ?? {}, fullPath, this.getMcpObservabilityRuntime());
      mcpPlans.push({ path: meta.path, handler, guards: classGuards });
    }
    for (const { path, handler, guards } of mcpPlans) {
      this.registerHandlerRoute(path, {
        POST: handler,
        GET: handler,
        DELETE: handler,
        EVENT: handler
      }, { replace: true, guards });
    }
  }
  registerHandlerRoute(path, handlers, options = {}) {
    const methodList = Object.keys(handlers).filter((method) => handlers[method]).join(", ") || "none";
    const fullPath = this.fullRoutePath(path, "HTTP", "programmatic route", methodList);
    const existingIndex = this.httpRoutes.findIndex((route) => route.path === fullPath);
    if (existingIndex !== -1) {
      if (!options.replace || !this.programmaticRoutes.has(fullPath)) {
        throw new Error(`[Router Error] HTTP route collision detected: ${fullPath} is already registered as an HTTP route ` + `(controller programmatic route; methods: ${methodList}; path: ${fullPath}).`);
      }
    }
    this.assertSignatureAvailable(fullPath, "programmatic route", methodList, "http", undefined, existingIndex !== -1);
    const { regex, paramNames } = this.compiler(fullPath);
    const methods = {};
    for (const [method, handler] of Object.entries(handlers)) {
      if (!handler)
        continue;
      methods[method] = {
        guards: [...options.guards ?? []],
        handler
      };
    }
    const config = {
      path: fullPath,
      regex,
      paramNames,
      controller: ProgrammaticController,
      methods,
      methodKeys: Object.keys(methods)
    };
    if (existingIndex !== -1) {
      this.httpRoutes.splice(existingIndex, 1);
      this.registeredSignatures.delete(`http:${fullPath}`);
      this.programmaticRoutes.delete(fullPath);
    }
    this.httpRoutes.push(config);
    this.httpIndexDirty = true;
    this.registeredSignatures.add(`http:${fullPath}`);
    this.programmaticRoutes.add(fullPath);
  }
  stripQuery(path) {
    const queryIndex = path.indexOf("?");
    return queryIndex === -1 ? path : path.slice(0, queryIndex);
  }
  matchWSS(url) {
    const cleanUrl = this.stripQuery(url);
    for (const route of this.wssRoutes) {
      const match = cleanUrl.match(route.regex);
      if (!match)
        continue;
      const params = buildParams(route.paramNames, match);
      try {
        return {
          ...route,
          params
        };
      } catch (error) {
        console.error(`WSS Route Execution Error [${route.instance.name}]:`, error);
        return { params };
      }
    }
    return { params: {} };
  }
  ensureHttpIndex() {
    if (this.httpIndexDirty || this.httpIndexRouteCount !== this.httpRoutes.length) {
      this.httpIndex = this.buildHttpIndex();
      this.httpIndexDirty = false;
      this.httpIndexRouteCount = this.httpRoutes.length;
    }
    return this.httpIndex;
  }
  buildHttpIndex() {
    const staticByMethod = new Map;
    const dynamicByMethod = new Map;
    this.httpRoutes.forEach((route, ordinal) => {
      const entry = { route, ordinal };
      const dynamic = route.paramNames.length > 0;
      const segmentCount = dynamic ? routeSegmentCount(route.path) : 0;
      const firstSegment = dynamic ? firstRouteSegment(route.path) : "";
      for (const method of Object.keys(route.methods)) {
        if (!dynamic) {
          let byPath = staticByMethod.get(method);
          if (!byPath) {
            byPath = new Map;
            staticByMethod.set(method, byPath);
          }
          for (const alias of [route.path, `${route.path}/`]) {
            const existing = byPath.get(alias);
            if (!existing || ordinal < existing.ordinal)
              byPath.set(alias, entry);
          }
          continue;
        }
        let bySegmentCount = dynamicByMethod.get(method);
        if (!bySegmentCount) {
          bySegmentCount = new Map;
          dynamicByMethod.set(method, bySegmentCount);
        }
        let bucket = bySegmentCount.get(segmentCount);
        if (!bucket) {
          bucket = { literalFirstSegment: new Map, parameterFirstSegment: [] };
          bySegmentCount.set(segmentCount, bucket);
        }
        if (firstSegment.startsWith(":")) {
          bucket.parameterFirstSegment.push(entry);
        } else {
          let candidates = bucket.literalFirstSegment.get(firstSegment);
          if (!candidates) {
            candidates = [];
            bucket.literalFirstSegment.set(firstSegment, candidates);
          }
          candidates.push(entry);
        }
      }
    });
    return { staticByMethod, dynamicByMethod };
  }
  findDynamicMatch(bucket, cleanUrl, ordinalLimit) {
    const literal = bucket.literalFirstSegment.get(firstRouteSegment(cleanUrl));
    const parameter = bucket.parameterFirstSegment;
    let literalIndex = 0;
    let parameterIndex = 0;
    while (literal !== undefined && literalIndex < literal.length || parameterIndex < parameter.length) {
      const takeLiteral = literal !== undefined && literalIndex < literal.length && (parameterIndex >= parameter.length || literal[literalIndex].ordinal < parameter[parameterIndex].ordinal);
      const entry = takeLiteral ? literal[literalIndex++] : parameter[parameterIndex++];
      if (entry.ordinal >= ordinalLimit)
        break;
      const match = cleanUrl.match(entry.route.regex);
      if (match)
        return { entry, match };
    }
    return;
  }
  buildRouteMatch(route, method, match) {
    const rm = route.methods[method];
    if (!rm)
      return { params: {} };
    const params = buildParams(route.paramNames, match);
    try {
      const effectiveMethods = new Set(route.methodKeys);
      if (route.methods.GET && route.headFallback)
        effectiveMethods.add("HEAD");
      return {
        ...rm,
        ...route.operations?.[method] ? { operation: route.operations[method] } : {},
        methodKeys: METHODS.filter((candidate) => effectiveMethods.has(candidate)),
        controller: route.controller,
        params,
        ...route.headFallback === undefined ? {} : { headFallback: route.headFallback }
      };
    } catch (error) {
      console.error(`Route Execution Error [${route.controller.name}]:`, error);
      return { params };
    }
  }
  match(method, url) {
    const cleanUrl = this.stripQuery(url);
    const index = this.ensureHttpIndex();
    const staticEntry = index.staticByMethod.get(method)?.get(cleanUrl);
    let dynamicMatch;
    const dynamicForMethod = index.dynamicByMethod.get(method);
    if (dynamicForMethod) {
      const bucket = dynamicForMethod.get(requestSegmentCount(cleanUrl));
      if (bucket) {
        const ordinalLimit = staticEntry ? staticEntry.ordinal : Number.POSITIVE_INFINITY;
        dynamicMatch = this.findDynamicMatch(bucket, cleanUrl, ordinalLimit);
      }
    }
    if (dynamicMatch) {
      return this.buildRouteMatch(dynamicMatch.entry.route, method, dynamicMatch.match);
    }
    if (staticEntry) {
      return this.buildRouteMatch(staticEntry.route, method, undefined);
    }
    return { params: {} };
  }
  matchLinear(method, url) {
    const cleanUrl = this.stripQuery(url);
    for (const route of this.httpRoutes) {
      const match = cleanUrl.match(route.regex);
      if (!match)
        continue;
      const rm = route.methods[method];
      if (!rm)
        continue;
      return this.buildRouteMatch(route, method, match);
    }
    return { params: {} };
  }
  printRoutes() {
    console.log("--- Registered HTTP Routes ---");
    console.table(this.httpRoutes.map((r) => ({
      Methods: r.methodKeys.join(", "),
      Path: r.path,
      Type: "HTTP"
    })));
    console.log(`
--- Registered WSS Routes ---`);
    console.table(this.wssRoutes.map((r) => ({
      Path: r.path,
      Controller: r.instance.constructor.name
    })));
  }
  getPaths() {
    return this.httpRoutes.map(({ path }) => path.replace(/:([a-zA-Z0-9_]+)/g, "$1"));
  }
}
class ProgrammaticController {
}
// src/core/rossa.core.ts
import { dirname, isAbsolute as isAbsolute2, join } from "path";

// src/wss/websocket.wss.ts
function resolveSocketIdentity(contextData, data) {
  const context = contextData ?? {};
  return context.user ?? context.chatUser ?? context.principal ?? data?.user ?? {};
}
function socketIdentityNickname(identity) {
  if (!identity || typeof identity !== "object")
    return;
  const nickname = identity.nickname;
  return typeof nickname === "string" ? nickname : undefined;
}

class Websocket {
  contextData = {};
  data = {};
  query = new URLSearchParams;
  constructor() {}
  capacityTopics(ctx) {
    this.query = new URLSearchParams(ctx.url.searchParams);
    return [];
  }
  open() {}
  message({ text, json, topic }) {}
  drain() {}
  onClose(code, reason) {}
  close(code, reason) {}
  terminate(code = 1000, reason = "") {
    this.ws.close(code, reason);
  }
  set send(message) {
    this.ws.send(message);
  }
}

// src/adapters/redis.ts
var {RedisClient } = globalThis.Bun;
var MAX_KEY_CODE_UNITS = 1024;
var MAX_NAMESPACE_CODE_UNITS = 256;
var MAX_SESSION_ID_CODE_UNITS = 1024;
var MAX_SESSION_RECORD_BYTES = 65536;
var MAX_SESSION_JSON_DEPTH = 64;
var SAFE_EXPIRY_SKEW_MS = 60000;
var SESSION_RECORD_VERSION = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
var SESSION_VERSION_TOKEN = /^([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}):([\da-f]{40})$/i;
var SESSION_LOAD_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return false end
local ttl = redis.call('PTTL', KEYS[1])
if ttl == -2 then return false end
if ttl < 0 then return redis.error_reply('session record has no expiry') end
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
return { raw, now + ttl, redis.sha1hex(raw) }
`;
var SESSION_COMMIT_SCRIPT = `
local kind = ARGV[1]
local expected_version = ARGV[2]
local next_record = ARGV[3]
local ttl = tonumber(ARGV[4])
local expected_digest = ARGV[5]
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local max_safe_integer = 9007199254740991
if not ttl or ttl <= 0 or ttl > max_safe_integer - now then
  return redis.error_reply('session expiry exceeds the safe integer range')
end
local current = redis.call('GET', KEYS[1])
if kind == 'create' then
  if current then return 0 end
  redis.call('SET', KEYS[1], next_record, 'PX', ttl)
  return 1
end
if not current then return 0 end
local current_ttl = redis.call('PTTL', KEYS[1])
if current_ttl == 0 then return 0 end
if current_ttl < 0 then return redis.error_reply('session record has no expiry') end
if string.len(current) > 65536 then return redis.error_reply('session record exceeds size limit') end
local function has_duplicate_object_keys(raw)
  local containers = {}
  local in_string = false
  local escaped = false
  local string_start = 0
  for index = 1, string.len(raw) do
    local character = string.sub(raw, index, index)
    if in_string then
      if character == '\\\\' and not escaped then
        escaped = true
      elseif character == '"' and not escaped then
        in_string = false
        local container = containers[#containers]
        if container and container.kind == 'object' then
          local cursor = index + 1
          while cursor <= string.len(raw) and string.match(string.sub(raw, cursor, cursor), '%s') do
            cursor = cursor + 1
          end
          if string.sub(raw, cursor, cursor) == ':' then
            local ok_key, key = pcall(cjson.decode, string.sub(raw, string_start, index))
            if not ok_key or type(key) ~= 'string' or container.seen[key] then return true end
            container.seen[key] = true
          end
        end
        escaped = false
      else
        escaped = false
      end
    elseif character == '"' then
      in_string = true
      string_start = index
    elseif character == '{' then
      table.insert(containers, { kind = 'object', seen = {} })
    elseif character == '[' then
      table.insert(containers, { kind = 'array' })
    elseif character == '}' or character == ']' then
      table.remove(containers)
    end
  end
  return false
end
if has_duplicate_object_keys(current) then return redis.error_reply('session record contains duplicate object keys') end
local ok, decoded = pcall(cjson.decode, current)
if not ok or type(decoded) ~= 'table' or decoded['version'] ~= 1 or type(decoded['recordVersion']) ~= 'string' or type(decoded['data']) ~= 'table' then return redis.error_reply('malformed session record') end
if not string.match(decoded['recordVersion'], '^%x%x%x%x%x%x%x%x%-%x%x%x%x%-%x%x%x%x%-%x%x%x%x%-%x%x%x%x%x%x%x%x%x%x%x%x$') then return redis.error_reply('malformed session record') end
local root_data_kind = string.match(current, '^%s*{%s*"version"%s*:%s*1%s*,%s*"recordVersion"%s*:%s*"%x[%x%-]*"%s*,%s*"data"%s*:%s*(.)')
if root_data_kind ~= '{' then return redis.error_reply('session data must be a JSON object') end
local field_count = 0
for field, _ in pairs(decoded) do
  field_count = field_count + 1
  if field ~= 'version' and field ~= 'recordVersion' and field ~= 'data' then return redis.error_reply('malformed session record') end
end
if field_count ~= 3 then return redis.error_reply('malformed session record') end
if decoded['recordVersion'] ~= expected_version then return 0 end
if redis.sha1hex(current) ~= expected_digest then return redis.error_reply('session record changed without version update') end
local function valid_json(value, depth)
  if value == cjson.null then return true end
  local value_type = type(value)
  if value_type == 'string' or value_type == 'boolean' then return true end
  if value_type == 'number' then return value == value and value ~= math.huge and value ~= -math.huge end
  if value_type ~= 'table' or depth > 64 then return false end
  local has_numeric = false
  local has_string = false
  local count = 0
  local maximum = 0
  for key, child in pairs(value) do
    count = count + 1
    if type(key) == 'number' then
      if key < 1 or key % 1 ~= 0 then return false end
      has_numeric = true
      if key > maximum then maximum = key end
    elseif type(key) == 'string' then
      if key == '__proto__' or key == 'prototype' or key == 'constructor' then return false end
      has_string = true
    else
      return false
    end
    if has_numeric and has_string then return false end
    if not valid_json(child, depth + 1) then return false end
  end
  if has_numeric and maximum ~= count then return false end
  return true
end
for key, _ in pairs(decoded['data']) do
  if type(key) ~= 'string' then return redis.error_reply('session data must be a JSON object') end
end
if not valid_json(decoded['data'], 0) then return redis.error_reply('malformed session data') end
if kind == 'update' then
  redis.call('SET', KEYS[1], next_record, 'PX', ttl)
  return 1
end
if kind == 'revoke' then
  redis.call('DEL', KEYS[1])
  return 1
end
if kind == 'rotate' then
  if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
  redis.call('SET', KEYS[2], next_record, 'PX', ttl)
  redis.call('DEL', KEYS[1])
  return 1
end
return redis.error_reply('unknown session mutation')
`;
var CONSUME_SCRIPT = `
local now = redis.call('TIME')
local now_ms = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local limit = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local created = redis.call('SET', KEYS[1], '1', 'PX', window_ms, 'NX')
local count
if created then
  count = 1
else
  local raw_count = redis.call('GET', KEYS[1])
  if not string.match(raw_count, '^[1-9][0-9]*$') then
    return redis.error_reply('invalid rate limit counter')
  end
  count = tonumber(raw_count)
  if not count or count > 9007199254740991 then
    return redis.error_reply('invalid rate limit counter')
  end
end
local allowed = 0
if not created and count < limit then
  count = redis.call('INCR', KEYS[1])
  allowed = 1
elseif created then
  allowed = 1
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  return redis.error_reply('rate limit counter has no expiry')
end
local remaining = limit - count
if remaining < 0 then remaining = 0 end
return { allowed, remaining, now_ms + ttl }
`;
function encodeCodeUnits(value) {
  let encoded = "";
  for (let index = 0;index < value.length; index += 1) {
    encoded += value.charCodeAt(index).toString(16).padStart(4, "0");
  }
  return encoded;
}
function assertBoundedString(value, name, maxCodeUnits) {
  if (typeof value !== "string" || value.length === 0 || value.length > maxCodeUnits) {
    throw new TypeError(`${name} must be a non-empty string of at most ${maxCodeUnits} UTF-16 code units`);
  }
}
function parseDecision(response, limit) {
  if (!Array.isArray(response) || response.length !== 3) {
    throw new TypeError("Redis returned a malformed rate-limit response");
  }
  const [allowedValue, remaining, resetAtMs] = response;
  if (allowedValue !== 0 && allowedValue !== 1 || !Number.isSafeInteger(remaining) || remaining < 0 || remaining > limit || !Number.isSafeInteger(resetAtMs) || resetAtMs < 0) {
    throw new TypeError("Redis returned invalid rate-limit decision values");
  }
  return { allowed: allowedValue === 1, remaining, resetAtMs };
}
function createRedisRateLimitStore(client, namespace = "rossa:rate-limit") {
  if (!(client instanceof RedisClient) || !client.connected) {
    throw new TypeError("createRedisRateLimitStore requires a connected Bun RedisClient");
  }
  assertBoundedString(namespace, "namespace", MAX_NAMESPACE_CODE_UNITS);
  const keyPrefix = `rossa:rate-limit:${encodeCodeUnits(namespace)}:`;
  return {
    async consume(key, limit, windowMs) {
      assertBoundedString(key, "key", MAX_KEY_CODE_UNITS);
      if (!Number.isSafeInteger(limit) || limit <= 0) {
        throw new RangeError("limit must be a positive safe integer");
      }
      if (!Number.isSafeInteger(windowMs) || windowMs <= 0) {
        throw new RangeError("windowMs must be a positive safe integer");
      }
      const redisKey = `${keyPrefix}${encodeCodeUnits(key)}`;
      try {
        const response = await client.eval(CONSUME_SCRIPT, 1, redisKey, limit, windowMs);
        return parseDecision(response, limit);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("rate-limit", { cause });
      }
    }
  };
}
function validateSessionData(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw new TypeError("session data must be a plain object");
  }
  validateBroadcastEnvelope({
    version: 1,
    messageId: "session",
    sourceInstanceId: "session-store",
    tenantId: "session",
    payload: value
  }, { maxEnvelopeBytes: MAX_SESSION_RECORD_BYTES });
  const visit = (entry, depth) => {
    if (depth > MAX_SESSION_JSON_DEPTH) {
      throw new RangeError(`session data nesting exceeds ${MAX_SESSION_JSON_DEPTH} levels`);
    }
    if (entry && typeof entry === "object") {
      for (const child of Array.isArray(entry) ? entry : Object.values(entry))
        visit(child, depth + 1);
    }
  };
  visit(value, 0);
}
function assertNoDuplicateJsonKeys(raw) {
  const containers = [];
  let inString = false;
  let escaped = false;
  let stringStart = -1;
  for (let index = 0;index < raw.length; index += 1) {
    const character = raw[index];
    if (inString) {
      if (character === "\\" && !escaped) {
        escaped = true;
      } else if (character === '"' && !escaped) {
        inString = false;
        const container = containers.at(-1);
        if (container?.kind === "object") {
          let cursor = index + 1;
          while (cursor < raw.length && /\s/.test(raw[cursor]))
            cursor += 1;
          if (raw[cursor] === ":") {
            const key = JSON.parse(raw.slice(stringStart, index + 1));
            if (container.keys.has(key))
              throw new TypeError("Redis session JSON contains duplicate object keys");
            container.keys.add(key);
          }
        }
        escaped = false;
      } else {
        escaped = false;
      }
    } else if (character === '"') {
      inString = true;
      stringStart = index;
    } else if (character === "{") {
      containers.push({ kind: "object", keys: new Set });
    } else if (character === "[") {
      containers.push({ kind: "array" });
    } else if (character === "}" || character === "]") {
      containers.pop();
    }
  }
}
function assertSafeSessionTtl(ttlMs) {
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || ttlMs > Number.MAX_SAFE_INTEGER - Date.now() - SAFE_EXPIRY_SKEW_MS) {
    throw new RangeError("ttlMs must be positive and leave room for a safe absolute expiry");
  }
}
function validateSessionRecord(raw, expiresAtValue, digestValue) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).byteLength > MAX_SESSION_RECORD_BYTES || !Number.isSafeInteger(expiresAtValue) || expiresAtValue <= 0 || typeof digestValue !== "string" || !/^[\da-f]{40}$/i.test(digestValue)) {
    throw new TypeError("Redis returned a malformed session record");
  }
  let value;
  try {
    assertNoDuplicateJsonKeys(raw);
    value = JSON.parse(raw);
  } catch {
    throw new TypeError("Redis returned malformed session JSON");
  }
  if (value === null || typeof value !== "object" || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw new TypeError("Redis returned a malformed session record");
  }
  const record = value;
  const fields = ["version", "recordVersion", "data"];
  if (Reflect.ownKeys(record).length !== fields.length || fields.some((field) => !Object.hasOwn(record, field)) || record.version !== 1 || typeof record.recordVersion !== "string" || !SESSION_RECORD_VERSION.test(record.recordVersion)) {
    throw new TypeError("Redis returned an unknown or malformed session record");
  }
  validateSessionData(record.data);
  return {
    version: `${record.recordVersion}:${digestValue}`,
    data: JSON.parse(JSON.stringify(record.data)),
    expiresAtMs: expiresAtValue
  };
}
function sessionRecord(data) {
  validateSessionData(data);
  const recordVersion = crypto.randomUUID();
  const serialized = JSON.stringify({ version: 1, recordVersion, data });
  if (new TextEncoder().encode(serialized).byteLength > MAX_SESSION_RECORD_BYTES) {
    throw new RangeError(`serialized session data exceeds ${MAX_SESSION_RECORD_BYTES} UTF-8 bytes`);
  }
  return { recordVersion, serialized };
}
function validateSessionRef(value, name) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`${name} must be an object`);
  const object = value;
  if (Reflect.ownKeys(object).length !== 2 || !Object.hasOwn(object, "sid") || !Object.hasOwn(object, "version")) {
    throw new TypeError(`${name} must contain only sid and version`);
  }
  assertBoundedString(object.sid, "sid", MAX_SESSION_ID_CODE_UNITS);
  assertBoundedString(object.version, "version", MAX_SESSION_ID_CODE_UNITS);
  if (!SESSION_VERSION_TOKEN.test(object.version))
    throw new TypeError(`${name}.version is not a Redis session version`);
}
function parseSessionVersion(version) {
  const match = SESSION_VERSION_TOKEN.exec(version);
  if (!match)
    throw new TypeError("expected.version is not a Redis session version");
  return [match[1], match[2]];
}
function validateSessionWrite(value, name) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`${name} must be an object`);
  const object = value;
  if (Reflect.ownKeys(object).length !== 3 || !["sid", "data", "ttlMs"].every((field) => Object.hasOwn(object, field))) {
    throw new TypeError(`${name} must contain only sid, data, and ttlMs`);
  }
  assertBoundedString(object.sid, "sid", MAX_SESSION_ID_CODE_UNITS);
  validateSessionData(object.data);
  assertSafeSessionTtl(object.ttlMs);
}
function createRedisSessionStore(client, namespace = "rossa:session") {
  if (!(client instanceof RedisClient) || !client.connected) {
    throw new TypeError("createRedisSessionStore requires a connected Bun RedisClient");
  }
  assertBoundedString(namespace, "namespace", MAX_NAMESPACE_CODE_UNITS);
  const keyFor = (sid) => `rossa:session:${encodeCodeUnits(namespace)}:${encodeCodeUnits(sid)}`;
  return {
    async load(sid) {
      assertBoundedString(sid, "sid", MAX_SESSION_ID_CODE_UNITS);
      try {
        const response = await client.eval(SESSION_LOAD_SCRIPT, 1, keyFor(sid));
        if (response === false || response === null)
          return;
        if (!Array.isArray(response) || response.length !== 3)
          throw new TypeError("Redis returned a malformed session load response");
        return validateSessionRecord(response[0], response[1], response[2]);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("session", { cause });
      }
    },
    async commit(command) {
      if (command === null || typeof command !== "object" || Array.isArray(command))
        throw new TypeError("session mutation must be an object");
      let kind;
      let expectedVersion = "";
      let expectedDigest = "";
      let primarySid;
      let nextSid = "";
      let data;
      let ttlMs = 1;
      if (command.kind === "create") {
        if (Reflect.ownKeys(command).length !== 2 || !Object.hasOwn(command, "next"))
          throw new TypeError("create mutation must contain only kind and next");
        validateSessionWrite(command.next, "next");
        ({ sid: primarySid, data, ttlMs } = command.next);
        kind = "create";
      } else if (command.kind === "update") {
        if (Reflect.ownKeys(command).length !== 4 || !["kind", "expected", "data", "ttlMs"].every((field) => Object.hasOwn(command, field)))
          throw new TypeError("update mutation is malformed");
        validateSessionRef(command.expected, "expected");
        assertBoundedString(command.expected.sid, "sid", MAX_SESSION_ID_CODE_UNITS);
        validateSessionData(command.data);
        assertSafeSessionTtl(command.ttlMs);
        primarySid = command.expected.sid;
        [expectedVersion, expectedDigest] = parseSessionVersion(command.expected.version);
        data = command.data;
        ttlMs = command.ttlMs;
        kind = "update";
      } else if (command.kind === "rotate") {
        if (Reflect.ownKeys(command).length !== 3 || !Object.hasOwn(command, "expected") || !Object.hasOwn(command, "next"))
          throw new TypeError("rotate mutation is malformed");
        validateSessionRef(command.expected, "expected");
        validateSessionWrite(command.next, "next");
        primarySid = command.expected.sid;
        [expectedVersion, expectedDigest] = parseSessionVersion(command.expected.version);
        ({ sid: nextSid, data, ttlMs } = command.next);
        kind = "rotate";
      } else if (command.kind === "revoke") {
        if (Reflect.ownKeys(command).length !== 2 || !Object.hasOwn(command, "expected"))
          throw new TypeError("revoke mutation is malformed");
        validateSessionRef(command.expected, "expected");
        primarySid = command.expected.sid;
        [expectedVersion, expectedDigest] = parseSessionVersion(command.expected.version);
        kind = "revoke";
      } else {
        throw new TypeError("unknown session mutation kind");
      }
      const record = kind === "revoke" ? "" : sessionRecord(data).serialized;
      try {
        const response = await client.eval(SESSION_COMMIT_SCRIPT, 2, keyFor(primarySid), keyFor(nextSid || primarySid), kind, expectedVersion, record, ttlMs, expectedDigest);
        if (response === 1)
          return "applied";
        if (response === 0)
          return "conflict";
        throw new TypeError("Redis returned an invalid session commit result");
      } catch (cause) {
        throw new AdapterBackendUnavailableError("session", { cause });
      }
    }
  };
}
var MAX_PRESENCE_FIELD_CODE_UNITS = 512;
var MAX_ROOM_MEMBERS = 1e4;
var PRESENCE_REAPER_TOLERANCE_MS = 60000;
var PRESENCE_INDEX_GRACE_MS = 1000;
var MAX_LEASE_TTL_MS = PRESENCE_REAPER_TOLERANCE_MS - PRESENCE_INDEX_GRACE_MS;
var MAX_PRESENCE_RECORD_CODE_UNITS = 16384;
var DEFAULT_BROADCAST_MAX_SUBSCRIPTIONS = 1024;
var DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES = 65536;
var DEFAULT_BROADCAST_MAX_ID_BYTES = 256;
function assertPresenceField(value, name) {
  assertBoundedString(value, name, MAX_PRESENCE_FIELD_CODE_UNITS);
}
function assertUtf8BoundedString(value, name, maxBytes) {
  if (typeof value !== "string" || value.length === 0 || new TextEncoder().encode(value).byteLength > maxBytes) {
    throw new TypeError(`${name} must be a non-empty string of at most ${maxBytes} UTF-8 bytes`);
  }
}
function encodeTuple(parts) {
  return parts.map(encodeCodeUnits).join(":");
}
function validateMembership(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("membership must be a plain object");
  }
  const object = value;
  const prototype = Object.getPrototypeOf(object);
  const keys = Reflect.ownKeys(object);
  if (prototype !== Object.prototype && prototype !== null || keys.length !== 4 || ["tenantId", "roomId", "memberId", "instanceId"].some((key) => !Object.prototype.hasOwnProperty.call(object, key))) {
    throw new TypeError("membership must contain exactly tenantId, roomId, memberId, and instanceId");
  }
  for (const key of ["tenantId", "roomId", "memberId", "instanceId"]) {
    assertPresenceField(object[key], key);
  }
}
function validateLeaseInput(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("lease input must be a plain object");
  }
  const object = value;
  const prototype = Object.getPrototypeOf(object);
  const fields = ["tenantId", "roomId", "memberId", "instanceId", "leaseTtlMs"];
  if (prototype !== Object.prototype && prototype !== null || Reflect.ownKeys(object).length !== fields.length || fields.some((field) => !Object.prototype.hasOwnProperty.call(object, field))) {
    throw new TypeError("lease input must contain exactly tenantId, roomId, memberId, instanceId, and leaseTtlMs");
  }
  validateMembership({
    tenantId: object.tenantId,
    roomId: object.roomId,
    memberId: object.memberId,
    instanceId: object.instanceId
  });
}
var PRESENCE_RENEW_SCRIPT = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local ttl = tonumber(ARGV[2])
local max_members = tonumber(ARGV[3])
local members = redis.call('ZRANGE', KEYS[2], 0, -1, 'WITHSCORES')
for i = 2, #members, 2 do
  if tonumber(members[i]) <= now then redis.call('ZREM', KEYS[2], members[i - 1]) end
end
if not redis.call('ZSCORE', KEYS[2], ARGV[1]) and redis.call('ZCARD', KEYS[2]) >= max_members then
  return redis.error_reply('presence room membership limit exceeded')
end
local expiry = now + ttl
redis.call('SET', KEYS[1], ARGV[3 + 1], 'PX', ttl)
redis.call('ZADD', KEYS[2], expiry, ARGV[1])
local latest = redis.call('ZREVRANGE', KEYS[2], 0, 0, 'WITHSCORES')
if latest[2] then redis.call('PEXPIREAT', KEYS[2], tonumber(latest[2]) + tonumber(ARGV[5])) end
return { now, expiry }
`;
var PRESENCE_REMOVE_SCRIPT = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local members = redis.call('ZRANGE', KEYS[2], 0, -1, 'WITHSCORES')
for i = 2, #members, 2 do
  if tonumber(members[i]) <= now then redis.call('ZREM', KEYS[2], members[i - 1]) end
end
local removed = redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[2], ARGV[1])
local latest = redis.call('ZREVRANGE', KEYS[2], 0, 0, 'WITHSCORES')
if latest[2] then
  redis.call('PEXPIREAT', KEYS[2], tonumber(latest[2]) + tonumber(ARGV[2]))
else
  redis.call('DEL', KEYS[2])
end
return removed
`;
var PRESENCE_LIST_SCRIPT = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local items = redis.call('ZRANGE', KEYS[1], 0, -1, 'WITHSCORES')
if #items > 20000 then return redis.error_reply('presence room membership limit exceeded') end
local result = { now }
for i = 1, #items, 2 do
  local tuple = items[i]
  local expiry = tonumber(items[i + 1])
  if not expiry then return redis.error_reply('invalid presence index score') end
  if expiry <= now then
    redis.call('ZREM', KEYS[1], tuple)
  else
    local raw = redis.call('GET', ARGV[1] .. tuple)
    if raw then
      table.insert(result, tuple)
      table.insert(result, raw)
      table.insert(result, expiry)
    else
      redis.call('ZREM', KEYS[1], tuple)
    end
  end
end
local latest = redis.call('ZREVRANGE', KEYS[1], 0, 0, 'WITHSCORES')
if latest[2] then
  redis.call('PEXPIREAT', KEYS[1], tonumber(latest[2]) + tonumber(ARGV[2]))
else
  redis.call('DEL', KEYS[1])
end
return result
`;
function parsePresenceRecord(raw, tuple, expiryValue) {
  if (typeof raw !== "string" || raw.length > MAX_PRESENCE_RECORD_CODE_UNITS || !Number.isSafeInteger(expiryValue) || expiryValue <= 0) {
    throw new TypeError("Redis returned a malformed presence record");
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new TypeError("Redis returned malformed presence JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("Redis returned a malformed presence record");
  }
  const record = parsed;
  const fields = ["version", "tenantId", "roomId", "memberId", "instanceId"];
  if (Reflect.ownKeys(record).length !== fields.length || fields.some((field) => !Object.hasOwn(record, field)) || record.version !== 1) {
    throw new TypeError("Redis returned an unknown or malformed presence record");
  }
  const membership = {
    tenantId: record.tenantId,
    roomId: record.roomId,
    memberId: record.memberId,
    instanceId: record.instanceId
  };
  validateMembership(membership);
  if (encodeTuple([membership.tenantId, membership.roomId, membership.memberId, membership.instanceId]) !== tuple) {
    throw new TypeError("Redis presence record does not match its index key");
  }
  return { ...membership, expiresAtMs: expiryValue };
}
function createRedisPresenceStore(client, namespace = "rossa:presence") {
  if (!(client instanceof RedisClient) || !client.connected) {
    throw new TypeError("createRedisPresenceStore requires a connected Bun RedisClient");
  }
  assertBoundedString(namespace, "namespace", MAX_NAMESPACE_CODE_UNITS);
  const prefix = `rossa:presence:${encodeCodeUnits(namespace)}:`;
  const store = {
    reaperToleranceMs: PRESENCE_REAPER_TOLERANCE_MS,
    async renewLease(input) {
      validateLeaseInput(input);
      if (!Number.isSafeInteger(input.leaseTtlMs) || input.leaseTtlMs <= 0 || input.leaseTtlMs > MAX_LEASE_TTL_MS) {
        throw new RangeError(`leaseTtlMs must be a positive safe integer no greater than ${MAX_LEASE_TTL_MS}`);
      }
      const tuple = encodeTuple([input.tenantId, input.roomId, input.memberId, input.instanceId]);
      const room = encodeTuple([input.tenantId, input.roomId]);
      const record = JSON.stringify({ version: 1, tenantId: input.tenantId, roomId: input.roomId, memberId: input.memberId, instanceId: input.instanceId });
      try {
        const response = await client.eval(PRESENCE_RENEW_SCRIPT, 2, `${prefix}lease:${tuple}`, `${prefix}room:${room}`, tuple, input.leaseTtlMs, MAX_ROOM_MEMBERS, record, PRESENCE_INDEX_GRACE_MS);
        if (!Array.isArray(response) || response.length !== 2 || !Number.isSafeInteger(response[0]) || !Number.isSafeInteger(response[1]) || response[1] <= response[0]) {
          throw new TypeError("Redis returned a malformed presence renewal response");
        }
        return {
          tenantId: input.tenantId,
          roomId: input.roomId,
          memberId: input.memberId,
          instanceId: input.instanceId,
          expiresAtMs: response[1]
        };
      } catch (cause) {
        throw new AdapterBackendUnavailableError("presence", { cause });
      }
    },
    async removeInstanceMembership(membership) {
      validateMembership(membership);
      const tuple = encodeTuple([membership.tenantId, membership.roomId, membership.memberId, membership.instanceId]);
      const room = encodeTuple([membership.tenantId, membership.roomId]);
      try {
        await client.eval(PRESENCE_REMOVE_SCRIPT, 2, `${prefix}lease:${tuple}`, `${prefix}room:${room}`, tuple, PRESENCE_INDEX_GRACE_MS);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("presence", { cause });
      }
    },
    async listRoomMembers(tenantId, roomId) {
      assertPresenceField(tenantId, "tenantId");
      assertPresenceField(roomId, "roomId");
      const room = encodeTuple([tenantId, roomId]);
      try {
        const response = await client.eval(PRESENCE_LIST_SCRIPT, 1, `${prefix}room:${room}`, `${prefix}lease:`, PRESENCE_INDEX_GRACE_MS);
        if (!Array.isArray(response) || response.length < 1 || (response.length - 1) % 3 !== 0 || !Number.isSafeInteger(response[0])) {
          throw new TypeError("Redis returned a malformed presence listing");
        }
        const output = [];
        for (let index = 1;index < response.length; index += 3) {
          if (typeof response[index] !== "string" || typeof response[index + 1] !== "string") {
            throw new TypeError("Redis returned malformed presence index data");
          }
          const lease = parsePresenceRecord(response[index + 1], response[index], response[index + 2]);
          if (lease.tenantId !== tenantId || lease.roomId !== roomId) {
            throw new TypeError("Redis returned presence for a different room");
          }
          output.push(lease);
        }
        return output;
      } catch (cause) {
        throw new AdapterBackendUnavailableError("presence", { cause });
      }
    }
  };
  return store;
}
function createRedisBroadcastTransport(publisher, subscriber, options = {}) {
  if (!(publisher instanceof RedisClient) || !publisher.connected || !(subscriber instanceof RedisClient) || !subscriber.connected || publisher === subscriber) {
    throw new TypeError("createRedisBroadcastTransport requires distinct connected publisher and subscriber RedisClient instances");
  }
  const limits = {
    maxEnvelopeBytes: options.maxEnvelopeBytes ?? DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES,
    duplicateWindowMs: options.duplicateWindowMs ?? 30000,
    maxRememberedMessageIds: options.maxRememberedMessageIds ?? 4096
  };
  const maxIdBytes = options.maxIdBytes ?? DEFAULT_BROADCAST_MAX_ID_BYTES;
  const maxSubscriptions = options.maxSubscriptions ?? DEFAULT_BROADCAST_MAX_SUBSCRIPTIONS;
  for (const [name, value] of Object.entries({ ...limits, maxIdBytes, maxSubscriptions })) {
    if (!Number.isSafeInteger(value) || value <= 0)
      throw new RangeError(`${name} must be a positive safe integer`);
  }
  if (maxSubscriptions > 1e4 || limits.maxRememberedMessageIds > 1e5) {
    throw new RangeError("broadcast subscription and duplicate bounds are too large");
  }
  if (limits.maxEnvelopeBytes > 1048576 || maxIdBytes > 4096 || limits.duplicateWindowMs > 86400000) {
    throw new RangeError("broadcast byte and time bounds are too large");
  }
  const subscriptions = new Map;
  let serial = Promise.resolve();
  const enqueue = (operation) => {
    const next = serial.then(operation, operation);
    serial = next.then(() => {
      return;
    }, () => {
      return;
    });
    return next;
  };
  const channelFor = (tenantId) => `rossa:broadcast:${encodeCodeUnits(tenantId)}`;
  return {
    limits,
    async publish(envelope) {
      const validated = validateBroadcastEnvelope(envelope, { maxEnvelopeBytes: limits.maxEnvelopeBytes, maxIdBytes });
      const message = JSON.stringify(validated);
      try {
        await publisher.publish(channelFor(validated.tenantId), message);
      } catch (cause) {
        throw new AdapterBackendUnavailableError("broadcast", { cause });
      }
    },
    async subscribe(tenantId, onEnvelope) {
      assertUtf8BoundedString(tenantId, "tenantId", maxIdBytes);
      if (typeof onEnvelope !== "function")
        throw new TypeError("onEnvelope must be a function");
      if (subscriptions.size >= maxSubscriptions)
        throw new RangeError("broadcast subscription limit exceeded");
      const channel = channelFor(tenantId);
      const seen = new Map;
      let active = true;
      const listener = (message, receivedChannel) => {
        if (!active || receivedChannel !== channel)
          return;
        try {
          if (typeof message !== "string" || new TextEncoder().encode(message).byteLength > limits.maxEnvelopeBytes)
            return;
          const parsed = JSON.parse(message);
          const envelope = validateBroadcastEnvelope(parsed, { maxEnvelopeBytes: limits.maxEnvelopeBytes, maxIdBytes });
          if (envelope.tenantId !== tenantId)
            return;
          const now = Date.now();
          for (const [id, time] of seen)
            if (now - time >= limits.duplicateWindowMs)
              seen.delete(id);
          if (seen.has(envelope.messageId))
            return;
          seen.set(envelope.messageId, now);
          while (seen.size > limits.maxRememberedMessageIds)
            seen.delete(seen.keys().next().value);
          Promise.resolve(onEnvelope(envelope)).catch(() => {
            return;
          });
        } catch {}
      };
      try {
        await enqueue(async () => {
          if (subscriptions.size >= maxSubscriptions)
            throw new RangeError("broadcast subscription limit exceeded");
          subscriptions.set(`${channel}:${crypto.randomUUID()}`, { listener, active: true });
          await subscriber.subscribe(channel, listener);
        });
      } catch (cause) {
        active = false;
        for (const [key, value] of subscriptions)
          if (value.listener === listener)
            subscriptions.delete(key);
        throw new AdapterBackendUnavailableError("broadcast", { cause });
      }
      let closed = false;
      return () => enqueue(async () => {
        if (closed)
          return;
        closed = true;
        active = false;
        const entry = [...subscriptions].find(([, value]) => value.listener === listener);
        if (!entry)
          return;
        subscriptions.delete(entry[0]);
        try {
          await subscriber.unsubscribe(channel, listener);
        } catch (cause) {
          throw new AdapterBackendUnavailableError("broadcast", { cause });
        }
      });
    }
  };
}

// src/adapters/index.ts
class AdapterBackendUnavailableError extends Error {
  capability;
  constructor(capability, options) {
    super(`The ${capability} backend is unavailable`, options);
    this.capability = capability;
    this.name = "AdapterBackendUnavailableError";
  }
}
var BROADCAST_ENVELOPE_VERSION = 1;
var DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES2 = 65536;
var DEFAULT_BROADCAST_MAX_ID_BYTES2 = 256;

class InvalidBroadcastEnvelopeError extends TypeError {
  constructor(message) {
    super(message);
    this.name = "InvalidBroadcastEnvelopeError";
  }
}
function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function assertJsonValue(value, seen, path) {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return;
  if (typeof value === "number") {
    if (Number.isFinite(value))
      return;
    throw new InvalidBroadcastEnvelopeError(`${path} must contain only finite numbers`);
  }
  if (typeof value !== "object") {
    throw new InvalidBroadcastEnvelopeError(`${path} contains a value that is not JSON serializable`);
  }
  if (seen.has(value))
    throw new InvalidBroadcastEnvelopeError(`${path} contains a circular reference`);
  seen.add(value);
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      throw new InvalidBroadcastEnvelopeError(`${path} arrays must use the standard array prototype`);
    }
    const ownKeys = Reflect.ownKeys(value);
    if (ownKeys.some((key) => {
      if (typeof key !== "string")
        return true;
      if (key === "length")
        return false;
      if (!/^(0|[1-9]\d*)$/.test(key))
        return true;
      const index = Number(key);
      return !Number.isSafeInteger(index) || index >= value.length;
    })) {
      throw new InvalidBroadcastEnvelopeError(`${path} contains non-JSON array properties`);
    }
    for (let index = 0;index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
        throw new InvalidBroadcastEnvelopeError(`${path}[${index}] is missing or is not a JSON data property`);
      }
      assertJsonValue(descriptor.value, seen, `${path}[${index}]`);
    }
  } else {
    if (!isPlainObject(value))
      throw new InvalidBroadcastEnvelopeError(`${path} must use plain JSON objects`);
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string")
        throw new InvalidBroadcastEnvelopeError(`${path} contains a symbol key`);
      if (key === "__proto__" || key === "prototype" || key === "constructor") {
        throw new InvalidBroadcastEnvelopeError(`${path} contains a forbidden object key`);
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!("value" in descriptor) || !descriptor.enumerable) {
        throw new InvalidBroadcastEnvelopeError(`${path}.${key} must be an enumerable JSON data property`);
      }
      assertJsonValue(descriptor.value, seen, `${path}.${key}`);
    }
  }
  seen.delete(value);
}
function validateBroadcastEnvelope(input, options = {}) {
  const maxEnvelopeBytes = options.maxEnvelopeBytes ?? DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES2;
  const maxIdBytes = options.maxIdBytes ?? DEFAULT_BROADCAST_MAX_ID_BYTES2;
  if (!Number.isSafeInteger(maxEnvelopeBytes) || maxEnvelopeBytes <= 0) {
    throw new RangeError("maxEnvelopeBytes must be a positive safe integer");
  }
  if (!Number.isSafeInteger(maxIdBytes) || maxIdBytes <= 0) {
    throw new RangeError("maxIdBytes must be a positive safe integer");
  }
  if (!isPlainObject(input))
    throw new InvalidBroadcastEnvelopeError("Envelope must be a plain object");
  const expectedKeys = ["messageId", "payload", "sourceInstanceId", "tenantId", "version"];
  const keys = Reflect.ownKeys(input);
  if (keys.some((key) => typeof key !== "string") || keys.length !== expectedKeys.length || expectedKeys.some((key) => !Object.prototype.hasOwnProperty.call(input, key))) {
    throw new InvalidBroadcastEnvelopeError("Envelope must contain only version, messageId, sourceInstanceId, tenantId, and payload");
  }
  for (const key of expectedKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!("value" in descriptor) || !descriptor.enumerable) {
      throw new InvalidBroadcastEnvelopeError(`Envelope field ${key} must be an enumerable data property`);
    }
  }
  const record = input;
  if (record.version !== BROADCAST_ENVELOPE_VERSION) {
    throw new InvalidBroadcastEnvelopeError(`Unsupported broadcast envelope version: ${String(record.version)}`);
  }
  for (const key of ["messageId", "sourceInstanceId", "tenantId"]) {
    const value = record[key];
    if (typeof value !== "string" || value.length === 0 || new TextEncoder().encode(value).byteLength > maxIdBytes) {
      throw new InvalidBroadcastEnvelopeError(`${key} must be a non-empty string within ${maxIdBytes} UTF-8 bytes`);
    }
  }
  assertJsonValue(record.payload, new Set, "payload");
  const serialized = JSON.stringify(input);
  if (serialized === undefined)
    throw new InvalidBroadcastEnvelopeError("Envelope could not be serialized as JSON");
  if (new TextEncoder().encode(serialized).byteLength > maxEnvelopeBytes) {
    throw new InvalidBroadcastEnvelopeError(`Serialized envelope exceeds ${maxEnvelopeBytes} UTF-8 bytes`);
  }
  return input;
}

// src/wss/wss-manager.ts
class SharedWssBackendError extends Error {
  operation;
  constructor(operation) {
    super(`Shared WSS ${operation} failed`);
    this.operation = operation;
    this.name = "SharedWssBackendError";
  }
}
function sharedTopicKey(tenantId, topic) {
  return `rossa:shared:${tenantId.length}:${tenantId}${topic.length}:${topic}`;
}
function assertSharedName(value, name) {
  if (typeof value !== "string" || value.length < 1 || value.length > 512)
    throw new TypeError(`${name} must be a non-empty string of at most 512 code units`);
}

class TopicCapacityError extends Error {
  topic;
  constructor(topic) {
    super("Topic capacity reached");
    this.topic = topic;
    this.name = "TopicCapacityError";
  }
}

class TopicStateCapacityError extends Error {
  topic;
  constructor(topic) {
    super("WSS topic state capacity reached");
    this.topic = topic;
    this.name = "TopicStateCapacityError";
  }
}
function normalizeHistoryLimit(limit) {
  if (limit === undefined)
    return 50;
  return Number.isSafeInteger(limit) && limit > 0 ? limit : 50;
}

class subManager {
  ws;
  id;
  constructor(ws, nickname) {
    this.ws = ws;
    this.id = WSSMAN.register(ws, nickname);
  }
  subscribe(topic) {
    WSSMAN.subscribe(this.id, topic);
  }
  unsubscribe(topic) {
    WSSMAN.unsubscribe(this.id, topic);
  }
  cleanup() {
    WSSMAN.cleanup(this.id);
  }
  cleanupShared() {
    return WSSMAN.cleanupShared(this.id);
  }
  unregister() {
    WSSMAN.unregister(this.id);
  }
  setAdmin(topic) {
    WSSMAN.setAdmin(this.id, topic);
  }
  isAdmin(topic) {
    return WSSMAN.isAdmin(this.id, topic);
  }
  isSubscribed(topic) {
    return WSSMAN.isSubscribed(this.id, topic);
  }
  setTopicConfig(topic, config = {}) {
    WSSMAN.setTopicConfig(topic, config);
  }
  members(topic) {
    return WSSMAN.members(topic);
  }
  handleMembershipSnapshot(topic, tenantId) {
    return WSSMAN.handleMembershipSnapshot(this.id, topic, tenantId);
  }
  setSharedTopicConfig(tenantId, topic, config = {}) {
    WSSMAN.setSharedTopicConfig(tenantId, topic, config);
  }
  subscribeShared(tenantId, topic) {
    return WSSMAN.subscribeShared(this.id, tenantId, topic);
  }
  unsubscribeShared(tenantId, topic) {
    return WSSMAN.unsubscribeShared(this.id, tenantId, topic);
  }
  membersShared(tenantId, topic) {
    return WSSMAN.membersShared(tenantId, topic);
  }
  broadcastShared(tenantId, topics, frame, options) {
    return WSSMAN.broadcastShared(this.ws, tenantId, topics, frame, options);
  }
  broadcast(topics, data, options) {
    return WSSMAN.broadcastToTopics(this.ws, topics, data, options);
  }
}

class WssManager {
  connections = new Map;
  topicConfigs = new Map;
  topicRegistry = new Map;
  memberTopics = new Map;
  roomAdmins = new Map;
  historySaves = new Map;
  pendingHistorySaves = new Map;
  maxTopics;
  maxPendingHistorySaves;
  shared;
  sharedSubs = new Map;
  pendingTenantSubscriptions = new Map;
  sharedSockets = new Map;
  sharedLeases = new Map;
  pendingSharedSubscriptions = new Map;
  sharedTopicMetadata = new Map;
  leaseOperations = new Map;
  renewalRunning = false;
  renewalTimer;
  metricsSnapshot() {
    let queuedHistorySaves = 0;
    for (const count of this.pendingHistorySaves.values())
      queuedHistorySaves += count;
    return Object.freeze({ scope: "process", activeConnections: this.connections.size, rooms: this.topicRegistry.size, queuedHistorySaves });
  }
  configureSharedState(options) {
    if (!options)
      return;
    const leaseTtlMs = options.leaseTtlMs ?? 30000;
    const renewIntervalMs = options.renewIntervalMs ?? Math.floor(leaseTtlMs / 3);
    const reaperToleranceMs = options.presenceStore.reaperToleranceMs;
    const transportLimits = options.broadcastTransport.limits;
    if (!Number.isSafeInteger(reaperToleranceMs) || reaperToleranceMs <= 0 || !Number.isSafeInteger(transportLimits.maxEnvelopeBytes) || transportLimits.maxEnvelopeBytes <= 0 || transportLimits.maxEnvelopeBytes > 1048576 || !Number.isSafeInteger(transportLimits.duplicateWindowMs) || transportLimits.duplicateWindowMs <= 0 || transportLimits.duplicateWindowMs > 86400000 || !Number.isSafeInteger(transportLimits.maxRememberedMessageIds) || transportLimits.maxRememberedMessageIds <= 0 || transportLimits.maxRememberedMessageIds > 1e5 || !Number.isSafeInteger(leaseTtlMs) || leaseTtlMs <= 0 || leaseTtlMs > 59000 || leaseTtlMs > reaperToleranceMs || !Number.isSafeInteger(renewIntervalMs) || renewIntervalMs <= 0 || renewIntervalMs > 30000 || renewIntervalMs >= leaseTtlMs)
      throw new RangeError("Invalid shared WSS lease bounds");
    if (this.shared && this.sharedSockets.size)
      throw new Error("Cannot replace shared WSS state while sockets are subscribed");
    const instanceId = options.instanceId ?? this.shared?.instanceId ?? crypto.randomUUID();
    assertSharedName(instanceId, "instanceId");
    this.shared = { ...options, instanceId, leaseTtlMs, renewIntervalMs };
    if (this.renewalTimer)
      clearInterval(this.renewalTimer);
    this.renewalTimer = setInterval(() => void this.renewSharedLeases(), renewIntervalMs);
    this.renewalTimer.unref?.();
  }
  setSharedTopicConfig(tenantId, topic, config = {}) {
    assertSharedName(tenantId, "tenantId");
    assertSharedName(topic, "topic");
    const physical = sharedTopicKey(tenantId, topic);
    this.sharedTopicMetadata.set(physical, { tenantId, topic });
    this.setTopicConfig(physical, config);
  }
  async acquireTenant(tenantId) {
    const current = this.sharedSubs.get(tenantId);
    if (current) {
      current.refs++;
      return;
    }
    const pending = this.pendingTenantSubscriptions.get(tenantId);
    if (pending) {
      await pending;
      const acquired = this.sharedSubs.get(tenantId);
      if (!acquired)
        throw new Error("Shared WSS tenant subscription was not retained");
      acquired.refs++;
      return;
    }
    if (!this.shared)
      throw new Error("Shared WSS state is not configured");
    const operation = Promise.resolve().then(() => this.shared.broadcastTransport.subscribe(tenantId, (envelope) => this.receiveSharedEnvelope(tenantId, envelope))).catch(() => {
      throw this.sharedError("subscribe");
    }).then((close) => {
      this.sharedSubs.set(tenantId, { refs: 1, close });
    });
    this.pendingTenantSubscriptions.set(tenantId, operation);
    try {
      await operation;
    } finally {
      this.pendingTenantSubscriptions.delete(tenantId);
    }
  }
  async releaseTenant(tenantId) {
    const entry = this.sharedSubs.get(tenantId);
    if (!entry)
      return;
    entry.refs--;
    if (entry.refs > 0)
      return;
    this.sharedSubs.delete(tenantId);
    try {
      await entry.close();
    } catch {
      throw this.sharedError("unsubscribe");
    }
  }
  sharedError(operation) {
    const error = new SharedWssBackendError(operation);
    try {
      this.shared?.onError?.(error);
    } catch {}
    return error;
  }
  async withLeaseOperation(membership, operation) {
    const key = JSON.stringify([membership.tenantId, membership.roomId, membership.memberId, membership.instanceId]);
    const previous = this.leaseOperations.get(key) ?? Promise.resolve();
    const current = previous.then(operation, operation);
    const settled = current.then(() => {
      return;
    }, () => {
      return;
    });
    this.leaseOperations.set(key, settled);
    try {
      return await current;
    } finally {
      if (this.leaseOperations.get(key) === settled)
        this.leaseOperations.delete(key);
    }
  }
  async receiveSharedEnvelope(tenantId, envelope) {
    const state = this.shared;
    if (!state)
      return;
    let validated;
    try {
      validated = validateBroadcastEnvelope(envelope, { maxEnvelopeBytes: state.broadcastTransport.limits.maxEnvelopeBytes });
    } catch {
      return;
    }
    if (validated.tenantId !== tenantId || validated.sourceInstanceId === state.instanceId)
      return;
    const payload = validated.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      return;
    const value = payload;
    if (Reflect.ownKeys(value).length !== 2 || typeof value.topic !== "string" || !Object.hasOwn(value, "frame") || !this.sharedTopicIsConfigured(tenantId, value.topic))
      return;
    let encoded;
    try {
      encoded = typeof value.frame === "string" ? value.frame : JSON.stringify(value.frame);
    } catch {
      return;
    }
    if (encoded === undefined)
      return;
    const physical = sharedTopicKey(tenantId, value.topic);
    const size = new TextEncoder().encode(encoded).byteLength;
    if (this.isPayloadTooLarge(physical, size))
      return;
    for (const id of this.topicRegistry.get(physical) ?? []) {
      try {
        this.connections.get(id)?.send(encoded);
      } catch {}
    }
  }
  sharedTopicIsConfigured(tenantId, topic) {
    return this.topicConfigs.has(sharedTopicKey(tenantId, topic));
  }
  async handleMembershipSnapshot(id, topic, tenantId) {
    if (tenantId !== undefined && (typeof tenantId !== "string" || !tenantId || tenantId.length > 512))
      return false;
    const physical = typeof tenantId === "string" ? sharedTopicKey(tenantId, topic) : topic;
    const presence = this.getConfigForTopic(physical).presence;
    if (!presence || presence === true || presence.snapshot !== true)
      return false;
    const authorized = () => typeof tenantId === "string" ? [...this.sharedSockets.get(id)?.values() ?? []].some((entry) => entry.tenantId === tenantId && entry.topic === topic && this.isSubscribed(id, entry.physical)) : this.isSubscribed(id, topic) && !this.sharedTopicMetadata.has(topic);
    if (!authorized())
      return true;
    const members = typeof tenantId === "string" ? await this.sharedRoster(tenantId, topic) : this.members(topic);
    if (!authorized())
      return true;
    const frame = { type: "rossa:members:snapshot", topic, ...typeof tenantId === "string" ? { tenantId } : {}, members };
    this.connections.get(id)?.send(JSON.stringify(frame));
    return true;
  }
  async sharedRoster(tenantId, topic) {
    const roster = await this.membersShared(tenantId, topic);
    return roster.map((lease) => {
      const local = lease.instanceId === this.shared?.instanceId ? this.memberDetails(lease.id) : undefined;
      return local ? { ...local, instanceId: lease.instanceId } : { id: lease.id, nickname: "", instanceId: lease.instanceId };
    });
  }
  async emitSharedPresence(tenantId, topic, physical, type, member) {
    if (!this.shared || !this.presenceFor(physical)[type])
      return;
    const members = await this.sharedRoster(tenantId, topic);
    const frame = { type, topic, member, members };
    const encoded = JSON.stringify(frame);
    if (this.isPayloadTooLarge(physical, new TextEncoder().encode(encoded).byteLength))
      throw this.sharedError("presence");
    const envelope = {
      version: 1,
      messageId: crypto.randomUUID(),
      sourceInstanceId: this.shared.instanceId,
      tenantId,
      payload: { topic, frame }
    };
    if (new TextEncoder().encode(JSON.stringify(envelope)).byteLength > this.shared.broadcastTransport.limits.maxEnvelopeBytes)
      throw this.sharedError("presence");
    try {
      await this.shared.broadcastTransport.publish(envelope);
    } catch {
      throw this.sharedError("presence");
    }
    for (const id of this.topicRegistry.get(physical) ?? []) {
      try {
        this.connections.get(id)?.send(encoded);
      } catch {}
    }
  }
  subscribeShared(id, tenantId, topic) {
    const key = `${id}\x00${tenantId}\x00${topic}`;
    if (this.sharedLeases.has(key))
      return Promise.resolve();
    const pending = this.pendingSharedSubscriptions.get(key);
    if (pending)
      return pending;
    const operation = this.subscribeSharedOnce(id, tenantId, topic).finally(() => this.pendingSharedSubscriptions.delete(key));
    this.pendingSharedSubscriptions.set(key, operation);
    return operation;
  }
  async subscribeSharedOnce(id, tenantId, topic) {
    assertSharedName(tenantId, "tenantId");
    assertSharedName(topic, "topic");
    const state = this.shared;
    if (!state)
      throw new Error("Shared WSS state is not configured");
    const ws = this.connections.get(id);
    if (!ws)
      throw new Error("Connection not found");
    const physical = sharedTopicKey(tenantId, topic);
    const leaseKey = `${id}\x00${tenantId}\x00${topic}`;
    if (this.sharedLeases.has(leaseKey))
      return;
    try {
      await this.acquireTenant(tenantId);
    } catch (error) {
      ws.close(1011, "Shared state unavailable");
      throw error;
    }
    let localSubscribed = false;
    try {
      this.sharedTopicMetadata.set(physical, { tenantId, topic });
      this.setTopicConfigIfAbsent(physical);
      this.subscribe(id, physical);
      localSubscribed = true;
      await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.renewLease({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId, leaseTtlMs: state.leaseTtlMs })).then(() => {
        return;
      }).catch(() => {
        throw this.sharedError("subscribe");
      }));
      if (this.connections.get(id) !== ws) {
        await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.removeInstanceMembership({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId })).catch(() => {
          throw this.sharedError("unsubscribe");
        }));
        throw new Error("WebSocket closed during shared setup");
      }
      let perSocket = this.sharedSockets.get(id);
      if (!perSocket)
        this.sharedSockets.set(id, perSocket = new Map);
      perSocket.set(leaseKey, { tenantId, topic, physical });
      this.sharedLeases.set(leaseKey, { id, tenantId, topic });
      const member = this.memberDetails(id);
      if (member)
        await this.emitSharedPresence(tenantId, topic, physical, "join", { ...member, instanceId: state.instanceId });
    } catch (error) {
      this.sharedLeases.delete(leaseKey);
      this.sharedSockets.get(id)?.delete(leaseKey);
      if (this.sharedSockets.get(id)?.size === 0)
        this.sharedSockets.delete(id);
      await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.removeInstanceMembership({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId })).catch(() => {
        this.sharedError("unsubscribe");
      })).catch(() => {
        return;
      });
      if (localSubscribed)
        this.unsubscribe(id, physical);
      await this.releaseTenant(tenantId).catch(() => {
        return;
      });
      ws.close(1011, "Shared state unavailable");
      throw error;
    }
  }
  setTopicConfigIfAbsent(physical) {
    if (!this.topicConfigs.has(physical))
      this.setTopicConfig(physical, {});
  }
  async unsubscribeShared(id, tenantId, topic) {
    const state = this.shared;
    const leaseKey = `${id}\x00${tenantId}\x00${topic}`;
    const lease = this.sharedSockets.get(id)?.get(leaseKey);
    if (!lease)
      return;
    const departing = this.memberDetails(id);
    this.sharedSockets.get(id)?.delete(leaseKey);
    if (!this.sharedSockets.get(id)?.size)
      this.sharedSockets.delete(id);
    this.sharedLeases.delete(leaseKey);
    this.unsubscribe(id, lease.physical);
    try {
      if (state)
        await this.withLeaseOperation({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId }, () => Promise.resolve().then(() => state.presenceStore.removeInstanceMembership({ tenantId, roomId: topic, memberId: id, instanceId: state.instanceId })).catch(() => {
          throw this.sharedError("unsubscribe");
        }));
    } finally {
      await this.releaseTenant(tenantId);
    }
    if (state && departing)
      await this.emitSharedPresence(tenantId, topic, lease.physical, "leave", { ...departing, instanceId: state.instanceId });
  }
  async membersShared(tenantId, topic) {
    assertSharedName(tenantId, "tenantId");
    assertSharedName(topic, "topic");
    if (!this.shared)
      throw new Error("Shared WSS state is not configured");
    let members;
    try {
      members = await this.shared.presenceStore.listRoomMembers(tenantId, topic);
    } catch {
      throw this.sharedError("members");
    }
    return members.map((member) => ({ ...member, id: member.memberId }));
  }
  async broadcastShared(ws, tenantId, topics, frame, options = {}) {
    assertSharedName(tenantId, "tenantId");
    const state = this.shared;
    if (!state)
      throw new Error("Shared WSS state is not configured");
    const frameJson = typeof frame === "string" ? frame : JSON.stringify(frame);
    if (frameJson === undefined)
      throw new TypeError("Shared WSS frame must be JSON serializable");
    const payloadFrame = typeof frame === "string" ? frame : JSON.parse(frameJson);
    const envelope = { version: 1, messageId: crypto.randomUUID(), sourceInstanceId: state.instanceId, tenantId, payload: { topic: "", frame: payloadFrame } };
    const resultByTopic = new Map;
    const accepted = [];
    const uniqueTopics = [...new Set(topics)];
    for (const topic of uniqueTopics) {
      assertSharedName(topic, "topic");
      const physical = sharedTopicKey(tenantId, topic);
      const encoded = typeof frame === "string" ? frame : JSON.stringify(frame);
      if (encoded === undefined || this.isPayloadTooLarge(physical, new TextEncoder().encode(encoded).byteLength)) {
        resultByTopic.set(topic, { topic, status: "oversize" });
        continue;
      }
      const scoped = { ...envelope, payload: { topic, frame: payloadFrame } };
      if (new TextEncoder().encode(JSON.stringify(scoped)).byteLength > state.broadcastTransport.limits.maxEnvelopeBytes) {
        resultByTopic.set(topic, { topic, status: "oversize" });
        continue;
      }
      try {
        await state.broadcastTransport.publish(scoped);
      } catch {
        throw this.sharedError("broadcast");
      }
      accepted.push({ topic, physical, encoded });
    }
    for (const item of accepted) {
      const result = ws.publish(item.physical, item.encoded);
      resultByTopic.set(item.topic, { topic: item.topic, status: result === 0 ? "dropped" : result === -1 ? "backpressured" : "sent" });
    }
    if (options.includeSelf && accepted.length > 0) {
      try {
        ws.send(accepted[0].encoded);
      } catch {}
    }
    return { transport: "accepted", local: uniqueTopics.map((topic) => resultByTopic.get(topic)).filter(Boolean) };
  }
  async renewSharedLeases() {
    const state = this.shared;
    if (!state || this.renewalRunning)
      return;
    this.renewalRunning = true;
    try {
      for (const lease of this.sharedLeases.values()) {
        try {
          const membership = { tenantId: lease.tenantId, roomId: lease.topic, memberId: lease.id, instanceId: state.instanceId };
          await this.withLeaseOperation(membership, async () => {
            if (!this.sharedLeases.has(`${lease.id}\x00${lease.tenantId}\x00${lease.topic}`))
              return;
            try {
              await state.presenceStore.renewLease({ ...membership, leaseTtlMs: state.leaseTtlMs });
            } catch {
              throw new Error("renewal failed");
            }
          });
        } catch {
          this.sharedError("renew");
          this.connections.get(lease.id)?.close(1011, "Shared presence unavailable");
          this.unsubscribeShared(lease.id, lease.tenantId, lease.topic).catch(() => {
            return;
          });
        }
      }
    } finally {
      this.renewalRunning = false;
    }
  }
  defaultTopicConfig = {
    maxClients: Infinity,
    maxPayloadSize: 65536
  };
  configureResourceLimits(limits) {
    for (const [name, value] of Object.entries(limits)) {
      if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0)) {
        throw new RangeError(`${name} must be a positive safe integer`);
      }
    }
    this.maxTopics = limits.maxTopics;
    this.maxPendingHistorySaves = limits.maxPendingHistorySaves;
  }
  hasTopicState(topic) {
    return this.topicConfigs.has(topic) || this.topicRegistry.has(topic) || this.roomAdmins.has(topic);
  }
  assertTopicCapacity(topic) {
    if (this.hasTopicState(topic) || this.maxTopics === undefined)
      return;
    const topicNames = new Set([
      ...this.topicConfigs.keys(),
      ...this.topicRegistry.keys(),
      ...this.roomAdmins.keys()
    ]);
    if (topicNames.size >= this.maxTopics)
      throw new TopicStateCapacityError(topic);
  }
  findTopicStateCapacity(topics) {
    if (this.maxTopics === undefined)
      return null;
    const topicNames = new Set([
      ...this.topicConfigs.keys(),
      ...this.topicRegistry.keys(),
      ...this.roomAdmins.keys()
    ]);
    for (const topic of new Set(topics)) {
      if (topicNames.has(topic))
        continue;
      if (topicNames.size >= this.maxTopics)
        return topic;
      topicNames.add(topic);
    }
    return null;
  }
  register(ws, nickname) {
    const id = crypto.randomUUID();
    ws.data = { ...ws.data, id, nickname };
    this.connections.set(id, ws);
    return id;
  }
  members(topic) {
    const memberIds = this.topicRegistry.get(topic) || new Set;
    const members = [];
    for (const id of memberIds) {
      const member = this.memberDetails(id);
      if (member)
        members.push(member);
    }
    return members;
  }
  getMemberDetails(topic) {
    return this.members(topic);
  }
  memberDetails(id) {
    const ws = this.connections.get(id);
    if (!ws)
      return;
    const data = ws.data ?? {};
    const identity = resolveSocketIdentity(data.contextData, data);
    const nickname = String(data.nickname ?? identity?.nickname ?? "");
    const userId = typeof identity?.id === "string" ? identity.id : undefined;
    return userId === undefined ? { id, nickname } : { id, nickname, userId };
  }
  getUserTopics(id) {
    return Array.from(this.memberTopics.get(id) || []);
  }
  get(topic) {
    return this.members(topic);
  }
  unregister(id) {
    this.cleanup(id);
  }
  subscribe(id, topic) {
    const ws = this.connections.get(id);
    if (!ws)
      throw new Error("Connection not found");
    if (this.isSubscribed(id, topic))
      return;
    const config = this.getConfigForTopic(topic);
    const members = this.topicRegistry.get(topic) ?? new Set;
    this.assertTopicCapacity(topic);
    if (members.size >= (config.maxClients ?? Infinity)) {
      throw new TopicCapacityError(topic);
    }
    if (!ws.subscribe(topic))
      throw new Error("WebSocket is closed");
    this.topicRegistry.set(topic, members);
    members.add(id);
    if (!this.memberTopics.has(id))
      this.memberTopics.set(id, new Set);
    this.memberTopics.get(id).add(topic);
    const member = this.memberDetails(id);
    if (member)
      this.emitPresence(id, topic, "join", member);
    this.scheduleHistoryReplay(id, topic, config.history);
  }
  isSubscribed(id, topic) {
    return this.memberTopics.get(id)?.has(topic) ?? false;
  }
  unsubscribe(id, topic) {
    const ws = this.connections.get(id);
    const members = this.topicRegistry.get(topic);
    const wasSubscribed = members?.has(id) ?? false;
    const departingMember = wasSubscribed ? this.memberDetails(id) : undefined;
    if (ws)
      ws.unsubscribe(topic);
    if (members) {
      members.delete(id);
      if (members.size === 0) {
        this.topicRegistry.delete(topic);
        this.roomAdmins.delete(topic);
      }
    }
    const admins = this.roomAdmins.get(topic);
    admins?.delete(id);
    if (admins?.size === 0)
      this.roomAdmins.delete(topic);
    this.topicRegistry.get(topic)?.delete(id);
    if (this.topicRegistry.get(topic)?.size === 0)
      this.topicRegistry.delete(topic);
    this.memberTopics.get(id)?.delete(topic);
    if (this.memberTopics.get(id)?.size === 0)
      this.memberTopics.delete(id);
    if (departingMember) {
      this.emitPresence(id, topic, "leave", departingMember);
    }
  }
  setAdmin(id, topic) {
    this.assertTopicCapacity(topic);
    if (!this.roomAdmins.has(topic))
      this.roomAdmins.set(topic, new Set);
    this.roomAdmins.get(topic).add(id);
  }
  isAdmin(id, topic) {
    return this.roomAdmins.get(topic)?.has(id) ?? false;
  }
  isPayloadTooLarge(topic, byteLength) {
    const config = this.getConfigForTopic(topic);
    return byteLength > (config.maxPayloadSize ?? 65536);
  }
  isTopicFull(topic) {
    const config = this.getConfigForTopic(topic);
    const members = this.topicRegistry.get(topic)?.size ?? 0;
    return members >= (config.maxClients ?? Infinity);
  }
  findFullTopic(topics) {
    for (const topic of new Set(topics)) {
      if (this.isTopicFull(topic))
        return topic;
    }
    return null;
  }
  getConfigForTopic(topic) {
    if (this.topicConfigs.has(topic)) {
      return this.topicConfigs.get(topic);
    }
    return this.defaultTopicConfig;
  }
  setTopicConfig(topic, config = {}) {
    this.assertTopicCapacity(topic);
    this.topicConfigs.set(topic, config);
  }
  presenceFor(topic) {
    const presence = this.getConfigForTopic(topic).presence;
    if (!presence)
      return { join: false, leave: false };
    if (presence === true)
      return { join: true, leave: true };
    return {
      join: presence.join !== false,
      leave: presence.leave !== false
    };
  }
  emitPresence(id, topic, type, member) {
    if (this.sharedTopicMetadata.has(topic))
      return;
    if (!this.presenceFor(topic)[type])
      return;
    const metadata = this.sharedTopicMetadata.get(topic);
    const members = this.members(topic).map((member) => metadata && this.shared ? { ...member, instanceId: this.shared.instanceId } : member);
    if (type === "leave" && members.length === 0)
      return;
    const publicTopic = metadata?.topic ?? topic;
    const sharedMember = metadata && this.shared ? { ...member, instanceId: this.shared.instanceId } : member;
    const frame = { type, topic: publicTopic, member: sharedMember, members };
    const payload = JSON.stringify(frame);
    const publisherId = type === "join" ? id : members[0]?.id;
    const publisher = publisherId ? this.connections.get(publisherId) : undefined;
    if (!publisher)
      return;
    try {
      publisher.publish(topic, payload);
    } catch {
      return;
    }
    try {
      publisher.send(payload);
    } catch {}
  }
  scheduleHistoryReplay(id, topic, history) {
    if (!history || history.replay === false)
      return;
    this.replayHistory(id, topic, history);
  }
  async replayHistory(id, topic, history) {
    const ws = this.connections.get(id);
    if (!ws)
      return;
    const pending = this.historySaves.get(topic);
    if (pending)
      await pending;
    if (!this.isSubscribed(id, topic))
      return;
    let frames;
    try {
      frames = await history.store.recent(topic, normalizeHistoryLimit(history.limit));
    } catch {
      console.warn("[rossa] Topic history replay failed.");
      return;
    }
    for (const frame of frames) {
      let payload;
      try {
        payload = typeof frame === "string" ? frame : JSON.stringify(frame);
      } catch {
        console.warn("[rossa] Topic history replay frame failed.");
        continue;
      }
      if (payload === undefined)
        continue;
      try {
        ws.send(payload);
      } catch {
        return;
      }
    }
  }
  persistHistoryFrame(topic, frame) {
    const history = this.getConfigForTopic(topic).history;
    if (!history)
      return;
    if (history.persist) {
      let shouldPersist = false;
      try {
        shouldPersist = history.persist(frame);
      } catch {
        shouldPersist = false;
      }
      if (!shouldPersist)
        return;
    }
    const pendingCount = this.pendingHistorySaves.get(topic) ?? 0;
    if (this.maxPendingHistorySaves !== undefined && pendingCount >= this.maxPendingHistorySaves)
      return;
    this.pendingHistorySaves.set(topic, pendingCount + 1);
    const previous = this.historySaves.get(topic) ?? Promise.resolve();
    const next = previous.then(() => {
      try {
        return Promise.resolve(history.store.save(topic, frame));
      } catch {
        console.warn("[rossa] Topic history save failed.");
        return;
      }
    }, () => {
      return;
    });
    const settled = next.then(() => {
      return;
    }, () => {
      console.warn("[rossa] Topic history save failed.");
    });
    this.historySaves.set(topic, settled);
    settled.then(() => {
      const remaining = (this.pendingHistorySaves.get(topic) ?? 1) - 1;
      if (remaining > 0)
        this.pendingHistorySaves.set(topic, remaining);
      else
        this.pendingHistorySaves.delete(topic);
      if (this.historySaves.get(topic) === settled)
        this.historySaves.delete(topic);
    });
  }
  broadcastToTopics(ws, topics, data, options = {}) {
    const payload = typeof data === "string" ? data : JSON.stringify(data);
    if (payload === undefined)
      return [];
    const payloadSize = new TextEncoder().encode(payload).byteLength;
    const uniqueTopics = [...new Set(topics)];
    const results = [];
    if (options.includeSelf) {
      const deliverable = uniqueTopics.some((topic) => !this.isPayloadTooLarge(topic, payloadSize));
      const readyState = ws.readyState;
      if (deliverable && (readyState === undefined || readyState === 1)) {
        try {
          ws.send(payload);
        } catch {}
      }
    }
    for (const topic of uniqueTopics) {
      if (this.isPayloadTooLarge(topic, payloadSize)) {
        results.push({ topic, status: "oversize" });
        continue;
      }
      const result = ws.publish(topic, payload);
      results.push({
        topic,
        status: result === 0 ? "dropped" : result === -1 ? "backpressured" : "sent"
      });
      this.persistHistoryFrame(topic, data);
    }
    return results;
  }
  cleanup(id) {
    const topics = this.getUserTopics(id);
    for (const topic of topics)
      this.unsubscribe(id, topic);
    for (const [topic, admins] of this.roomAdmins) {
      admins.delete(id);
      if (admins.size === 0)
        this.roomAdmins.delete(topic);
    }
    this.connections.delete(id);
  }
  async cleanupShared(id) {
    const pendingPrefix = `${id}\x00`;
    const pending = [...this.pendingSharedSubscriptions].filter(([key]) => key.startsWith(pendingPrefix)).map(([, operation]) => operation.catch(() => {
      return;
    }));
    if (pending.length)
      await Promise.all(pending);
    const leases = [...this.sharedSockets.get(id)?.values() ?? []];
    let failure;
    for (const lease of leases) {
      try {
        await this.unsubscribeShared(id, lease.tenantId, lease.topic);
      } catch (error) {
        failure ??= error;
      }
    }
    this.cleanup(id);
    if (failure)
      throw failure;
  }
}
var WSSMAN = new WssManager;

// src/wss/config.wss.ts
var DEFAULT_TOPIC_HISTORY_LIMIT = 50;
var deprecatedCloseWarnings = new WeakSet;
function warnDeprecatedClose(handler) {
  if (deprecatedCloseWarnings.has(handler))
    return;
  deprecatedCloseWarnings.add(handler);
  console.warn("[rossa] Websocket.close() is deprecated; override onClose(code, reason) instead.");
}
function createSocketConfig(messageRateLimit) {
  if (messageRateLimit && (!Number.isSafeInteger(messageRateLimit.max) || messageRateLimit.max < 1 || !Number.isFinite(messageRateLimit.windowMs) || messageRateLimit.windowMs <= 0)) {
    throw new RangeError("Invalid WebSocket message rate limit");
  }
  const counters = new WeakMap;
  const canReceiveMessage = (ws) => {
    if (!messageRateLimit)
      return true;
    const now = Date.now();
    const current = counters.get(ws);
    if (!current || now >= current.resetAt) {
      counters.set(ws, { count: 1, resetAt: now + messageRateLimit.windowMs });
      return true;
    }
    if (current.count >= messageRateLimit.max)
      return false;
    current.count += 1;
    return true;
  };
  return {
    open: async (ws) => {
      const { instance, contextData } = ws.data;
      instance.ws = ws;
      instance.contextData = contextData ?? {};
      instance.user = resolveSocketIdentity(instance.contextData, ws.data);
      instance.manager = new subManager(ws, socketIdentityNickname(instance.user));
      try {
        await instance.open();
      } catch (error) {
        await instance.manager.cleanupShared();
        if (error instanceof TopicCapacityError || error instanceof TopicStateCapacityError) {
          ws.close(1008, error.message);
          return;
        }
        throw error;
      }
    },
    message: async (ws, message) => {
      if (!canReceiveMessage(ws)) {
        ws.close(1008, "Message rate limit exceeded");
        return;
      }
      const { instance } = ws.data;
      const parsed = autoParse(message);
      if (parsed.json?.type === "rossa:members:request" && parsed.topic && await instance.manager.handleMembershipSnapshot(parsed.topic, parsed.json.tenantId))
        return;
      await instance.message(parsed);
    },
    drain: async (ws) => {
      const { instance } = ws.data;
      await instance.drain();
    },
    close: async (ws, code, reason) => {
      const { instance } = ws.data;
      try {
        await instance.onClose(code, reason);
        if (instance.onClose === Websocket.prototype.onClose && instance.close !== Websocket.prototype.close) {
          warnDeprecatedClose(instance.close);
          await instance.close(code, reason);
        }
      } finally {
        await instance.manager.cleanupShared();
      }
    }
  };
}
var socketConfig = createSocketConfig();
function autoParse(message) {
  let str = typeof message === "string" ? message : message.toString();
  let json = {};
  let topic = undefined;
  try {
    const { topic: _topic, ..._json } = JSON.parse(str);
    json = _json;
    topic = typeof _topic === "string" && _topic.length > 0 ? _topic : undefined;
    str = "";
  } catch {}
  return {
    text: str,
    json,
    topic
  };
}

// src/plugins/plugin.main.ts
var serviceTokenBrand = Symbol("rossa.service-token");
function createServiceToken(description) {
  if (typeof description !== "string" || description.trim().length === 0) {
    throw new TypeError("A service token description must be a non-empty string");
  }
  return Object.freeze({ description, [serviceTokenBrand]: true });
}
function createPlugin(initialize, config) {
  if (typeof initialize !== "function") {
    throw new TypeError("A plugin must provide an initialize function");
  }
  const { id, dependencies } = config;
  const metadata = dependencies === undefined ? { id } : { id, dependencies: Object.freeze([...dependencies]) };
  return (...[options]) => Object.freeze({
    ...metadata,
    initialize: (context) => initialize(context, options)
  });
}

class PluginStartupError extends Error {
  cause;
  cleanupErrors;
  constructor(cause, cleanupErrors = []) {
    super("Rossa plugin startup failed", { cause });
    this.cause = cause;
    this.name = "PluginStartupError";
    this.cleanupErrors = Object.freeze([...cleanupErrors]);
  }
}

class PluginCleanupError extends Error {
  errors;
  constructor(errors) {
    super(`${errors.length} Rossa plugin disposer${errors.length === 1 ? "" : "s"} failed`);
    this.name = "PluginCleanupError";
    this.errors = Object.freeze([...errors]);
  }
}

class PluginManager {
  plugins = [];
  states = new Map;
  services = new Map;
  serviceOwners = new Map;
  disposers = [];
  cleanupPromise;
  get size() {
    return this.plugins.length;
  }
  register(...plugins) {
    const ids = new Set(this.plugins.map((plugin) => plugin.id));
    for (const plugin of plugins) {
      if (!plugin || typeof plugin !== "object" || typeof plugin.initialize !== "function") {
        throw new TypeError("A plugin must provide an initialize function");
      }
      if (typeof plugin.id !== "string" || plugin.id.length === 0) {
        throw new TypeError("A plugin id must be a non-empty string");
      }
      if (ids.has(plugin.id)) {
        throw new Error(`Duplicate Rossa plugin id: ${plugin.id}`);
      }
      ids.add(plugin.id);
    }
    this.plugins.push(...plugins);
    for (const plugin of plugins)
      this.states.set(plugin, "registered");
  }
  diagnostics() {
    return Object.freeze(this.plugins.map((plugin) => Object.freeze({
      id: safeDiagnosticId(plugin.id) ?? "<redacted>",
      dependencies: Object.freeze((plugin.dependencies ?? []).map((id) => safeDiagnosticId(id)).filter((id) => id !== undefined)),
      state: this.states.get(plugin) ?? "registered"
    })));
  }
  order() {
    const ids = new Set(this.plugins.map(({ id }) => id));
    const dependencies = new Map;
    for (const plugin of this.plugins) {
      const deps = [...plugin.dependencies ?? []];
      if (new Set(deps).size !== deps.length)
        throw new Error(`Plugin ${plugin.id} has duplicate dependencies`);
      for (const dep of deps) {
        if (dep === plugin.id)
          throw new Error(`Plugin ${plugin.id} cannot depend on itself`);
        if (!ids.has(dep))
          throw new Error(`Plugin ${plugin.id} depends on missing plugin ${dep}`);
      }
      dependencies.set(plugin, deps);
    }
    const pending = [...this.plugins];
    const ordered = [];
    const complete = new Set;
    while (pending.length) {
      const index = pending.findIndex((plugin) => dependencies.get(plugin).every((id) => complete.has(id)));
      if (index < 0)
        throw new Error("Rossa plugin dependency cycle detected");
      const [plugin] = pending.splice(index, 1);
      ordered.push(plugin);
      complete.add(plugin.id);
    }
    return ordered;
  }
  async initialize(ordered, contributions) {
    const byId = new Map(ordered.map((plugin) => [plugin.id, plugin]));
    for (const plugin of ordered) {
      this.states.set(plugin, "starting");
      const visibleProviders = new Set([plugin.id]);
      const includeDependencies = (id) => {
        const dependency = byId.get(id);
        if (!dependency)
          return;
        for (const dependencyId of dependency.dependencies ?? []) {
          if (visibleProviders.has(dependencyId))
            continue;
          visibleProviders.add(dependencyId);
          includeDependencies(dependencyId);
        }
      };
      includeDependencies(plugin.id);
      const context = Object.freeze({
        ...contributions,
        provide: (token, service) => {
          if (this.services.has(token)) {
            throw new Error(`Service already provided: ${token.description}`);
          }
          this.services.set(token, service);
          this.serviceOwners.set(token, plugin.id);
        },
        require: (token) => {
          if (!this.services.has(token)) {
            throw new Error(`Required service is not available: ${token.description}`);
          }
          const owner = this.serviceOwners.get(token);
          if (owner && !visibleProviders.has(owner)) {
            throw new Error(`Service ${token.description} is provided by ${owner}, which is not a declared dependency of ${plugin.id}`);
          }
          return this.services.get(token);
        }
      });
      try {
        const disposer = await plugin.initialize(context);
        if (disposer !== undefined && typeof disposer !== "function") {
          throw new TypeError(`Plugin ${plugin.id} initializer must return a disposer function or void`);
        }
        if (disposer)
          this.disposers.push({ plugin, dispose: disposer });
        this.states.set(plugin, "ready");
      } catch (error) {
        this.states.set(plugin, "failed");
        throw error;
      }
    }
  }
  cleanup() {
    if (this.cleanupPromise)
      return this.cleanupPromise;
    const disposers = this.disposers.splice(0).reverse();
    this.cleanupPromise = (async () => {
      const errors = [];
      for (const entry of disposers) {
        try {
          await entry.dispose();
          this.states.set(entry.plugin, "disposed");
        } catch (error) {
          this.states.set(entry.plugin, "failed");
          errors.push(error);
        }
      }
      for (const plugin of this.plugins) {
        if (this.states.get(plugin) === "ready")
          this.states.set(plugin, "disposed");
      }
      this.services.clear();
      this.serviceOwners.clear();
      if (errors.length)
        throw new PluginCleanupError(errors);
    })();
    return this.cleanupPromise;
  }
}

// src/core/rossa.core.ts
function asResponse(value) {
  if (value instanceof Response)
    return value;
  console.error("[rossa] Guard factory not invoked? Expected a Response but got:", value);
  return new Response("Internal Server Error: guard factory not invoked", {
    status: 500
  });
}
function cancelledResponse() {
  return new Response(null, { status: 499, headers: { "cache-control": "no-store" } });
}
function recordHttpResponse(runtime, correlationId, started, response, routeId, forced) {
  if (!runtime || correlationId === undefined)
    return response;
  const status = response.status;
  const outcome = forced ?? (status === 499 ? "cancelled" : status === 404 ? "unmatched_route" : status >= 500 ? "error" : status === 401 || status === 403 || status === 429 || status === 503 ? "short_circuit" : status >= 400 ? "malformed_input" : "success");
  emitHttpOutcome(runtime, correlationId, routeId, status, Math.max(0, performance.now() - started), outcome);
  return response;
}
function createGuardStage(ctx, guards, terminal) {
  const state = { index: 0 };
  const next = () => {
    if (state.index >= guards.length)
      return terminal();
    return guards[state.index++](ctx, next);
  };
  return next;
}

class Rossa extends RouterManager {
  lifecycle = new ManagedLifecycle;
  options;
  fileDetector;
  clientRoot;
  methodNotAllowed;
  trustProxy;
  observabilityRuntime;
  plugins = new PluginManager;
  pluginStartAttempted = false;
  constructor(options = {}) {
    super(options.basePath || "");
    this.methodNotAllowed = options.methodNotAllowed === true;
    if (options.trustProxy && (typeof options.trustProxy.trust !== "function" || !Number.isSafeInteger(options.trustProxy.maxHops) || options.trustProxy.maxHops < 1)) {
      throw new RangeError("trustProxy requires a trust predicate and a positive safe integer maxHops");
    }
    this.trustProxy = options.trustProxy && { ...options.trustProxy };
    this.options = {
      basePath: options.basePath || "",
      clientPath: options.clientPath || "./client",
      dirPath: options.dirPath || "./src",
      logError: Boolean(options.logError),
      Encoding: options.Encoding || "br"
    };
    this.clientRoot = this.getClientRoot;
    this.observabilityRuntime = createObservabilityRuntime(options.observability);
    this.fileServer = new StaticFileServer(this.clientRoot, options.fileExtensions || []);
  }
  getMcpObservabilityRuntime() {
    return this.observabilityRuntime;
  }
  getDiagnostics() {
    return createDiagnosticsSnapshot(this.getDiagnosticsRoutes(), this.getDiagnosticsGlobalGuards(), this.plugins.diagnostics());
  }
  getMetrics() {
    const metrics = this.observabilityRuntime?.metrics;
    return metrics ? Object.freeze({
      app: metrics.snapshot(),
      wss: WSSMAN.metricsSnapshot()
    }) : undefined;
  }
  observeDatabase(operation, run) {
    const metrics = this.observabilityRuntime?.metrics;
    return metrics ? observeDatabase(metrics, operation, run) : Promise.resolve().then(run);
  }
  usePlugin(...plugins) {
    if (this.pluginStartAttempted || this.lifecycle.state !== "starting") {
      throw new Error("Rossa plugins must be registered before the app starts");
    }
    this.plugins.register(...plugins);
    return this;
  }
  async start(server = {}, wss = {}) {
    if (this.plugins.size === 0) {
      return this.serve(server, wss);
    }
    if (this.pluginStartAttempted) {
      throw new Error("A plugin-backed Rossa app can only be started once");
    }
    this.pluginStartAttempted = true;
    try {
      const ordered = this.plugins.order();
      await this.plugins.initialize(ordered, {
        registerController: (...controllers) => this.register(...controllers),
        useGuard: (...guards) => this.use(...guards),
        registerMCP: (...controllers) => this.registerMCP(...controllers)
      });
      if (this.lifecycle.state !== "starting") {
        throw new Error("Rossa lifecycle was shut down during plugin startup; refusing to bind");
      }
      this.lifecycle.setShutdownCleanup(() => this.plugins.cleanup());
      return this.serveInternal(server, wss);
    } catch (cause) {
      await this.lifecycle.waitForStartupStop();
      const cleanupErrors = [];
      try {
        await this.plugins.cleanup();
      } catch (error) {
        cleanupErrors.push(...error instanceof Error && error.name === "PluginCleanupError" && "errors" in error ? error.errors : [error]);
      }
      throw new PluginStartupError(cause, cleanupErrors);
    }
  }
  get getClientRoot() {
    let resolvedAssetDiskRoot;
    if (isAbsolute2(this.options.clientPath)) {
      resolvedAssetDiskRoot = this.options.clientPath;
    } else {
      const absoluteDirAnchor = isAbsolute2(this.options.dirPath) ? this.options.dirPath : join(process.cwd(), this.options.dirPath);
      const projectRootDirectory = dirname(absoluteDirAnchor);
      resolvedAssetDiskRoot = join(projectRootDirectory, this.options.clientPath);
    }
    return resolvedAssetDiskRoot;
  }
  async pipeline(ctx, onWssUpgrade) {
    try {
      if (ctx.req.request.signal.aborted)
        return cancelledResponse();
      if (this.globalGuards.length === 0) {
        const result = this.processRouter(ctx, onWssUpgrade);
        const response = result instanceof Response ? result : asResponse(await result);
        return ctx.synthesizedHead ? this.withoutHeadBody(response) : response;
      }
      const nextGlobal = createGuardStage(ctx, this.globalGuards, () => this.processRouter(ctx, onWssUpgrade));
      const response = asResponse(await nextGlobal());
      return ctx.synthesizedHead ? this.withoutHeadBody(response) : response;
    } catch (error) {
      const signal = ctx.req.request.signal;
      if (signal.aborted && (error === signal.reason || error?.name === "AbortError")) {
        return cancelledResponse();
      }
      const response = this.errorHandler(ctx.res, error);
      return ctx.synthesizedHead ? this.withoutHeadBody(response) : response;
    }
  }
  withoutHeadBody(response) {
    if (response.body) {
      try {
        response.body.cancel().catch(() => {});
      } catch {}
    }
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    });
  }
  processRouter(ctx, onWssUpgrade) {
    const method = ctx.req.method;
    const currentPathname = ctx.req.routePath;
    if (ctx.req.isWSS) {
      return this.processWSS(ctx, currentPathname, onWssUpgrade);
    }
    const _method = ctx.req.isEventStream ? "EVENT" : method;
    let dispatchMethod = _method;
    let selected = this.match(_method, currentPathname);
    let synthesizedHead = false;
    let fallbackSelected = false;
    if (_method === "HEAD" && !selected.handler) {
      const getRoute = this.match("GET", currentPathname);
      if (getRoute.handler && getRoute.headFallback) {
        selected = getRoute;
        dispatchMethod = "GET";
        synthesizedHead = true;
      }
    }
    let handler = selected.handler;
    let {
      guards = [],
      params,
      methodKeys = [],
      controller,
      operation
    } = selected;
    if (!handler) {
      const fallback = _method === "GET" || _method === "HEAD" ? this.getFallback(currentPathname) : undefined;
      const pathPolicy = _method !== "EVENT" && (this.methodNotAllowed || fallback !== undefined) ? this.inspectHttpPath(currentPathname) : undefined;
      if (!pathPolicy && fallback) {
        let fallbackMethod = _method;
        let fallbackSynthesizedHead = false;
        let fallbackEntry = fallback.methods[_method];
        if (_method === "HEAD" && !fallbackEntry && fallback.methods.GET) {
          fallbackMethod = "GET";
          fallbackEntry = fallback.methods.GET;
          fallbackSynthesizedHead = true;
        }
        if (fallbackEntry) {
          guards = fallbackEntry.guards;
          handler = fallbackEntry.handler;
          params = {};
          methodKeys = fallback.methodKeys;
          controller = fallback.controller;
          dispatchMethod = fallbackMethod;
          synthesizedHead = fallbackSynthesizedHead;
          fallbackSelected = true;
        }
      }
      if (!handler) {
        if (this.methodNotAllowed && pathPolicy && _method !== "EVENT") {
          return ctx.res.header({ Allow: pathPolicy.methods.join(", ") }).null(405);
        }
        return ctx.res.null(404);
      }
    }
    if (this.observabilityRuntime) {
      ctx.observabilityRouteId = fallbackSelected ? "<fallback>" : this.httpRoutes.find((entry) => entry.controller === controller && entry.methodKeys.includes(dispatchMethod) && entry.regex.test(currentPathname))?.path ?? "<matched>";
    }
    ctx.params = params;
    ctx.method = _method;
    ctx.methods = [...methodKeys];
    if (dispatchMethod === "GET" && synthesizedHead && !ctx.methods.includes("HEAD"))
      ctx.methods.push("HEAD");
    ctx.synthesizedHead = synthesizedHead;
    if (guards.length === 0 && !operation && dispatchMethod !== "EVENT" && controller?.prototype instanceof Methods) {
      return handler(ctx);
    }
    const capturedParams = Object.freeze({ ...params });
    const operationBinding = operation ? this.getOperationBinding(operation.operationId) : undefined;
    let preparation;
    const terminal = operationBinding ? async () => {
      preparation ??= prepareOperationInput(ctx, operationBinding.runtime, capturedParams, operationBinding.paramNames);
      const input = await preparation;
      if (input instanceof Response)
        return input;
      return await withOperationInput(ctx, operationBinding.spec, input, () => handler(ctx));
    } : () => handler(ctx);
    return createGuardStage(ctx, guards, terminal)();
  }
  async processWSS(ctx, _path, onUpgrade) {
    const { instance, guards = [], params = {} } = this.matchWSS(_path) || {};
    if (!instance)
      return ctx.res.error(404, "WebSocket Route Not Found.");
    ctx.params = params;
    let localIndex = 0;
    const runLocalPipeline = async () => {
      if (localIndex >= guards.length) {
        const _CLASS = new instance;
        _CLASS.contextData = ctx.data ?? {};
        const declaredTopics = _CLASS.capacityTopics(ctx);
        const fullTopic = WSSMAN.findFullTopic(declaredTopics);
        const topicStateCapacity = WSSMAN.findTopicStateCapacity(declaredTopics);
        if (fullTopic) {
          return ctx.res.error(503, `WebSocket topic capacity reached: ${fullTopic}`);
        }
        if (topicStateCapacity) {
          return ctx.res.error(503, `WebSocket topic state capacity reached: ${topicStateCapacity}`);
        }
        if (ctx.req.server && !this.lifecycle.acceptsWork()) {
          return ctx.res.error(503, "Service Unavailable");
        }
        const data = {
          instance: _CLASS,
          contextData: ctx.data
        };
        onUpgrade?.(undefined, data);
        const upgradeSuccess = ctx.req.server?.upgrade(ctx.req.request, {
          data
        });
        onUpgrade?.(Boolean(upgradeSuccess), data);
        if (upgradeSuccess)
          return ctx.res.null(200);
        return ctx.res.error(500, "WebSocket Upgrade Failed");
      }
      const nextLocalWrapper = guards[localIndex++];
      return await nextLocalWrapper(ctx, runLocalPipeline);
    };
    return await runLocalPipeline();
  }
  boundFileDetector(server) {
    const method = server.isFile;
    const cached = this.fileDetector;
    if (cached?.server === server && cached.method === method)
      return cached.bound;
    const bound = method.bind(server);
    this.fileDetector = { server, method, bound };
    return bound;
  }
  async test(req2, encoding, testOptions) {
    const fileServer = this.fileServer;
    const NC = new ctx(new res({ encoding: encoding ?? this.options.Encoding }, new req(req2, undefined, this.boundFileDetector(fileServer), testOptions?.peerIP ?? null, this.trustProxy), fileServer));
    NC.clientDirectory = this.clientRoot;
    return await this.pipeline(NC);
  }
  serve(server = {}, wss = {}) {
    if (this.plugins.size > 0) {
      throw new Error("This Rossa app has plugins; use await app.start(...) instead of app.serve(...)");
    }
    return this.serveInternal(server, wss);
  }
  serveInternal(server = {}, wss = {}) {
    if (this.lifecycle.state === "ready" || this.lifecycle.state === "draining") {
      throw new Error("A Rossa managed server is already running");
    }
    const { fn, port, maxConcurrentRequests, ..._server } = server;
    const {
      messageRateLimit,
      maxConnections,
      maxTopics,
      maxPendingHistorySaves,
      sharedState,
      ...websocketOptions
    } = wss;
    if (maxConcurrentRequests !== undefined && (!Number.isSafeInteger(maxConcurrentRequests) || maxConcurrentRequests <= 0)) {
      throw new RangeError("maxConcurrentRequests must be a positive safe integer");
    }
    if (maxConnections !== undefined && (!Number.isSafeInteger(maxConnections) || maxConnections <= 0)) {
      throw new RangeError("maxConnections must be a positive safe integer");
    }
    const resourceLimits = {
      ...maxTopics === undefined ? {} : { maxTopics },
      ...maxPendingHistorySaves === undefined ? {} : { maxPendingHistorySaves }
    };
    for (const [name, limit] of Object.entries(resourceLimits)) {
      if (limit !== undefined && (!Number.isSafeInteger(limit) || limit <= 0)) {
        throw new RangeError(`${name} must be a positive safe integer`);
      }
    }
    const ffn = fn;
    const _port = port ?? 3000;
    let SV;
    let activeRequests = 0;
    let activeConnections = 0;
    try {
      WSSMAN.configureSharedState(sharedState);
      const socketHandler = createSocketConfig(messageRateLimit);
      const trackedSockets = new WeakMap;
      SV = Bun.serve({
        ..._server,
        port: _port,
        fetch: async (request, server) => {
          const observability = this.observabilityRuntime;
          const started = observability ? performance.now() : 0;
          const correlationId = observability ? resolveCorrelationId(request, observability) : undefined;
          if (!this.lifecycle.acceptsWork()) {
            return recordHttpResponse(observability, correlationId, started, new Response("Service Unavailable", { status: 503 }), "<admission>", "admission_rejected");
          }
          if (maxConcurrentRequests !== undefined && activeRequests >= maxConcurrentRequests) {
            return recordHttpResponse(observability, correlationId, started, new Response("Service Unavailable", { status: 503 }), "<admission>", "admission_rejected");
          }
          const fileServer = this.fileServer;
          const _ctx = new ctx(new res({ encoding: this.options.Encoding }, new req(request, server, this.boundFileDetector(fileServer), undefined, this.trustProxy), fileServer, server));
          _ctx.clientDirectory = this.clientRoot;
          if (observability && correlationId !== undefined) {
            _ctx.correlationId = correlationId;
            _ctx.traceContext = trustedTraceContext(request, observability);
          }
          if (maxConcurrentRequests !== undefined)
            activeRequests += 1;
          let requestAdmissionReleased = false;
          const releaseRequestAdmission = () => {
            if (requestAdmissionReleased)
              return;
            requestAdmissionReleased = true;
            if (maxConcurrentRequests !== undefined)
              activeRequests -= 1;
          };
          const isWebSocketRequest = _ctx.req.isWSS;
          if (isWebSocketRequest && maxConnections !== undefined && activeConnections >= maxConnections) {
            releaseRequestAdmission();
            return recordHttpResponse(observability, correlationId, started, new Response("Service Unavailable", { status: 503 }), "<admission>", "admission_rejected");
          }
          let socketLease;
          let connectionPromoted = false;
          let connectionAdmissionReleased = false;
          const releaseConnectionAdmission = () => {
            if (connectionAdmissionReleased)
              return;
            connectionAdmissionReleased = true;
            if (isWebSocketRequest && maxConnections !== undefined)
              activeConnections -= 1;
          };
          if (isWebSocketRequest && maxConnections !== undefined)
            activeConnections += 1;
          const lease = this.lifecycle.trackWork();
          const releaseRequest = () => {
            lease.release();
            releaseRequestAdmission();
          };
          try {
            const response = await this.pipeline(_ctx, isWebSocketRequest ? (success, data) => {
              if (success === undefined) {
                socketLease = this.lifecycle.trackWork();
                if (data)
                  data.__rossaLifecycleLease = socketLease;
                if (maxConnections !== undefined && data) {
                  data.__rossaAdmissionRelease = releaseConnectionAdmission;
                }
              } else if (success) {
                connectionPromoted = true;
              } else {
                socketLease?.release();
                releaseConnectionAdmission();
              }
            } : undefined);
            if (isWebSocketRequest && !connectionPromoted)
              releaseConnectionAdmission();
            if (!response.body || isBufferedResponse(response)) {
              releaseRequest();
              const routeId = _ctx.observabilityRouteId ?? (response.status === 404 ? "<unmatched>" : "<short_circuit>");
              return recordHttpResponse(observability, correlationId, started, response, routeId, response.status >= 500 ? "error" : undefined);
            }
            const reader = response.body.getReader();
            let controller;
            let settled = false;
            const finish = () => {
              if (settled)
                return;
              settled = true;
              unregisterForceClose();
              releaseRequest();
            };
            const unregisterForceClose = lease.onForceClose(async () => {
              try {
                await reader.cancel("Service shutdown deadline exceeded");
              } finally {
                try {
                  controller?.error(new Error("Service shutdown deadline exceeded"));
                } catch {}
                finish();
              }
            });
            const body = new ReadableStream({
              start(value) {
                controller = value;
              },
              async pull(value) {
                try {
                  const item = await reader.read();
                  if (item.done) {
                    value.close();
                    finish();
                  } else {
                    value.enqueue(item.value);
                  }
                } catch (error) {
                  value.error(error);
                  finish();
                }
              },
              async cancel(reason) {
                try {
                  await reader.cancel(reason);
                } finally {
                  finish();
                }
              }
            });
            const selected = new Response(body, {
              status: response.status,
              statusText: response.statusText,
              headers: response.headers
            });
            const routeId = _ctx.observabilityRouteId ?? (response.status === 404 ? "<unmatched>" : "<short_circuit>");
            return recordHttpResponse(observability, correlationId, started, selected, routeId, response.status >= 500 ? "error" : undefined);
          } catch {
            if (isWebSocketRequest && !connectionPromoted) {
              socketLease?.release();
              releaseConnectionAdmission();
            }
            releaseRequest();
            return recordHttpResponse(observability, correlationId, started, _ctx.res.null(500), "<error>", "error");
          }
        },
        websocket: {
          ...websocketOptions,
          ...socketHandler,
          open: async (socket) => {
            const releaseLifecycle = this.lifecycle.trackSocket(socket, socket.data?.__rossaLifecycleLease);
            const releaseAdmission = socket.data?.__rossaAdmissionRelease;
            const release = () => {
              releaseLifecycle();
              releaseAdmission?.();
            };
            trackedSockets.set(socket, release);
            try {
              await socketHandler.open(socket);
            } catch (error) {
              trackedSockets.delete(socket);
              release();
              throw error;
            }
          },
          close: async (socket, code, reason) => {
            try {
              await socketHandler.close(socket, code, reason);
            } finally {
              trackedSockets.get(socket)?.();
              trackedSockets.delete(socket);
            }
          }
        }
      });
      WSSMAN.configureResourceLimits(resourceLimits);
      this.lifecycle.start(SV);
      const boundPort = SV.port ?? _port;
      if (ffn) {
        ffn(boundPort, SV);
      } else {
        const protocol = _server.tls ? "https" : "http";
        se.i = SV.url?.href ?? `${protocol}://localhost:${boundPort}`;
      }
      return SV;
    } catch (error) {
      this.lifecycle.failStartup(SV);
      throw error;
    }
  }
  errorHandler(res, error) {
    if (this.options.logError) {
      console.error("[rossa] Request failed.");
    }
    return res.null(500);
  }
}
// src/guard/@/base.guard.ts
function createGuard(handler, defaultConfig = {}) {
  return function(options, overrideConfig = {}) {
    const { id: middlewareId, ...restDefault } = defaultConfig;
    const mergedConfig = {
      ...restDefault,
      ...overrideConfig,
      code: overrideConfig.code ?? defaultConfig.code ?? 400,
      message: overrideConfig.message ?? defaultConfig.message ?? "Request Failed",
      headers: { ...defaultConfig.headers, ...overrideConfig.headers }
    };
    if (overrideConfig.redirect !== undefined || defaultConfig.redirect !== undefined) {
      mergedConfig.redirect = overrideConfig.redirect ?? defaultConfig.redirect;
    }
    const interceptor = async (ctx, next) => {
      return handler(ctx, next, options, mergedConfig);
    };
    if (middlewareId) {
      interceptor._middlewareId = middlewareId;
      interceptor.id = middlewareId;
    }
    return interceptor;
  };
}

// src/guard/logger.guard.ts
var logger = createGuard(async (ctx, next, val = "", errorConfig) => {
  const method = ctx.req.method;
  const url = new URL(ctx.req.url).pathname;
  const timestamp = new Date().toLocaleString();
  console.log(`${method} ${url} @ ${timestamp}${val ? ` | ${val}` : ""}`);
  return await next();
});
var loggerFN = createGuard(async (ctx, next, valFN, errorConfig) => {
  const method = ctx.req.method;
  const url = new URL(ctx.req.url).pathname;
  const timestamp = new Date().toLocaleTimeString();
  const res = await next();
  const ffn = valFN({ ctx, res, timestamp, method, url });
  if (ffn)
    console.log(ffn);
  return res;
});

// src/plugins/built-ins.ts
var healthPlugin = createPlugin((context, { path = "/health" } = {}) => {
  var _init, _base, _dec;
  let _HealthController;
  _dec = [
    route(path)
  ];

  class HealthController extends (_base = Methods) {
    static {
      _init = __decoratorStart(_base);
      _HealthController = __decorateElement(_init, 0, "HealthController", _dec, this);
    }
    get({ res }) {
      return res.text("ok");
    }
  }
  HealthController = _HealthController;
  __runInitializers(_init, 1, _HealthController);
  context.registerController(HealthController);
}, { id: "rossa:health" });
var requestLoggingPlugin = createPlugin((context, label) => context.useGuard(logger(label)), { id: "rossa:request-logging" });
// src/contracts/openapi.ts
var COMPONENT_KEY = /^[a-zA-Z0-9._-]+$/;
var hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
var nullRecord = () => Object.create(null);
var asObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : undefined;
var compareText = (left, right) => left < right ? -1 : left > right ? 1 : 0;
function canonicalJson(value) {
  if (Array.isArray(value))
    return value.map(canonicalJson);
  const object = asObject(value);
  if (!object)
    return value;
  return Object.fromEntries(Object.keys(object).sort(compareText).map((key) => [key, canonicalJson(object[key])]));
}
function stableJson(value) {
  return JSON.stringify(canonicalJson(value));
}
function fail(location, message) {
  throw new Error(`[OpenAPI Error] ${location}: ${message}`);
}
function openApiPath(path) {
  return path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}
function templateShape(path) {
  return path.split("/").map((segment) => /^:[A-Za-z0-9_]+$/.test(segment) ? ":" : segment).join("/");
}
function pathsOverlap(left, right) {
  const a = left.split("/");
  const b = right.split("/");
  if (a.length !== b.length)
    return false;
  return a.every((part, index) => part.startsWith(":") || b[index]?.startsWith(":") || part === b[index]);
}
function validateRefs(value, root, location) {
  if (Array.isArray(value)) {
    value.forEach((child, index) => validateRefs(child, root, `${location}[${index}]`));
    return;
  }
  const object = asObject(value);
  if (!object)
    return;
  if (typeof object.$ref === "string") {
    if (!object.$ref.startsWith("#/"))
      fail(`${location}.$ref`, `only local references are supported; received ${object.$ref}.`);
    let cursor = root;
    for (const segment of object.$ref.slice(2).split("/")) {
      const key = segment.replace(/~1/g, "/").replace(/~0/g, "~");
      if (cursor === null || typeof cursor !== "object" && typeof cursor !== "function" || !hasOwn(cursor, key)) {
        fail(`${location}.$ref`, `unresolved reference ${object.$ref}.`);
      }
      cursor = cursor[key];
    }
  }
  for (const [key, child] of Object.entries(object))
    validateRefs(child, root, `${location}.${key}`);
}
function validateSecurity(operation, schemes) {
  for (const [index, requirement] of operation.security.entries()) {
    for (const name of Object.keys(requirement)) {
      if (!hasOwn(schemes, name) || !schemes[name])
        fail(`operation ${operation.operationId}.security[${index}].${name}`, "security scheme is not declared in document options.");
    }
  }
}
function schemaParams(schema, location, inValue, queryFields) {
  if (!schema)
    return [];
  const properties = asObject(schema.properties);
  if (!properties)
    return [];
  const required = Array.isArray(schema.required) ? schema.required : [];
  return Object.keys(properties).sort(compareText).map((name) => {
    const value = properties[name];
    const parameterSchema = asObject(value);
    if (!parameterSchema)
      fail(`${location}.${name}`, "parameter schema must be an object.");
    return {
      name,
      in: inValue,
      required: inValue === "path" || required.includes(name),
      schema: parameterSchema,
      ...inValue === "query" ? { style: "form", explode: queryFields?.[name] === "repeat" } : {}
    };
  });
}
function validateMedia(content, location) {
  const object = asObject(content);
  if (!object)
    fail(location, "content must be an object keyed by supported media types.");
  for (const media of Object.keys(object)) {
    if (!/^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+(?:\s*;\s*[\w!#$&^_.+-]+=[\w!#$&^_.+-]+)*$/.test(media)) {
      fail(`${location}.${media}`, "unsupported media type key.");
    }
  }
}
function generateOpenAPIDocument(snapshot, options) {
  if (!options || typeof options.title !== "string" || !options.title || typeof options.version !== "string" || !options.version) {
    fail("info", "title and version are required strings.");
  }
  const schemes = nullRecord();
  for (const [name, scheme] of Object.entries(options.securitySchemes ?? {})) {
    if (!COMPONENT_KEY.test(name))
      fail(`components.securitySchemes.${name}`, "component name must match ^[a-zA-Z0-9._-]+$.");
    schemes[name] = scheme;
  }
  const routeByOperation = new Map;
  const descriptorIds = new Set;
  for (let index = 0;index < snapshot.routes.length; index += 1) {
    const route = snapshot.routes[index];
    for (const later of snapshot.routes.slice(index + 1)) {
      if (templateShape(route.path) === templateShape(later.path) && route.path !== later.path) {
        fail(`route ${later.path}`, `template-equivalent route conflicts with earlier ${route.path}.`);
      }
    }
  }
  for (const operation of snapshot.operations) {
    const fact = snapshot.routes.find((route) => route.methods.includes(operation.method) && route.path === operation.path);
    if (!fact)
      fail(`operation ${operation.operationId}`, `route ${operation.method} ${operation.path} is missing from the router snapshot.`);
    routeByOperation.set(operation.operationId, fact);
    if (descriptorIds.has(operation.operationId))
      fail(`operation ${operation.operationId}.operationId`, "duplicate operationId.");
    descriptorIds.add(operation.operationId);
    validateSecurity(operation, schemes);
  }
  const allPaths = new Map;
  const componentSchemas = nullRecord();
  for (const operation of snapshot.operations) {
    const path = openApiPath(operation.path);
    const shape = templateShape(operation.path);
    const previousShape = allPaths.get(shape);
    if (previousShape && previousShape !== operation.path) {
      fail(`route ${operation.method} ${operation.path}`, `template-equivalent route conflicts with ${previousShape}.`);
    }
    allPaths.set(shape, operation.path);
    for (const [name, schema] of Object.entries(operation.components ?? {})) {
      if (!COMPONENT_KEY.test(name))
        fail(`operation ${operation.operationId}.components.${name}`, "component name must match ^[a-zA-Z0-9._-]+$.");
      if (hasOwn(componentSchemas, name) && stableJson(componentSchemas[name]) !== stableJson(schema)) {
        fail(`operation ${operation.operationId}.components.${name}`, "component schema conflicts with another declaration.");
      }
      componentSchemas[name] = schema;
    }
    for (const [location, projection] of Object.entries({ params: operation.params?.wire, query: operation.query?.wire, headers: operation.headers?.wire })) {
      if (projection && !asObject(projection))
        fail(`operation ${operation.operationId}.${location}`, "unsupported schema projection.");
    }
    if (operation.body) {
      for (const [media, body] of Object.entries(operation.body.content)) {
        if (!["json", "text", "bytes", "stream"].includes(body.codec))
          fail(`operation ${operation.operationId}.requestBody.${media}`, `unsupported codec ${body.codec}.`);
        if (body.schema && !asObject(body.schema.wire))
          fail(`operation ${operation.operationId}.requestBody.${media}.schema`, "unsupported schema projection.");
      }
    }
    for (const [status, response] of Object.entries(operation.responses)) {
      if (!/^([1-5][0-9]{2})$/.test(status))
        fail(`operation ${operation.operationId}.responses.${status}`, "only concrete HTTP status codes are supported.");
      if (response.content)
        validateMedia(response.content, `operation ${operation.operationId}.responses.${status}.content`);
    }
  }
  const paths = {};
  const methodToOpenApi = { GET: "get", POST: "post", PUT: "put", HEAD: "head", DELETE: "delete", PATCH: "patch", OPTIONS: "options" };
  for (const operation of snapshot.operations) {
    const route = routeByOperation.get(operation.operationId);
    for (const earlier of snapshot.routes.slice(0, snapshot.routes.indexOf(route))) {
      if (!earlier.methods.includes(operation.method) || !pathsOverlap(earlier.path, route.path))
        continue;
      if (templateShape(earlier.path) === templateShape(route.path))
        continue;
      const earlierIsDocumented = snapshot.operations.some((candidate) => candidate.method === operation.method && candidate.path === earlier.path);
      const earlierIsLiteral = !earlier.path.split("/").some((segment) => segment.startsWith(":"));
      const currentIsLiteral = !route.path.split("/").some((segment) => segment.startsWith(":"));
      if (!earlierIsDocumented) {
        fail(`operation ${operation.operationId} route ${operation.method} ${route.path}`, `dispatch is shadowed by earlier undocumented route ${operation.method} ${earlier.path}.`);
      }
      if (earlierIsLiteral && !currentIsLiteral)
        continue;
      fail(`operation ${operation.operationId} route ${operation.method} ${route.path}`, `OpenAPI path precedence and dispatch order disagree with earlier ${operation.method} ${earlier.path}.`);
    }
    const path = openApiPath(operation.path);
    const item = asObject(paths[path]) ?? {};
    const method = methodToOpenApi[operation.method];
    if (!method)
      fail(`operation ${operation.operationId}.method`, `unsupported OpenAPI method ${operation.method}.`);
    if (item[method])
      fail(`operation ${operation.operationId}`, `duplicate ${operation.method} ${path} operation.`);
    const parameters = [
      ...schemaParams(operation.params?.wire, `operation ${operation.operationId}.params`, "path"),
      ...schemaParams(operation.query?.wire, `operation ${operation.operationId}.query`, "query", operation.query?.fields),
      ...schemaParams(operation.headers?.wire, `operation ${operation.operationId}.headers`, "header")
    ];
    const requestContent = {};
    for (const [media, body] of Object.entries(operation.body?.content ?? {})) {
      validateMedia({ [media]: body }, `operation ${operation.operationId}.requestBody.content`);
      requestContent[media] = body.schema ? { schema: body.schema.wire } : body.codec === "bytes" || body.codec === "stream" ? { schema: { type: "string", format: "binary" } } : fail(`operation ${operation.operationId}.requestBody.${media}.schema`, `codec ${body.codec} requires a declared schema projection.`);
    }
    const responses = {};
    for (const [status, response] of Object.entries(operation.responses)) {
      const content = {};
      for (const [media, schema] of Object.entries(response.content ?? {}))
        content[media] = { schema };
      responses[status] = { description: response.description, ...Object.keys(content).length ? { content } : {} };
    }
    item[method] = {
      operationId: operation.operationId,
      ...operation.tags ? { tags: operation.tags } : {},
      ...operation.summary ? { summary: operation.summary } : {},
      ...operation.description ? { description: operation.description } : {},
      ...operation.deprecated === undefined ? {} : { deprecated: operation.deprecated },
      ...parameters.length ? { parameters } : {},
      ...operation.security.length ? { security: operation.security } : { security: [] },
      ...Object.keys(requestContent).length ? { requestBody: { required: operation.body?.required ?? false, content: requestContent } } : {},
      responses,
      ...operation.examples ? { "x-rossa-examples": operation.examples } : {}
    };
    paths[path] = item;
  }
  const document = {
    openapi: "3.1.0",
    info: { title: options.title, version: options.version, ...options.description ? { description: options.description } : {} },
    ...options.servers ? { servers: options.servers } : {},
    paths,
    components: {
      ...Object.keys(componentSchemas).length ? { schemas: componentSchemas } : {},
      ...Object.keys(schemes).length ? { securitySchemes: schemes } : {}
    }
  };
  validateRefs(document, document, "document");
  return canonicalJson(document);
}
function openAPIDocsHTML(specUrl, uiAssetUrl) {
  const safeUrl = (value, name) => {
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      return fail(name, "must be an absolute HTTP(S) URL.");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
      fail(name, "must use HTTP or HTTPS.");
    return parsed.href;
  };
  const escape = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const spec = escape(safeUrl(specUrl, "specUrl"));
  const asset = escape(safeUrl(uiAssetUrl, "uiAssetUrl"));
  return new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API documentation</title></head><body><redoc spec-url="${spec}"></redoc><script src="${asset}"></script></body></html>`, {
    headers: { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff" }
  });
}
// src/contracts/client-generator.ts
var own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
var obj = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : undefined;
var compareText2 = (left, right) => left < right ? -1 : left > right ? 1 : 0;
function canonicalJson2(value) {
  if (Array.isArray(value))
    return value.map(canonicalJson2);
  const object = obj(value);
  if (!object)
    return value;
  return Object.fromEntries(Object.keys(object).sort(compareText2).map((key) => [key, canonicalJson2(object[key])]));
}
var stableJson2 = (value) => JSON.stringify(canonicalJson2(value));
var RESERVED_IDENTIFIERS = new Set("await break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield abstract declare module namespace type from as asserts is keyof infer satisfies readonly unique unknown never".split(" "));
var SUPPORTED_SCHEMA_KEYWORDS = new Set(["$ref", "$schema", "$id", "title", "description", "default", "examples", "deprecated", "format", "type", "properties", "required", "additionalProperties", "items", "enum", "const", "oneOf", "anyOf", "allOf", "minLength", "maxLength", "pattern", "minimum", "maximum", "minItems", "maxItems"]);
var intersectTypes = (types) => types.map((type) => type.includes(" | ") ? `(${type})` : type).join(" & ");
function validateSchemaShape(value, components, location, refStack = new Set) {
  const schema = obj(value);
  if (!schema)
    throw new Error(`[Client Generator] ${location}: schema must be an object.`);
  for (const keyword of Object.keys(schema))
    if (!SUPPORTED_SCHEMA_KEYWORDS.has(keyword))
      throw new Error(`[Client Generator] ${location}.${keyword}: unsupported JSON Schema keyword.`);
  if (schema.format !== undefined && schema.format !== "binary")
    throw new Error(`[Client Generator] ${location}.format: only the binary annotation is supported.`);
  const validTypes = new Set(["null", "boolean", "object", "array", "number", "integer", "string"]);
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.length || types.some((type) => typeof type !== "string" || !validTypes.has(type)))
      throw new Error(`[Client Generator] ${location}.type: unsupported JSON Schema type declaration.`);
  }
  if (schema.properties !== undefined) {
    const properties = obj(schema.properties);
    if (!properties)
      throw new Error(`[Client Generator] ${location}.properties: expected an object of schemas.`);
    for (const [name, child] of Object.entries(properties))
      validateSchemaShape(child, components, `${location}.properties.${name}`, refStack);
  }
  if (schema.items !== undefined)
    validateSchemaShape(schema.items, components, `${location}.items`, refStack);
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== "boolean")
    validateSchemaShape(schema.additionalProperties, components, `${location}.additionalProperties`, refStack);
  for (const keyword of ["oneOf", "anyOf", "allOf"])
    if (schema[keyword] !== undefined) {
      if (!Array.isArray(schema[keyword]))
        throw new Error(`[Client Generator] ${location}.${keyword}: expected an array.`);
      schema[keyword].forEach((child, index) => validateSchemaShape(child, components, `${location}.${keyword}[${index}]`, refStack));
    }
  if (schema.enum !== undefined && !Array.isArray(schema.enum))
    throw new Error(`[Client Generator] ${location}.enum: expected an array.`);
  if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some((name) => typeof name !== "string")))
    throw new Error(`[Client Generator] ${location}.required: expected an array of property names.`);
  if (schema.pattern !== undefined) {
    if (typeof schema.pattern !== "string")
      throw new Error(`[Client Generator] ${location}.pattern: expected a string.`);
    try {
      new RegExp(schema.pattern);
    } catch {
      throw new Error(`[Client Generator] ${location}.pattern: invalid regular expression.`);
    }
  }
  if (typeof schema.$ref === "string") {
    if (!schema.$ref.startsWith("#/components/schemas/"))
      throw new Error(`[Client Generator] ${location}.$ref: only local component schema references are supported.`);
    const key = schema.$ref.slice("#/components/schemas/".length).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!own(components, key))
      throw new Error(`[Client Generator] ${location}.$ref: unresolved component ${schema.$ref}.`);
    if (!refStack.has(key)) {
      const next = new Set(refStack);
      next.add(key);
      validateSchemaShape(components[key], components, `${location}.$ref(${key})`, next);
    }
  }
}
function schemaType(schemaValue, components, location, seen = new Set) {
  const schema = obj(schemaValue);
  if (!schema)
    throw new Error(`[Client Generator] ${location}: schema must be an object.`);
  validateSchemaShape(schema, components, location);
  if (typeof schema.$ref === "string") {
    if (!schema.$ref.startsWith("#/components/schemas/"))
      throw new Error(`[Client Generator] ${location}.$ref: only local component schema references are supported.`);
    const key = schema.$ref.slice("#/components/schemas/".length).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!own(components, key))
      throw new Error(`[Client Generator] ${location}.$ref: unresolved component ${schema.$ref}.`);
    if (seen.has(key))
      return "unknown";
    const next = new Set(seen);
    next.add(key);
    const target = schemaType(components[key], components, `${location}.$ref(${key})`, next);
    const siblings = Object.fromEntries(Object.entries(schema).filter(([name]) => name !== "$ref"));
    return Object.keys(siblings).length ? intersectTypes([target, schemaType(siblings, components, `${location}.$refSiblings`, seen)]) : target;
  }
  const compositionTypes = [];
  for (const keyword of ["oneOf", "anyOf", "allOf"])
    if (schema[keyword] !== undefined) {
      const types = schema[keyword].map((entry, index) => schemaType(entry, components, `${location}.${keyword}[${index}]`, seen));
      compositionTypes.push(keyword === "allOf" ? intersectTypes(types) || "unknown" : types.join(" | ") || "never");
    }
  if (compositionTypes.length) {
    const siblingSchema = Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "oneOf" && key !== "anyOf" && key !== "allOf"));
    const siblings = schemaType(siblingSchema, components, `${location}.compositionSiblings`, seen);
    return intersectTypes([...compositionTypes, siblings]);
  }
  if (Array.isArray(schema.enum))
    return schema.enum.map((value) => JSON.stringify(value)).join(" | ") || "never";
  if (own(schema, "const"))
    return JSON.stringify(schema.const);
  const type = schema.type;
  if (Array.isArray(type))
    return type.map((entry) => schemaType({ ...schema, type: entry }, components, location, seen)).join(" | ");
  if (type === "string")
    return "string";
  if (type === "number" || type === "integer")
    return "number";
  if (type === "boolean")
    return "boolean";
  if (type === "null")
    return "null";
  if (type === "array")
    return `ReadonlyArray<${schemaType(schema.items ?? {}, components, `${location}.items`, seen)}>`;
  if (type === "object" || schema.properties || schema.additionalProperties !== undefined) {
    const properties = obj(schema.properties) ?? {};
    const required = new Set(Array.isArray(schema.required) ? schema.required.filter((name) => typeof name === "string") : []);
    const fields = Object.keys(properties).sort(compareText2).map((name) => `${JSON.stringify(name)}${required.has(name) ? "" : "?"}: ${schemaType(properties[name], components, `${location}.properties.${name}`, seen)}`).join("; ");
    const extra = schema.additionalProperties === true ? "[key: string]: unknown" : obj(schema.additionalProperties) ? `[key: string]: ${schemaType(schema.additionalProperties, components, `${location}.additionalProperties`, seen)}` : "";
    return `{ ${[fields, extra].filter(Boolean).join("; ")} }`;
  }
  if (type === undefined)
    return "unknown";
  throw new Error(`[Client Generator] ${location}.type: unsupported JSON Schema type ${String(type)}.`);
}
function resolveRefs(value, components, location, stack = new Set) {
  if (Array.isArray(value))
    return value.map((entry, index) => resolveRefs(entry, components, `${location}[${index}]`, stack));
  const object = obj(value);
  if (!object)
    return value;
  if (typeof object.$ref === "string") {
    if (!object.$ref.startsWith("#/components/schemas/"))
      throw new Error(`[Client Generator] ${location}.$ref: only local component schema references are supported.`);
    const key = object.$ref.slice("#/components/schemas/".length).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!own(components, key))
      throw new Error(`[Client Generator] ${location}.$ref: unresolved component ${object.$ref}.`);
    if (stack.has(key))
      throw new Error(`[Client Generator] ${location}.$ref: recursive schemas cannot be embedded for runtime validation.`);
    const next = new Set(stack);
    next.add(key);
    const resolved = resolveRefs(components[key], components, `${location}.$ref(${key})`, next);
    const siblings = Object.fromEntries(Object.entries(object).filter(([name]) => name !== "$ref"));
    return Object.keys(siblings).length ? { allOf: [resolved, resolveRefs(siblings, components, `${location}.$refSiblings`, stack)] } : resolved;
  }
  return Object.fromEntries(Object.keys(object).sort(compareText2).map((key) => [key, resolveRefs(object[key], components, `${location}.${key}`, stack)]));
}
function propertyType(operation, member, components) {
  const descriptor = operation[member];
  if (!descriptor)
    return "never";
  const base = obj(descriptor.wire) ?? {};
  const props = obj(base.properties) ?? {};
  const required = new Set(Array.isArray(base.required) ? base.required.filter((name) => typeof name === "string") : []);
  const fields = Object.keys(props).sort(compareText2).map((name) => {
    const schema = props[name];
    let typeSchema = schema;
    let repeated = false;
    if (member === "query") {
      typeSchema = resolveRefs(schema, components, `operation ${operation.operationId}.query.${name}`);
      const resolved = obj(typeSchema) ?? {};
      if (descriptor.fields?.[name] === "repeat") {
        if (resolved.type !== "array" || !resolved.items)
          throw new Error(`[Client Generator] operation ${operation.operationId}.query.${name}: repeated query fields must use an array schema with items.`);
        typeSchema = resolved.items;
        repeated = true;
      } else if (resolved.type !== "string")
        throw new Error(`[Client Generator] operation ${operation.operationId}.query.${name}: scalar query fields must use a string schema.`);
    }
    const itemType = schemaType(typeSchema, components, `operation ${operation.operationId}.${member}.${name}`);
    const valueType = repeated ? `ReadonlyArray<${itemType}>` : itemType;
    const headerField = member === "headers" ? descriptor.fields?.[name] : undefined;
    const isRequired = member === "params" || (member === "headers" ? headerField?.required === true : required.has(name));
    return `${JSON.stringify(name)}${isRequired ? "" : "?"}: ${valueType}`;
  });
  return `{ ${fields.join("; ")} }`;
}
function bodyType(operation, components) {
  if (!operation.body)
    return "never";
  return Object.keys(operation.body.content).sort(compareText2).map((contentType) => {
    const body = operation.body.content[contentType];
    const value = body.codec === "bytes" ? "Uint8Array" : body.codec === "stream" ? "ReadableStream<Uint8Array>" : body.codec === "text" ? "string" : schemaType(body.schema?.wire ?? {}, components, `operation ${operation.operationId}.requestBody.${contentType}`);
    return `{ readonly contentType: ${JSON.stringify(contentType)}; readonly value: ${value} }`;
  }).join(" | ") || "never";
}
function canonicalMediaType(mediaType) {
  return mediaType.split(";")[0].trim().toLowerCase();
}
function responseCodec(mediaType) {
  const normalized = canonicalMediaType(mediaType);
  return normalized === "application/json" || normalized.endsWith("+json") ? "json" : normalized.startsWith("text/") ? "text" : "bytes";
}
function allowsStringValue(schemaValue) {
  const schema = obj(schemaValue) ?? {};
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.includes("string"))
      return false;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((value) => typeof value === "string"))
    return false;
  if (own(schema, "const") && typeof schema.const !== "string")
    return false;
  for (const keyword of ["oneOf", "anyOf"])
    if (Array.isArray(schema[keyword]) && !schema[keyword].some(allowsStringValue))
      return false;
  if (Array.isArray(schema.allOf) && !schema.allOf.every(allowsStringValue))
    return false;
  return true;
}
function responseType(operation, components) {
  const cases = [];
  for (const [status, response] of Object.entries(operation.responses).sort(([a], [b]) => compareText2(a, b))) {
    const media = response.content ? Object.entries(response.content).map(([name, schema]) => [canonicalMediaType(name), schema, name]).sort(([a], [b]) => compareText2(a, b)) : [];
    if (new Set(media.map(([name]) => name)).size !== media.length)
      throw new Error(`[Client Generator] operation ${operation.operationId}.responses.${status}.content: media keys collide after normalization.`);
    if (!media.length)
      cases.push(`{ readonly kind: "response"; readonly status: ${status}; readonly mediaType?: undefined; readonly data?: undefined }`);
    for (const [mediaType, schema, declaredMediaType] of media) {
      const resolved = resolveRefs(schema, components, `operation ${operation.operationId}.responses.${status}.${declaredMediaType}`);
      const location = `operation ${operation.operationId}.responses.${status}.${declaredMediaType}`;
      const schemaTsType = schemaType(resolved, components, location);
      const codec = responseCodec(mediaType);
      if (codec !== "json" && !allowsStringValue(resolved))
        throw new Error(`[Client Generator] ${location}: ${codec} media requires a string-compatible response schema.`);
      const dataType = codec === "json" ? schemaTsType : codec === "text" ? "string" : "Uint8Array";
      cases.push(`{ readonly kind: "response"; readonly status: ${status}; readonly mediaType: ${JSON.stringify(mediaType)}; readonly data: ${dataType} }`);
    }
  }
  return cases.length ? cases.join(" | ") : "never";
}
function validateScheme(name, scheme) {
  if (!scheme || typeof scheme !== "object")
    throw new Error(`[Client Generator] securitySchemes.${name}: expected a supported scheme.`);
  if (scheme.type === "apiKey" && ["header", "query"].includes(scheme.in) && scheme.name)
    return;
  if (scheme.type === "http" && ["bearer", "basic"].includes(scheme.scheme))
    return;
  throw new Error(`[Client Generator] securitySchemes.${name}: supported schemes are apiKey in header/query and HTTP bearer/basic.`);
}
function generateFetchClient(snapshot, options = {}) {
  const schemes = options.securitySchemes ?? {};
  for (const [name, scheme] of Object.entries(schemes))
    validateScheme(name, scheme);
  const ids = new Set;
  const operations = [...snapshot.operations].sort((a, b) => compareText2(a.operationId, b.operationId));
  const components = Object.create(null);
  for (const operation of operations)
    for (const [name, schema] of Object.entries(operation.components ?? {})) {
      if (own(components, name) && stableJson2(components[name]) !== stableJson2(schema)) {
        throw new Error(`[Client Generator] operation ${operation.operationId}.components.${name}: component conflicts with another operation declaration.`);
      }
      components[name] = schema;
    }
  const reserved = new Set([
    "AuthValue",
    "AuthValues",
    "AuthProvider",
    "FetchClientOptions",
    "CallOptions",
    "FetchError",
    "AuthError",
    "InputError",
    "DecodeError",
    "UnexpectedStatus",
    "AnyRecord",
    "operations",
    "schemes",
    "FetchClient",
    "createClient",
    "validate"
  ]);
  const generatedNames = new Set;
  for (const operation of operations) {
    if (!/^[A-Za-z_$][\w$]*$/.test(operation.operationId))
      throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: must be a valid TypeScript identifier.`);
    if (RESERVED_IDENTIFIERS.has(operation.operationId))
      throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: reserved keyword cannot be used as a generated identifier.`);
    if (ids.has(operation.operationId))
      throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: duplicate operationId.`);
    ids.add(operation.operationId);
    for (const name of [operation.operationId, `${operation.operationId}Input`, `${operation.operationId}Result`]) {
      if (reserved.has(name) || generatedNames.has(name))
        throw new Error(`[Client Generator] operation ${operation.operationId}.operationId: generated identifier ${name} conflicts with another generated declaration.`);
      generatedNames.add(name);
    }
    for (const [index, requirement] of operation.security.entries())
      for (const name of Object.keys(requirement)) {
        if (!own(schemes, name))
          throw new Error(`[Client Generator] operation ${operation.operationId}.security[${index}].${name}: security scheme is not declared in generator options.`);
      }
    for (const [location, schema] of Object.entries({ params: operation.params?.wire, query: operation.query?.wire, headers: operation.headers?.wire }))
      if (schema)
        schemaType(schema, components, `operation ${operation.operationId}.${location}`);
    const placeholders = [...operation.path.matchAll(/:([A-Za-z0-9_]+)/g)].map((match) => match[1]);
    const paramFields = obj(obj(operation.params?.wire)?.properties) ?? {};
    for (const name of placeholders)
      if (!own(paramFields, name))
        throw new Error(`[Client Generator] operation ${operation.operationId}.params.${name}: path placeholder has no declared parameter schema.`);
    for (const name of Object.keys(paramFields))
      if (!placeholders.includes(name))
        throw new Error(`[Client Generator] operation ${operation.operationId}.params.${name}: declared path parameter does not occur in operation path.`);
  }
  const declarations = operations.map((operation) => {
    const p = propertyType(operation, "params", components);
    const q = propertyType(operation, "query", components);
    const h = propertyType(operation, "headers", components);
    const b = bodyType(operation, components);
    const queryRequired = Array.isArray(operation.query?.wire.required) && operation.query.wire.required.length > 0;
    const headersRequired = Object.values(operation.headers?.fields ?? {}).some((field) => field.required);
    const inputKeys = [operation.params && `params: ${p}`, operation.query && `query${queryRequired ? "" : "?"}: ${q}`, operation.headers && `headers${headersRequired ? "" : "?"}: ${h}`, operation.body && `body${operation.body.required ? "" : "?"}: ${b}`].filter(Boolean);
    const input = `{ ${inputKeys.join("; ")} }`;
    const response = responseType(operation, components);
    const normalized = {
      method: operation.method,
      path: operation.path,
      params: operation.params?.wire ? resolveRefs(operation.params.wire, components, `operation ${operation.operationId}.params`) : undefined,
      query: operation.query?.wire ? resolveRefs(operation.query.wire, components, `operation ${operation.operationId}.query`) : undefined,
      queryFields: operation.query?.fields ?? {},
      headers: operation.headers?.wire ? resolveRefs(operation.headers.wire, components, `operation ${operation.operationId}.headers`) : undefined,
      body: operation.body ? { required: operation.body.required, content: Object.fromEntries(Object.entries(operation.body.content).map(([media, body]) => [media, { codec: body.codec, schema: body.schema?.wire ? resolveRefs(body.schema.wire, components, `operation ${operation.operationId}.requestBody.${media}`) : undefined }])) } : undefined,
      responses: Object.fromEntries(Object.entries(operation.responses).map(([status, response]) => [status, response.content ? Object.fromEntries(Object.entries(response.content).map(([media, schema]) => [media, resolveRefs(schema, components, `operation ${operation.operationId}.responses.${status}.${media}`)])) : null])),
      security: operation.security
    };
    return `export type ${operation.operationId}Input = ${input};
export type ${operation.operationId}Result = ${response} | UnexpectedStatus | DecodeError | FetchError | AuthError | InputError;
export const ${operation.operationId} = (client: FetchClient, input: ${operation.operationId}Input, options?: CallOptions): Promise<${operation.operationId}Result> => client.call(${JSON.stringify(operation.operationId)}, input, options);
`;
  }).join(`
`);
  const data = Object.fromEntries(operations.map((operation) => {
    return [operation.operationId, {
      method: operation.method,
      path: operation.path,
      params: operation.params?.wire ? resolveRefs(operation.params.wire, components, `${operation.operationId}.params`) : null,
      query: operation.query?.wire ? resolveRefs(operation.query.wire, components, `${operation.operationId}.query`) : null,
      queryFields: operation.query?.fields ?? {},
      headers: operation.headers?.wire ? resolveRefs(operation.headers.wire, components, `${operation.operationId}.headers`) : null,
      body: operation.body ? { required: operation.body.required, content: Object.fromEntries(Object.entries(operation.body.content).map(([m, b]) => [m, { codec: b.codec, schema: b.schema?.wire ? resolveRefs(b.schema.wire, components, `${operation.operationId}.requestBody.${m}`) : null }])) } : null,
      responses: Object.fromEntries(Object.entries(operation.responses).map(([s, r]) => [s, r.content ? Object.fromEntries(Object.entries(r.content).map(([m, schema]) => [canonicalMediaType(m), resolveRefs(schema, components, `${operation.operationId}.responses.${s}.${m}`)])) : null])),
      security: operation.security
    }];
  }));
  return `/* Generated by Rossa. This module uses only TypeScript and web platform APIs. */
export type AuthValue = string | { readonly value: string } | { readonly username: string; readonly password: string };
export type AuthValues = Readonly<Record<string, AuthValue>>;
export type AuthProvider = (operationId: string, alternatives: readonly (readonly string[])[]) => AuthValues | Promise<AuthValues>;
export interface FetchClientOptions { readonly baseUrl: string | URL; readonly fetch?: typeof fetch; readonly credentials?: RequestCredentials; readonly auth?: AuthValues | AuthProvider }
export interface CallOptions { readonly signal?: AbortSignal; readonly credentials?: RequestCredentials }
export interface FetchError { readonly kind: "fetch-error"; readonly cause: unknown; readonly aborted: boolean }
export interface AuthError { readonly kind: "auth-error"; readonly message: string }
export interface InputError { readonly kind: "input-error"; readonly message: string }
export interface DecodeError { readonly kind: "decode-error"; readonly status: number; readonly mediaType?: string; readonly message: string }
export interface UnexpectedStatus { readonly kind: "unexpected-status"; readonly status: number; readonly mediaType?: string; readonly body?: Uint8Array }
type AnyRecord = Record<string, any>;
const operations = ${JSON.stringify(canonicalJson2(data))} as const;
const schemes = ${JSON.stringify(canonicalJson2(schemes))} as const;
${declarations}
export interface FetchClient { call(operationId: keyof typeof operations, input: AnyRecord, options?: CallOptions): Promise<any> }
export function createClient(options: FetchClientOptions): FetchClient {
  const base = new URL(String(options.baseUrl)); const fetcher = options.fetch ?? fetch;
  return { async call(operationId, input, callOptions = {}) {
    const op = operations[operationId] as AnyRecord; const headers = new Headers();
    let url: URL; let authProcessing = false; let fetchStarted = false;
    try {
      let path = op.path.replace(/:([A-Za-z0-9_]+)/g, (_match: string, name: string) => {
        const value = input?.params?.[name]; if (value === undefined || value === null) throw new Error("Missing path parameter " + name);
        return encodeURIComponent(String(value));
      });
      const prefix = base.pathname.replace(/\\/$/, ""); path = prefix + "/" + path.replace(/^\\//, "");
      url = new URL(path, base.origin); const query = input?.query;
      if (query && typeof query === "object") for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null) continue;
        const values = op.queryFields[key] === "repeat" && Array.isArray(value) ? value : [value];
        for (const entry of values) { if (entry === undefined || entry === null) continue; url.searchParams.append(key, String(entry)); }
      }
      const declaredHeaders = input?.headers;
      if (declaredHeaders && typeof declaredHeaders === "object") for (const [key, value] of Object.entries(declaredHeaders)) if (value !== undefined && value !== null) headers.set(key, String(value));
      let body: BodyInit | undefined; let streamingBody = false;
      if (input?.body !== undefined && input.body !== null) {
        const selected = input.body; const declaration = op.body?.content?.[selected.contentType];
        if (!declaration) throw new Error("Undeclared request media type " + selected.contentType);
        headers.set("content-type", selected.contentType);
        if (declaration.codec === "json") body = JSON.stringify(selected.value);
        else if (declaration.codec === "text") body = String(selected.value);
        else { body = selected.value as BodyInit; streamingBody = declaration.codec === "stream"; }
      } else if (op.body?.required) throw new Error("Missing required request body");
      const alternatives: string[][] = op.security.length ? op.security.map((requirement: AnyRecord) => Object.keys(requirement)) : [[]];
      let authValues: AuthValues = {};
      if (op.security.length) {
        authProcessing = true;
        const hasAnonymousAlternative = op.security.some((requirement: AnyRecord) => Object.keys(requirement).length === 0);
        let supplied: AuthValues | undefined;
        if (options.auth !== undefined) supplied = typeof options.auth === "function" ? await options.auth(String(operationId), alternatives) : options.auth;
        if (supplied === undefined && hasAnonymousAlternative) supplied = {};
        if (!supplied || typeof supplied !== "object" || Array.isArray(supplied)) return { kind: "auth-error", message: "Authentication required; select one declared security alternative." } as AuthError;
        authValues = supplied;
        const suppliedKeys = Object.keys(authValues).sort();
        const selected = op.security.find((requirement: AnyRecord) => JSON.stringify(Object.keys(requirement).sort()) === JSON.stringify(suppliedKeys));
        if (!selected) return { kind: "auth-error", message: "Auth values must match exactly one declared security alternative." } as AuthError;
        for (const [name, credential] of Object.entries(authValues)) {
          const scheme = (schemes as AnyRecord)[name]; if (!scheme) return { kind: "auth-error", message: "Unknown security scheme " + name } as AuthError;
          if (scheme.type === "apiKey") {
            const value = typeof credential === "string" ? credential : String((credential as { readonly value?: string }).value ?? "");
            if (scheme.in === "header") { if (headers.has(scheme.name)) return { kind: "auth-error", message: "Auth cannot replace declared header " + scheme.name } as AuthError; headers.set(scheme.name, value); }
            else { if (url.searchParams.has(scheme.name)) return { kind: "auth-error", message: "Auth cannot replace declared query parameter " + scheme.name } as AuthError; url.searchParams.set(scheme.name, value); }
          } else {
            const value = typeof credential === "string" ? credential : "username" in credential ? btoa(credential.username + ":" + credential.password) : (credential as { readonly value?: string }).value ?? "";
            if (headers.has("authorization")) return { kind: "auth-error", message: "Auth cannot replace declared Authorization header." } as AuthError;
            headers.set("authorization", scheme.scheme === "bearer" ? "Bearer " + value : "Basic " + value);
          }
        }
        authProcessing = false;
      }
      const requestCredentials = callOptions.credentials ?? options.credentials;
      const requestInit: RequestInit & { duplex?: "half" } = {
        method: op.method,
        headers,
        ...(body === undefined ? {} : { body }),
        ...(requestCredentials === undefined ? {} : { credentials: requestCredentials }),
        ...(callOptions.signal === undefined ? {} : { signal: callOptions.signal }),
      };
      if (streamingBody) requestInit.duplex = "half";
      fetchStarted = true;
      const response = await fetcher(url, requestInit);
      const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      const responseMedia = op.responses[String(response.status)];
      if (responseMedia === undefined) return { kind: "unexpected-status", status: response.status, ...(mediaType ? { mediaType } : {}), body: new Uint8Array(await response.arrayBuffer()) } as UnexpectedStatus;
      if (responseMedia === null) return { kind: "response", status: response.status };
      if (!mediaType || !Object.prototype.hasOwnProperty.call(responseMedia, mediaType)) return { kind: "decode-error", status: response.status, ...(mediaType ? { mediaType } : {}), message: "Response media type was not declared." } as DecodeError;
      const schema = responseMedia[mediaType]; let value: unknown;
      try {
        const codec = mediaType === "application/json" || mediaType.endsWith("+json") ? "json" : mediaType.startsWith("text/") ? "text" : "bytes";
        value = codec === "json" ? await response.json() : codec === "text" ? await response.text() : new Uint8Array(await response.arrayBuffer());
        if (codec === "json" || codec === "text") { const issue = validate(value, schema); if (issue) throw new Error(issue); }
      } catch (error) { return { kind: "decode-error", status: response.status, mediaType, message: error instanceof Error ? error.message : String(error) } as DecodeError; }
      return { kind: "response", status: response.status, mediaType, data: value };
    } catch (error) {
      if (authProcessing) return { kind: "auth-error", message: error instanceof Error ? error.message : String(error) } as AuthError;
      if (!fetchStarted) return { kind: "input-error", message: error instanceof Error ? error.message : String(error) } as InputError;
      return { kind: "fetch-error", cause: error, aborted: (error as { name?: string })?.name === "AbortError" } as FetchError;
    }
  } };
}
function validate(value: unknown, schema: AnyRecord): string | undefined {
  if (!schema || typeof schema !== "object") return undefined;
  const jsonEqual = (left: unknown, right: unknown): boolean => {
    if (left === right) return true;
    if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((entry, index) => jsonEqual(entry, right[index]));
    if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
      const a = Object.keys(left as AnyRecord).sort(); const b = Object.keys(right as AnyRecord).sort();
      return a.length === b.length && a.every((key, index) => key === b[index] && jsonEqual((left as AnyRecord)[key], (right as AnyRecord)[key]));
    }
    return false;
  };
  if (schema.enum && !schema.enum.some((entry: unknown) => jsonEqual(entry, value))) return "Value is outside the declared enum.";
  if (Object.prototype.hasOwnProperty.call(schema, "const") && !jsonEqual(schema.const, value)) return "Value does not match the declared constant.";
  const expected = schema.type; const types = Array.isArray(expected) ? expected : expected ? [expected] : [];
  if (types.length && !types.some((type: string) => type === "null" ? value === null : type === "array" ? Array.isArray(value) : type === "object" ? value !== null && typeof value === "object" && !Array.isArray(value) : type === "integer" ? Number.isInteger(value) : typeof value === type)) return "Value does not match declared type " + types.join(" | ") + ".";
  if (Array.isArray(schema.oneOf)) { let matches = 0; for (const child of schema.oneOf) if (!validate(value, child)) matches++; if (matches !== 1) return "Value must match exactly one declared schema alternative."; }
  if (Array.isArray(schema.anyOf) && !schema.anyOf.some((child: AnyRecord) => !validate(value, child))) return "Value does not match a declared schema alternative.";
  if (Array.isArray(schema.allOf)) for (const child of schema.allOf) { const issue = validate(value, child); if (issue) return issue; }
  if (typeof value === "string") { const characters = Array.from(value).length; if (schema.minLength !== undefined && characters < schema.minLength) return "String is shorter than minLength."; if (schema.maxLength !== undefined && characters > schema.maxLength) return "String exceeds maxLength."; if (schema.pattern && !(new RegExp(schema.pattern).test(value))) return "String does not match pattern."; }
  if (typeof value === "number") { if (schema.minimum !== undefined && value < schema.minimum || schema.maximum !== undefined && value > schema.maximum) return "Number is outside the declared bounds."; }
  if (Array.isArray(value)) { if (schema.minItems !== undefined && value.length < schema.minItems || schema.maxItems !== undefined && value.length > schema.maxItems) return "Array length is outside declared bounds."; if (schema.items) for (const entry of value) { const issue = validate(entry, schema.items); if (issue) return issue; } }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    for (const name of schema.required ?? []) if (!Object.prototype.hasOwnProperty.call(value, name)) return "Missing required property " + name + ".";
    for (const [name, child] of Object.entries(schema.properties ?? {})) if (Object.prototype.hasOwnProperty.call(value, name)) { const issue = validate((value as AnyRecord)[name], child as AnyRecord); if (issue) return "Property " + name + ": " + issue; }
    for (const [name, extra] of Object.entries(value)) if (!Object.prototype.hasOwnProperty.call(schema.properties ?? {}, name)) {
      if (schema.additionalProperties === false) return "Unexpected property " + name + ".";
      if (schema.additionalProperties && typeof schema.additionalProperties === "object") { const issue = validate(extra, schema.additionalProperties as AnyRecord); if (issue) return "Additional property " + name + ": " + issue; }
    }
  }
  return undefined;
}
`;
}
var generateTypeScriptFetchClient = generateFetchClient;

// src/index.ts
import { McpServer as McpServer2 } from "@modelcontextprotocol/server";

// src/db/column.ts
class Column {
  type;
  precision;
  scale;
  primaryKey = false;
  required = false;
  isUnique = false;
  isAutoIncrement = false;
  hasDefault = false;
  defaultIsCurrentTimestamp = false;
  defaultValue = null;
  constructor(type, precision, scale) {
    this.type = type;
    this.precision = precision;
    this.scale = scale;
    if (type === "numeric") {
      const p = precision ?? 10;
      const s = scale ?? 2;
      if (!Number.isInteger(p) || !Number.isInteger(s) || p < 1 || p > 1000 || s < 0 || s > p) {
        throw new RangeError("Numeric precision and scale must satisfy 1 <= p <= 1000 and 0 <= s <= p.");
      }
    }
  }
  get primary() {
    this.primaryKey = true;
    return this;
  }
  get notNull() {
    this.required = true;
    return this;
  }
  get unique() {
    this.isUnique = true;
    return this;
  }
  autoIncrement() {
    if (this.type !== "serial" && this.type !== "integer" && this.type !== "bigint") {
      throw new TypeError("autoIncrement is only supported for serial, integer, and bigint columns.");
    }
    this.isAutoIncrement = true;
    return this;
  }
  get defaultNow() {
    this.hasDefault = true;
    this.defaultIsCurrentTimestamp = true;
    this.defaultValue = null;
    return this;
  }
  default(value) {
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new RangeError("Numeric SQL defaults must be finite.");
    }
    this.hasDefault = true;
    this.defaultIsCurrentTimestamp = false;
    this.defaultValue = value;
    return this;
  }
}
var t = {
  text: () => new Column("text"),
  int: () => new Column("integer"),
  bigint: () => new Column("bigint"),
  boolean: () => new Column("boolean"),
  json: () => new Column("json"),
  timestamp: () => new Column("timestamp"),
  serial: () => new Column("serial"),
  numeric: (precision = 10, scale = 2) => new Column("numeric", precision, scale)
};
// src/db/errors.ts
class DatabaseError extends Error {
  constructor(message) {
    super(message);
    this.name = "DatabaseError";
  }
}

class SqliteAdmissionTimeoutError extends DatabaseError {
  constructor() {
    super("The database write admission timed out.");
    this.name = "SqliteAdmissionTimeoutError";
  }
}

class UniqueConstraintError extends DatabaseError {
  constructor(message) {
    super(message);
    this.name = "UniqueConstraintError";
  }
}

class ForeignKeyError extends DatabaseError {
  constructor(message = "Cannot modify a record referenced by another table.") {
    super(message);
    this.name = "ForeignKeyError";
  }
}
// src/db/dialects/postgres.ts
var {sql } = globalThis.Bun;

// src/db/identifier.ts
function quoteIdentifier(value) {
  if (!value || value.includes("\x00")) {
    throw new Error("SQL identifiers must be non-empty and cannot contain NUL.");
  }
  return `"${value.replace(/"/g, '""')}"`;
}
function quoteTable(value) {
  const parts = value.split(".");
  if (parts.length > 2 || parts.some((part) => !part || part.includes("\x00"))) {
    throw new Error("Table names must be `table` or `schema.table`.");
  }
  return parts.map(quoteIdentifier).join(".");
}
function tableParts(value) {
  const parts = value.split(".");
  if (parts.length > 2 || parts.some((part) => !part || part.includes("\x00"))) {
    throw new Error("Table names must be `table` or `schema.table`.");
  }
  return parts.length === 2 ? [parts[0], parts[1]] : [undefined, parts[0]];
}

// src/db/dialects/postgres.ts
function tableFragment(schema) {
  return sql.unsafe(quoteTable(schema.table));
}
function renderDefault(column) {
  if (!column.hasDefault)
    return "";
  if (column.defaultIsCurrentTimestamp)
    return " DEFAULT CURRENT_TIMESTAMP";
  if (typeof column.defaultValue === "string") {
    return ` DEFAULT '${column.defaultValue.replace(/'/g, "''")}'`;
  }
  return ` DEFAULT ${column.defaultValue}`;
}
function renderType(column) {
  switch (column.type) {
    case "text":
      return "TEXT";
    case "integer":
      return "INTEGER";
    case "bigint":
      return "BIGINT";
    case "boolean":
      return "BOOLEAN";
    case "json":
      return "JSONB";
    case "timestamp":
      return "TIMESTAMPTZ";
    case "serial":
      return "SERIAL";
    case "numeric":
      return `NUMERIC(${column.precision ?? 10}, ${column.scale ?? 2})`;
  }
}
function renderAutoIncrement(column) {
  if (!column.isAutoIncrement || column.type === "serial")
    return "";
  return " GENERATED BY DEFAULT AS IDENTITY";
}
function renderColumn(name, column) {
  return [
    quoteIdentifier(name),
    `${renderType(column)}${renderAutoIncrement(column)}`,
    column.primaryKey ? "PRIMARY KEY" : "",
    column.required ? "NOT NULL" : "",
    column.isUnique ? "UNIQUE" : "",
    renderDefault(column).trim()
  ].filter(Boolean).join(" ");
}
function createIndexSQL(table, index) {
  return `CREATE ${index.unique ? "UNIQUE " : ""}INDEX IF NOT EXISTS ${quoteIdentifier(index.name)} ON ${quoteTable(table)} (${index.columns.map((column) => quoteIdentifier(column)).join(", ")});`;
}
async function createIndex(db, schema, index) {
  await db`${sql.unsafe(createIndexSQL(schema.table, index))}`;
}
async function getColumns(db, schema) {
  const [schemaName, tableName] = tableParts(schema.table);
  const rows = schemaName ? await db`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = ${schemaName} AND table_name = ${tableName}
      ` : await db`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = ${tableName}
      `;
  return rows.map((row) => row.column_name);
}
var postgresDialect = {
  name: "postgres",
  quoteIdentifier,
  quoteTable,
  normalizeColumnName(name) {
    return name;
  },
  buildColumn: renderColumn,
  buildColumnType(column) {
    return [
      `${renderType(column)}${renderAutoIncrement(column)}`,
      column.primaryKey ? "PRIMARY KEY" : "",
      column.required ? "NOT NULL" : "",
      column.isUnique ? "UNIQUE" : "",
      renderDefault(column).trim()
    ].filter(Boolean).join(" ");
  },
  normalizeOperator(operator) {
    return operator.toUpperCase();
  },
  async version(db) {
    const [row] = await db`SELECT version() AS version`;
    if (!row?.version)
      throw new Error("PostgreSQL did not return its version.");
    return row.version;
  },
  async createTable(db, schema) {
    for (const statement of schema.createStatements(this)) {
      await db`${sql.unsafe(statement)}`;
    }
  },
  createIndexSQL,
  createIndex,
  getColumns,
  async addColumn(db, schema, name, type) {
    await db`${sql.unsafe(`ALTER TABLE ${quoteTable(schema.table)} ADD COLUMN ${quoteIdentifier(name)} ${type}`)}`;
  },
  async dropColumn(db, schema, name) {
    await db`${sql.unsafe(`ALTER TABLE ${quoteTable(schema.table)} DROP COLUMN ${quoteIdentifier(name)}`)}`;
  },
  async upsert(db, schema, data, conflictColumn) {
    if (Object.keys(data).length === 0)
      throw new Error("Upsert requires at least one column value.");
    const [row] = await db`
      INSERT INTO ${tableFragment(schema)} ${sql(data)}
      ON CONFLICT (${sql.unsafe(quoteIdentifier(String(conflictColumn)))})
      DO UPDATE SET ${sql(data)}
      RETURNING *
    `;
    return row;
  },
  async listTables(db) {
    const rows = await db`
      SELECT tablename FROM pg_catalog.pg_tables
      WHERE schemaname = current_schema()
    `;
    return rows.map((row) => row.tablename);
  },
  async dropTable(db, schema) {
    await db`${sql.unsafe(`DROP TABLE ${quoteTable(schema.table)}`)}`;
  },
  async truncateTable(db, schema) {
    await db`${sql.unsafe(`TRUNCATE TABLE ${quoteTable(schema.table)} RESTART IDENTITY`)}`;
  },
  async getTableStats(db, schema) {
    const [schemaName, tableName] = tableParts(schema.table);
    const [count] = await db`
      SELECT COUNT(*) AS total FROM ${tableFragment(schema)}
    `;
    const relationName = quoteTable(schema.table);
    const [stats] = await db`
      SELECT
        pg_size_pretty(pg_total_relation_size(${relationName}::regclass)) AS size,
        (SELECT COUNT(*) FROM pg_indexes
         WHERE schemaname = COALESCE(${schemaName ?? null}, current_schema())
           AND tablename = ${tableName}) AS index_count
    `;
    return {
      rowCount: Number(count?.total ?? 0),
      diskSize: stats?.size ?? "unknown",
      indexCount: Number(stats?.index_count ?? 0)
    };
  },
  async getTableIndices(db, schema) {
    const [schemaName, tableName] = tableParts(schema.table);
    return schemaName ? db`
          SELECT indexname, indexdef FROM pg_indexes
          WHERE schemaname = ${schemaName} AND tablename = ${tableName}
        ` : db`
          SELECT indexname, indexdef FROM pg_indexes
          WHERE schemaname = current_schema() AND tablename = ${tableName}
        `;
  },
  async getTableSchema(db, schema) {
    const [schemaName, tableName] = tableParts(schema.table);
    return schemaName ? db`
          SELECT column_name, data_type, column_default, is_nullable
          FROM information_schema.columns
          WHERE table_schema = ${schemaName} AND table_name = ${tableName}
        ` : db`
          SELECT column_name, data_type, column_default, is_nullable
          FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = ${tableName}
        `;
  },
  async getTableData(db, schema, limit, offset) {
    return await db`
      SELECT * FROM ${tableFragment(schema)}
      LIMIT ${limit} OFFSET ${offset}
    `;
  },
  async optimize(db, schema) {
    await db.unsafe(`VACUUM ANALYZE ${quoteTable(schema.table)}`);
  }
};

// src/db/dialects/sqlite.ts
var {sql: sql2 } = globalThis.Bun;
function tableFragment2(schema) {
  return sql2.unsafe(quoteTable(schema.table));
}
var SIZE_UNITS = ["B", "KB", "MB", "GB", "TB"];
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0)
    return "0 B";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(2)} ${SIZE_UNITS[unit]}`;
}
function joinSql(fragments) {
  return fragments.reduce((left, right, index) => index === 0 ? right : sql2`${left}, ${right}`);
}
function renderDefault2(column) {
  if (!column.hasDefault)
    return "";
  if (column.defaultIsCurrentTimestamp)
    return " DEFAULT CURRENT_TIMESTAMP";
  if (typeof column.defaultValue === "string") {
    return ` DEFAULT '${column.defaultValue.replace(/'/g, "''")}'`;
  }
  if (typeof column.defaultValue === "boolean") {
    return ` DEFAULT ${column.defaultValue ? 1 : 0}`;
  }
  return ` DEFAULT ${column.defaultValue}`;
}
function renderType2(column) {
  switch (column.type) {
    case "text":
    case "json":
    case "timestamp":
      return "TEXT";
    case "integer":
    case "bigint":
    case "serial":
      return "INTEGER";
    case "boolean":
      return "INTEGER";
    case "numeric":
      return "REAL";
  }
}
function assertAutoIncrement(column) {
  if (column.isAutoIncrement && !column.primaryKey) {
    throw new Error("SQLite AUTOINCREMENT requires the column to be the primary key.");
  }
}
function renderPrimaryKey(column) {
  if (!column.primaryKey)
    return "";
  return column.isAutoIncrement ? "PRIMARY KEY AUTOINCREMENT" : "PRIMARY KEY";
}
function renderColumn2(name, column) {
  assertAutoIncrement(column);
  return [
    quoteIdentifier(name),
    renderType2(column),
    renderPrimaryKey(column),
    column.required ? "NOT NULL" : "",
    column.isUnique ? "UNIQUE" : "",
    renderDefault2(column).trim()
  ].filter(Boolean).join(" ");
}
function createIndexSQL2(table, index) {
  const [database, tableName] = tableParts(table);
  const indexName = database ? `${quoteIdentifier(database)}.${quoteIdentifier(index.name)}` : quoteIdentifier(index.name);
  return `CREATE ${index.unique ? "UNIQUE " : ""}INDEX IF NOT EXISTS ${indexName} ON ${quoteIdentifier(tableName)} (${index.columns.map((column) => quoteIdentifier(column)).join(", ")});`;
}
async function createIndex2(db, schema, index) {
  await db`${sql2.unsafe(createIndexSQL2(schema.table, index))}`;
}
async function getColumns2(db, schema) {
  const [database, table] = tableParts(schema.table);
  const pragmaDatabase = database ? `${quoteIdentifier(database)}.` : "";
  const rows = await db`${sql2.unsafe(`PRAGMA ${pragmaDatabase}table_info(${quoteIdentifier(table)})`)}`;
  return rows.map((row) => row.name);
}
var sqliteDialect = {
  name: "sqlite",
  quoteIdentifier,
  quoteTable,
  normalizeColumnName(name) {
    return name.toLowerCase();
  },
  buildColumn: renderColumn2,
  buildColumnType(column) {
    assertAutoIncrement(column);
    return [
      renderType2(column),
      renderPrimaryKey(column),
      column.required ? "NOT NULL" : "",
      column.isUnique ? "UNIQUE" : "",
      renderDefault2(column).trim()
    ].filter(Boolean).join(" ");
  },
  normalizeOperator(operator) {
    return operator.toUpperCase() === "ILIKE" ? "LIKE" : operator.toUpperCase();
  },
  async version(db) {
    const [row] = await db`SELECT sqlite_version() AS version`;
    if (!row?.version)
      throw new Error("SQLite did not return its version.");
    return row.version;
  },
  async createTable(db, schema) {
    for (const statement of schema.createStatements(this)) {
      await db`${sql2.unsafe(statement)}`;
    }
  },
  createIndexSQL: createIndexSQL2,
  createIndex: createIndex2,
  getColumns: getColumns2,
  async addColumn(db, schema, name, type) {
    if (/\bPRIMARY KEY\b|\bUNIQUE\b/i.test(type)) {
      throw new Error("SQLite cannot add PRIMARY KEY or UNIQUE constraints with ADD COLUMN; rebuild the table instead.");
    }
    await db`${sql2.unsafe(`ALTER TABLE ${quoteTable(schema.table)} ADD COLUMN ${quoteIdentifier(name)} ${type}`)}`;
  },
  async dropColumn(db, schema, name) {
    await db`${sql2.unsafe(`ALTER TABLE ${quoteTable(schema.table)} DROP COLUMN ${quoteIdentifier(name)}`)}`;
  },
  async upsert(db, schema, data, conflictColumn) {
    const keys = Object.keys(data);
    if (keys.length === 0)
      throw new Error("Upsert requires at least one column value.");
    const conflictName = String(conflictColumn);
    const updates = keys.filter((key) => key !== conflictName);
    const updateNames = updates.length ? updates : [conflictName];
    const assignments = joinSql(updateNames.map((name) => sql2`${sql2.unsafe(quoteIdentifier(name))} = excluded.${sql2.unsafe(quoteIdentifier(name))}`));
    const [row] = await db`
      INSERT INTO ${tableFragment2(schema)} ${sql2(data)}
      ON CONFLICT (${sql2.unsafe(quoteIdentifier(conflictName))})
      DO UPDATE SET ${assignments}
      RETURNING *
    `;
    return row;
  },
  async listTables(db) {
    const rows = await db`
      SELECT name FROM sqlite_schema
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    `;
    return rows.map((row) => row.name);
  },
  async dropTable(db, schema) {
    await db`${sql2.unsafe(`DROP TABLE ${quoteTable(schema.table)}`)}`;
  },
  async truncateTable(db, schema) {
    await db.begin(async (tx) => {
      await tx`${sql2.unsafe(`DELETE FROM ${quoteTable(schema.table)}`)}`;
      const [database, table] = tableParts(schema.table);
      const quotedDatabase = quoteIdentifier(database ?? "main");
      const [sequenceTable] = await tx`${sql2.unsafe(`SELECT name FROM ${quotedDatabase}.sqlite_schema WHERE type = 'table' AND name = 'sqlite_sequence'`)}`;
      if (sequenceTable) {
        await tx`${sql2.unsafe(`DELETE FROM ${quotedDatabase}.sqlite_sequence WHERE name = `)}${table}`;
      }
    });
  },
  async getTableStats(db, schema) {
    const [database, table] = tableParts(schema.table);
    const [count] = await db`
      SELECT COUNT(*) AS total FROM ${tableFragment2(schema)}
    `;
    const pragmaDatabase = database ? `${quoteIdentifier(database)}.` : "";
    const indices = await db`${sql2.unsafe(`PRAGMA ${pragmaDatabase}index_list(${quoteIdentifier(table)})`)}`;
    const [pageCount] = await db`
      ${sql2.unsafe("PRAGMA page_count")}
    `;
    const [pageSize] = await db`
      ${sql2.unsafe("PRAGMA page_size")}
    `;
    return {
      rowCount: Number(count?.total ?? 0),
      diskSize: formatBytes(Number(pageCount?.page_count ?? 0) * Number(pageSize?.page_size ?? 0)),
      indexCount: indices.length
    };
  },
  async getTableIndices(db, schema) {
    const [database, table] = tableParts(schema.table);
    const pragmaDatabase = database ? `${quoteIdentifier(database)}.` : "";
    const indices = await db`${sql2.unsafe(`PRAGMA ${pragmaDatabase}index_list(${quoteIdentifier(table)})`)}`;
    const rows = [];
    for (const index of indices) {
      const info = await db`${sql2.unsafe(`PRAGMA ${pragmaDatabase}index_info(${quoteIdentifier(String(index.name))})`)}`;
      rows.push({
        ...index,
        columns: info.map((column) => column.name).filter((name) => typeof name === "string")
      });
    }
    return rows;
  },
  async getTableSchema(db, schema) {
    const [database, table] = tableParts(schema.table);
    const pragmaDatabase = database ? `${quoteIdentifier(database)}.` : "";
    return db`${sql2.unsafe(`PRAGMA ${pragmaDatabase}table_info(${quoteIdentifier(table)})`)}`;
  },
  async getTableData(db, schema, limit, offset) {
    return await db`
      SELECT * FROM ${tableFragment2(schema)}
      LIMIT ${limit} OFFSET ${offset}
    `;
  },
  async optimize(db) {
    await db`${sql2.unsafe("PRAGMA optimize")}`;
    await db`${sql2.unsafe("VACUUM")}`;
  }
};

// src/db/dialects/mysql.ts
var {sql: sql3 } = globalThis.Bun;
var quoteIdentifier2 = (name) => {
  if (!name || name.includes("\x00")) {
    throw new Error("SQL identifiers must be non-empty and cannot contain NUL.");
  }
  return "`" + name.replace(/`/g, "``") + "`";
};
var quoteTable2 = (value) => {
  const parts = value.split(".");
  if (parts.length > 2 || parts.some((part) => !part || part.includes("\x00")))
    throw new Error("Table names must be a table name or a schema-qualified table name.");
  return parts.map(quoteIdentifier2).join(".");
};
var tableFragment3 = (schema) => sql3.unsafe(quoteTable2(schema.table));
function renderType3(column) {
  switch (column.type) {
    case "text":
      return "TEXT";
    case "integer":
      return "INT";
    case "bigint":
      return "BIGINT";
    case "boolean":
      return "BOOLEAN";
    case "json":
      return "JSON";
    case "timestamp":
      return "DATETIME(3)";
    case "serial":
      return "BIGINT AUTO_INCREMENT";
    case "numeric":
      return `DECIMAL(${column.precision ?? 10}, ${column.scale ?? 2})`;
  }
}
function renderDefault3(column) {
  if (!column.hasDefault)
    return "";
  if (column.defaultIsCurrentTimestamp)
    return " DEFAULT CURRENT_TIMESTAMP";
  if (typeof column.defaultValue === "string")
    return ` DEFAULT '${column.defaultValue.replace(/'/g, "''")}'`;
  if (typeof column.defaultValue === "boolean")
    return ` DEFAULT ${column.defaultValue ? 1 : 0}`;
  return ` DEFAULT ${column.defaultValue}`;
}
function renderAutoIncrement2(column) {
  if (!column.isAutoIncrement || column.type === "serial")
    return "";
  return " AUTO_INCREMENT";
}
function renderColumn3(name, column) {
  return [
    quoteIdentifier2(name),
    `${renderType3(column)}${renderAutoIncrement2(column)}`,
    column.primaryKey ? "PRIMARY KEY" : "",
    column.required ? "NOT NULL" : "",
    column.isUnique ? "UNIQUE" : "",
    renderDefault3(column).trim()
  ].filter(Boolean).join(" ");
}
function createIndexSQL3(table, index) {
  return `CREATE ${index.unique ? "UNIQUE " : ""}INDEX ${quoteIdentifier2(index.name)} ON ${quoteTable2(table)} (${index.columns.map((column) => quoteIdentifier2(column)).join(", ")});`;
}
async function createIndex3(db, schema, index) {
  const [database, table] = tableParts(schema.table);
  const existing = database ? await db`SELECT 1 FROM information_schema.statistics WHERE table_schema = ${database} AND table_name = ${table} AND index_name = ${index.name} LIMIT 1` : await db`SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ${table} AND index_name = ${index.name} LIMIT 1`;
  if (existing.length > 0)
    return;
  await db`${sql3.unsafe(createIndexSQL3(schema.table, index))}`;
}
async function getColumns3(db, schema) {
  const [database, table] = tableParts(schema.table);
  const rows = database ? await db`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ${database} AND table_name = ${table}` : await db`SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table}`;
  return rows.map((row) => row.COLUMN_NAME);
}
function makeMysqlDialect(name) {
  return {
    name,
    quoteIdentifier: quoteIdentifier2,
    quoteTable: quoteTable2,
    normalizeColumnName(name) {
      return name.toLowerCase();
    },
    buildColumn: renderColumn3,
    buildColumnType(column) {
      return [
        `${renderType3(column)}${renderAutoIncrement2(column)}`,
        column.primaryKey ? "PRIMARY KEY" : "",
        column.required ? "NOT NULL" : "",
        column.isUnique ? "UNIQUE" : "",
        renderDefault3(column).trim()
      ].filter(Boolean).join(" ");
    },
    normalizeOperator(operator) {
      return operator.toUpperCase() === "ILIKE" ? "LIKE" : operator.toUpperCase();
    },
    async version(db) {
      const [row] = await db`SELECT VERSION() AS version`;
      if (!row?.version)
        throw new Error("MySQL-compatible server did not return its version.");
      return row.version;
    },
    async createTable(db, schema) {
      await db`${sql3.unsafe(schema.createTableSQL(this))}`;
      for (const index of schema.indices) {
        await createIndex3(db, schema, index);
      }
    },
    createIndexSQL: createIndexSQL3,
    createIndex: createIndex3,
    getColumns: getColumns3,
    async addColumn(db, schema, name, type) {
      await db`${sql3.unsafe(`ALTER TABLE ${quoteTable2(schema.table)} ADD COLUMN ${quoteIdentifier2(name)} ${type}`)}`;
    },
    async dropColumn(db, schema, name) {
      await db`${sql3.unsafe(`ALTER TABLE ${quoteTable2(schema.table)} DROP COLUMN ${quoteIdentifier2(name)}`)}`;
    },
    async upsert(db, schema, data, conflictColumn) {
      const keys = Object.keys(data);
      if (!keys.length)
        throw new Error("Upsert requires at least one column value.");
      const updates = keys.filter((key) => key !== String(conflictColumn));
      const assignments = updates.length ? updates.map((key) => `${quoteIdentifier2(key)} = VALUES(${quoteIdentifier2(key)})`).join(", ") : `${quoteIdentifier2(String(conflictColumn))} = VALUES(${quoteIdentifier2(String(conflictColumn))})`;
      await db`INSERT INTO ${tableFragment3(schema)} ${sql3(data)} ON DUPLICATE KEY UPDATE ${sql3.unsafe(assignments)}`;
      const key = data[conflictColumn];
      if (key === undefined)
        return;
      const [row] = await db`SELECT * FROM ${tableFragment3(schema)} WHERE ${sql3.unsafe(quoteIdentifier2(String(conflictColumn)))} = ${key} LIMIT 1`;
      return row;
    },
    async listTables(db) {
      const rows = await db`SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'`;
      return rows.map((row) => row.TABLE_NAME);
    },
    async dropTable(db, schema) {
      await db`${sql3.unsafe(`DROP TABLE ${quoteTable2(schema.table)}`)}`;
    },
    async truncateTable(db, schema) {
      await db`${sql3.unsafe(`TRUNCATE TABLE ${quoteTable2(schema.table)}`)}`;
    },
    async getTableStats(db, schema) {
      const [database, table] = tableParts(schema.table);
      const [count] = await db`SELECT COUNT(*) AS total FROM ${tableFragment3(schema)}`;
      const [stats] = database ? await db`SELECT data_length + index_length AS size, (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = ${database} AND table_name = ${table}) AS index_count FROM information_schema.tables WHERE table_schema = ${database} AND table_name = ${table}` : await db`SELECT data_length + index_length AS size, (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ${table}) AS index_count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ${table}`;
      return {
        rowCount: Number(count?.total ?? 0),
        diskSize: stats?.size == null ? "unknown" : `${stats.size} bytes`,
        indexCount: Number(stats?.index_count ?? 0)
      };
    },
    async getTableIndices(db, schema) {
      const [database, table] = tableParts(schema.table);
      return database ? db`SELECT * FROM information_schema.statistics WHERE table_schema = ${database} AND table_name = ${table}` : db`SELECT * FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ${table}`;
    },
    async getTableSchema(db, schema) {
      const [database, table] = tableParts(schema.table);
      return database ? db`SELECT column_name, column_type, column_default, is_nullable FROM information_schema.columns WHERE table_schema = ${database} AND table_name = ${table}` : db`SELECT column_name, column_type, column_default, is_nullable FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table}`;
    },
    async getTableData(db, schema, limit, offset) {
      return db`SELECT * FROM ${tableFragment3(schema)} LIMIT ${limit} OFFSET ${offset}`;
    },
    async optimize(db, schema) {
      await db`${sql3.unsafe(`OPTIMIZE TABLE ${quoteTable2(schema.table)}`)}`;
    }
  };
}
var mysqlDialect = makeMysqlDialect("mysql");
var mariadbDialect = makeMysqlDialect("mariadb");

// src/db/dialects/registry.ts
var dialects = {
  sqlite: sqliteDialect,
  postgres: postgresDialect,
  mysql: mysqlDialect,
  mariadb: mariadbDialect
};
function getDialect(name) {
  const adapter = dialects[name];
  if (!adapter)
    throw new Error(`Unsupported database dialect: ${name}`);
  return adapter;
}

// src/db/inspector.ts
class DbInspector {
  db;
  schema;
  constructor(db, schema) {
    this.db = db;
    this.schema = schema;
  }
  listTables() {
    return this.schema.dialect.listTables(this.db);
  }
  dropTable() {
    return this.schema.dialect.dropTable(this.db, this.schema);
  }
  truncateTable() {
    return this.schema.dialect.truncateTable(this.db, this.schema);
  }
  getTableStats() {
    return this.schema.dialect.getTableStats(this.db, this.schema);
  }
  getTableIndices() {
    return this.schema.dialect.getTableIndices(this.db, this.schema);
  }
  getTableSchema() {
    return this.schema.dialect.getTableSchema(this.db, this.schema);
  }
  getTableData(limit = 50, offset = 0) {
    if (!Number.isSafeInteger(limit) || limit < 0) {
      throw new RangeError("Limit must be a non-negative safe integer.");
    }
    if (!Number.isSafeInteger(offset) || offset < 0) {
      throw new RangeError("Offset must be a non-negative safe integer.");
    }
    return this.schema.dialect.getTableData(this.db, this.schema, limit, offset);
  }
  optimize() {
    return this.schema.dialect.optimize(this.db, this.schema);
  }
  static sqlite(db, schema) {
    return new DbInspector(db, schema.withDialect(getDialect("sqlite")));
  }
  static postgres(db, schema) {
    return new DbInspector(db, schema.withDialect(getDialect("postgres")));
  }
}
// src/db/repository.ts
var {sql: sql4 } = globalThis.Bun;

// src/db/dialects/sqlite-transaction.ts
import { AsyncLocalStorage as AsyncLocalStorage3 } from "async_hooks";
import { realpathSync } from "fs";
import { resolve as resolve2 } from "path";
function checkSqliteAdmission(budget) {
  if (budget.signal?.aborted)
    throw new DOMException("The operation was aborted.", "AbortError");
  if (performance.now() >= budget.deadline)
    throw new SqliteAdmissionTimeoutError;
}
async function waitForSqliteAdmission(promise, budget) {
  checkSqliteAdmission(budget);
  await new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      budget.signal?.removeEventListener("abort", aborted);
    };
    const aborted = () => {
      cleanup();
      reject(new DOMException("The operation was aborted.", "AbortError"));
    };
    const scheduleTimeout = () => {
      const remaining = budget.deadline - performance.now();
      if (remaining <= 0) {
        cleanup();
        reject(new SqliteAdmissionTimeoutError);
        return;
      }
      timer = setTimeout(scheduleTimeout, Math.min(remaining, 2147483647));
    };
    scheduleTimeout();
    budget.signal?.addEventListener("abort", aborted, { once: true });
    promise.then(() => {
      cleanup();
      resolve();
    }, (error) => {
      cleanup();
      reject(error);
    });
    if (budget.signal?.aborted)
      aborted();
  });
  checkSqliteAdmission(budget);
}
var queues = new Map;
var scopedIdentities = new WeakMap;
var activeIdentities = new AsyncLocalStorage3;
var connectionIdentities = new WeakMap;
var nextConnectionIdentity = 1;
function connectionIdentity(db) {
  let identity = connectionIdentities.get(db);
  if (identity === undefined) {
    identity = nextConnectionIdentity++;
    connectionIdentities.set(db, identity);
  }
  return `sqlite-memory:${identity}`;
}
async function sqliteDatabaseIdentity(db) {
  const scoped = scopedIdentities.get(db);
  if (scoped)
    return scoped;
  const databases = await db`PRAGMA database_list`;
  const primary = databases.find((database) => database.name === "main");
  if (!primary?.file)
    return connectionIdentity(db);
  let filename;
  try {
    filename = realpathSync(primary.file);
  } catch {
    filename = resolve2(primary.file);
  }
  return `sqlite-file:${filename}`;
}
async function withSqliteImmediateLock(db, callback, budget) {
  if (budget)
    checkSqliteAdmission(budget);
  const identity = await sqliteDatabaseIdentity(db);
  if (budget)
    checkSqliteAdmission(budget);
  const inherited = activeIdentities.getStore();
  if (inherited?.has(identity)) {
    throw new Error("Cannot start a nested immediate transaction for the same SQLite database.");
  }
  let entry = queues.get(identity);
  if (!entry) {
    entry = { tail: Promise.resolve(), users: 0 };
    queues.set(identity, entry);
  }
  entry.users += 1;
  const previous = entry.tail;
  let release;
  const turn = new Promise((resolveTurn) => {
    release = resolveTurn;
  });
  entry.tail = previous.then(() => turn);
  try {
    if (budget)
      await waitForSqliteAdmission(previous, budget);
    else
      await previous;
    const active = new Set(inherited ?? []);
    active.add(identity);
    return await activeIdentities.run(active, async () => callback(identity));
  } finally {
    release();
    entry.users -= 1;
    if (entry.users === 0 && queues.get(identity) === entry) {
      queues.delete(identity);
    }
  }
}
function registerSqliteTransactionContext(db, identity) {
  scopedIdentities.set(db, identity);
}

// src/db/repository.ts
var ORDER_DIRECTIONS = {
  asc: "ASC",
  desc: "DESC"
};
function normalizeDirection(direction) {
  const requested = direction === undefined ? "asc" : String(direction).toLowerCase();
  const normalized = ORDER_DIRECTIONS[requested];
  if (!normalized) {
    throw new TypeError(`Unsupported order direction: ${String(direction)}. Use "asc" or "desc".`);
  }
  return normalized;
}
var ALLOWED_OPERATORS = new Set([
  "=",
  "!=",
  "<",
  "<=",
  ">",
  ">=",
  "LIKE",
  "ILIKE",
  "IS",
  "IS NOT",
  "IN",
  "NOT IN"
]);

class DbRepository {
  db;
  schema;
  constructor(db, schema) {
    this.db = db;
    this.schema = schema;
  }
  get dialect() {
    return this.schema.dialect;
  }
  get inspect() {
    return new DbInspector(this.db, this.schema);
  }
  withContext(context) {
    return new DbRepository(context, this.schema);
  }
  create() {
    return this.dialect.createTable(this.db, this.schema);
  }
  testConnection() {
    return this.dialect.version(this.db);
  }
  async syncColumns(allowDrop = false) {
    const actualColumns = await this.dialect.getColumns(this.db, this.schema);
    const actualByName = new Map(actualColumns.map((name) => [
      this.dialect.normalizeColumnName(name),
      name
    ]));
    const desired = this.schema.columnDefinitions();
    const desiredNames = Object.keys(desired);
    const desiredNormalized = new Set(desiredNames.map((name) => this.dialect.normalizeColumnName(name)));
    for (const name of desiredNames) {
      if (!actualByName.has(this.dialect.normalizeColumnName(name))) {
        await this.dialect.addColumn(this.db, this.schema, name, desired[name]);
      }
    }
    if (allowDrop) {
      for (const [normalizedName, name] of actualByName) {
        if (!desiredNormalized.has(normalizedName)) {
          await this.dialect.dropColumn(this.db, this.schema, name);
        }
      }
    }
  }
  identifier(name) {
    return sql4.unsafe(this.dialect.quoteIdentifier(name));
  }
  get table() {
    return sql4.unsafe(this.dialect.quoteTable(this.schema.table));
  }
  joinSql(fragments, separator) {
    if (fragments.length === 0)
      return sql4``;
    return fragments.slice(1).reduce((joined, fragment) => sql4`${joined}${separator}${fragment}`, fragments[0]);
  }
  buildWhere(where = {}) {
    const knownColumns = new Set(this.schema.entries().map(([name]) => name));
    const fragments = Object.entries(where).map(([key, condition]) => {
      if (!knownColumns.has(key)) {
        throw new TypeError(`Unknown column '${key}' on table '${this.schema.table}'.`);
      }
      if (condition !== null && typeof condition === "object" && "operator" in condition && "value" in condition) {
        const requestedOperator = String(condition.operator).toUpperCase();
        if (!ALLOWED_OPERATORS.has(requestedOperator)) {
          throw new TypeError(`Unsupported SQL operator: ${requestedOperator}`);
        }
        const operator = this.dialect.normalizeOperator(requestedOperator);
        const value = condition.value;
        if (operator === "IN" || operator === "NOT IN") {
          if (!Array.isArray(value)) {
            throw new TypeError(`${operator} requires an array value.`);
          }
          if (value.length === 0)
            return operator === "IN" ? sql4`1=0` : sql4`1=1`;
          const values = this.joinSql(value.map((item) => sql4`${item}`), sql4`, `);
          return sql4`${this.identifier(key)} ${sql4.unsafe(operator)} (${values})`;
        }
        if (value === null && (operator === "=" || operator === "IS")) {
          return sql4`${this.identifier(key)} IS NULL`;
        }
        if (value === null && (operator === "!=" || operator === "IS NOT")) {
          return sql4`${this.identifier(key)} IS NOT NULL`;
        }
        return sql4`${this.identifier(key)} ${sql4.unsafe(operator)} ${value}`;
      }
      return condition === null ? sql4`${this.identifier(key)} IS NULL` : sql4`${this.identifier(key)} = ${condition}`;
    });
    return fragments.length ? this.joinSql(fragments, sql4` AND `) : sql4`1=1`;
  }
  async insertMany(rows) {
    if (this.dialect.name !== "sqlite") {
      throw new TypeError("insertMany is supported only by the SQLite dialect.");
    }
    if (!Array.isArray(rows)) {
      throw new TypeError("insertMany expects an array of plain records.");
    }
    if (rows.length === 0)
      return 0;
    const knownColumns = new Set(this.schema.entries().map(([name]) => name));
    let columns;
    const values = [];
    for (let rowIndex = 0;rowIndex < rows.length; rowIndex += 1) {
      if (!Object.prototype.hasOwnProperty.call(rows, rowIndex)) {
        throw new TypeError("insertMany does not accept sparse arrays.");
      }
      const row = rows[rowIndex];
      if (row === null || typeof row !== "object" || Array.isArray(row) || Object.getPrototypeOf(row) !== Object.prototype && Object.getPrototypeOf(row) !== null) {
        throw new TypeError(`insertMany row ${rowIndex} must be a plain record.`);
      }
      const keys = Object.keys(row);
      if (keys.length === 0) {
        throw new TypeError("insertMany rows must provide at least one column.");
      }
      if (!columns) {
        columns = [...keys].sort();
      } else if (keys.length !== columns.length || keys.some((key) => !columns.includes(key))) {
        throw new TypeError("insertMany rows must provide the same column set.");
      }
      for (const key of keys) {
        if (!knownColumns.has(key)) {
          throw new TypeError(`Unknown column '${key}' on table '${this.schema.table}'.`);
        }
        const descriptor = Object.getOwnPropertyDescriptor(row, key);
        if (!descriptor || !("value" in descriptor)) {
          throw new TypeError(`insertMany column '${key}' must be a data property.`);
        }
        if (descriptor.value === undefined) {
          throw new TypeError(`insertMany column '${key}' cannot be undefined.`);
        }
      }
      values.push(columns.map((key) => row[key]));
    }
    if (rows.length * columns.length > 999) {
      throw new RangeError("insertMany is limited to 999 bound values per call.");
    }
    const columnList = this.joinSql(columns.map((name) => this.identifier(name)), sql4`, `);
    const valueRows = values.map((row) => sql4`(${this.joinSql(row.map((value) => sql4`${value}`), sql4`, `)})`);
    const statement = async (client) => {
      const returned = await client`
        INSERT OR ABORT INTO ${this.table} (${columnList})
        VALUES ${this.joinSql(valueRows, sql4`, `)}
        RETURNING 1 AS inserted
      `;
      if (returned.length !== rows.length) {
        throw new DatabaseError(`SQLite inserted ${returned.length} of ${rows.length} requested records.`);
      }
      return returned.length;
    };
    const transactionClient = this.db;
    try {
      if (typeof transactionClient.savepoint === "function") {
        return await transactionClient.savepoint((savepoint) => statement(savepoint));
      }
      return await this.db.begin((transaction) => statement(transaction));
    } catch (error) {
      this.handleDbError(error);
    }
  }
  async insert(data) {
    try {
      if (this.dialect.name === "mysql" || this.dialect.name === "mariadb") {
        const result = Object.keys(data).length === 0 ? await this.db`INSERT INTO ${this.table} () VALUES ()` : await this.db`INSERT INTO ${this.table} ${sql4(data)}`;
        const [primaryKey] = this.schema.entries().find(([, column]) => column.primaryKey) ?? [];
        if (!primaryKey)
          return;
        const suppliedKey = data[primaryKey];
        const key = suppliedKey ?? result.lastInsertRowid;
        if (key == null || suppliedKey === undefined && key === 0)
          return;
        const [row] = await this.db`SELECT * FROM ${this.table} WHERE ${this.identifier(primaryKey)} = ${key} LIMIT 1`;
        return row;
      }
      const [row] = Object.keys(data).length === 0 ? await this.db`INSERT INTO ${this.table} DEFAULT VALUES RETURNING *` : await this.db`INSERT INTO ${this.table} ${sql4(data)} RETURNING *`;
      return row;
    } catch (error) {
      this.handleDbError(error);
    }
  }
  async upsert(data, conflictColumn) {
    try {
      return await this.dialect.upsert(this.db, this.schema, data, conflictColumn);
    } catch (error) {
      this.handleDbError(error);
    }
  }
  async find(where) {
    const [row] = await this.db`
      SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} LIMIT 1
    `;
    return row ?? null;
  }
  async findAll(where) {
    return where && Object.keys(where).length ? await this.db`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)}` : await this.db`SELECT * FROM ${this.table}`;
  }
  async findMany(options = {}) {
    const { where, orderBy, limit } = options;
    const knownColumns = new Set(this.schema.entries().map(([name]) => name));
    for (const column of Object.keys(where ?? {})) {
      if (!knownColumns.has(column)) {
        throw new TypeError(`Unknown column '${column}' on table '${this.schema.table}'.`);
      }
    }
    let ordering = sql4``;
    if (orderBy) {
      if (!knownColumns.has(orderBy.column)) {
        throw new TypeError(`Unknown column '${String(orderBy.column)}' on table '${this.schema.table}'.`);
      }
      ordering = sql4` ORDER BY ${this.identifier(orderBy.column)} ${sql4.unsafe(normalizeDirection(orderBy.direction))}`;
    }
    if (limit !== undefined && (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1)) {
      throw new RangeError("Limit must be a positive safe integer.");
    }
    const filtering = where && Object.keys(where).length ? sql4` WHERE ${this.buildWhere(where)}` : sql4``;
    const limiting = limit === undefined ? sql4`` : sql4` LIMIT ${limit}`;
    return await this.db`
      SELECT * FROM ${this.table}${filtering}${ordering}${limiting}
    `;
  }
  async count(where) {
    const [row] = where && Object.keys(where).length ? await this.db`SELECT COUNT(*) AS total FROM ${this.table} WHERE ${this.buildWhere(where)}` : await this.db`SELECT COUNT(*) AS total FROM ${this.table}`;
    return Number(row?.total ?? 0);
  }
  async exists(where) {
    const [row] = await this.db`
      SELECT 1 FROM ${this.table} WHERE ${this.buildWhere(where)} LIMIT 1
    `;
    return row !== undefined;
  }
  async paginate(page, limit, where) {
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new RangeError("Page must be a positive safe integer.");
    }
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new RangeError("Limit must be a positive safe integer.");
    }
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset)) {
      throw new RangeError("Pagination offset exceeds the safe integer range.");
    }
    return where && Object.keys(where).length ? await this.db`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} LIMIT ${limit} OFFSET ${offset}` : await this.db`SELECT * FROM ${this.table} LIMIT ${limit} OFFSET ${offset}`;
  }
  async update(where, data) {
    try {
      if (Object.keys(where ?? {}).length === 0) {
        throw new DatabaseError("Refusing to update rows without a WHERE condition.");
      }
      if (Object.keys(data).length === 0) {
        throw new DatabaseError("Refusing to run an UPDATE with no values.");
      }
      if (this.dialect.name === "mysql" || this.dialect.name === "mariadb") {
        return await this.db.begin(async (tx) => {
          const rows = await tx`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} FOR UPDATE`;
          await tx`UPDATE ${this.table} SET ${sql4(data)} WHERE ${this.buildWhere(where)}`;
          return rows.map((row) => ({ ...row, ...data }));
        });
      }
      return await this.db`
        UPDATE ${this.table} SET ${sql4(data)}
        WHERE ${this.buildWhere(where)} RETURNING *
      `;
    } catch (error) {
      this.handleDbError(error);
    }
  }
  async delete(where) {
    try {
      if (Object.keys(where ?? {}).length === 0) {
        throw new DatabaseError("Refusing to delete rows without a WHERE condition.");
      }
      if (this.dialect.name === "mysql" || this.dialect.name === "mariadb") {
        return await this.db.begin(async (tx) => {
          const rows = await tx`SELECT * FROM ${this.table} WHERE ${this.buildWhere(where)} FOR UPDATE`;
          await tx`DELETE FROM ${this.table} WHERE ${this.buildWhere(where)}`;
          return rows;
        });
      }
      return await this.db`
        DELETE FROM ${this.table} WHERE ${this.buildWhere(where)} RETURNING *
      `;
    } catch (error) {
      this.handleDbError(error);
    }
  }
  async transaction(callback, options) {
    try {
      if (options !== undefined) {
        if (options === null || typeof options !== "object") {
          throw new TypeError("Transaction options must be an object.");
        }
        if (options.sqliteMode !== undefined && options.sqliteMode !== "deferred" && options.sqliteMode !== "immediate") {
          throw new TypeError('Unsupported SQLite transaction mode. Use "deferred" or "immediate".');
        }
        if (options.sqliteMode !== undefined && this.dialect.name !== "sqlite") {
          throw new TypeError("SQLite transaction modes are supported only by the SQLite dialect.");
        }
        if (options.sqliteBusyRetry !== undefined) {
          const retry = options.sqliteBusyRetry;
          if (!retry || typeof retry !== "object" || !Number.isSafeInteger(retry.timeoutMs) || retry.timeoutMs <= 0 || retry.signal !== undefined && !(retry.signal instanceof AbortSignal)) {
            throw new TypeError("SQLite busy retry requires a positive safe integer timeoutMs and an optional AbortSignal.");
          }
          if (options.sqliteMode !== "immediate" || this.dialect.name !== "sqlite") {
            throw new TypeError('SQLite busy retry requires the SQLite dialect and sqliteMode "immediate".');
          }
        }
      }
      const run = (tx) => callback(this.withContext(tx), tx);
      if (options?.sqliteMode === "immediate") {
        const retry = options.sqliteBusyRetry;
        const budget = retry ? { deadline: performance.now() + retry.timeoutMs, signal: retry.signal } : undefined;
        return await withSqliteImmediateLock(this.db, (identity) => (async () => {
          let delay = 1;
          while (true) {
            if (budget) {
              checkSqliteAdmission(budget);
              const [setting] = await this.db`PRAGMA busy_timeout`;
              if (!setting || Number(setting.timeout) !== 0) {
                throw new TypeError("SQLite busy retry requires an effective busy_timeout of zero.");
              }
              checkSqliteAdmission(budget);
            }
            let entered = false;
            try {
              return await this.db.begin("IMMEDIATE", async (tx) => {
                entered = true;
                registerSqliteTransactionContext(tx, identity);
                return run(tx);
              });
            } catch (error) {
              if (!budget || entered || !(error instanceof Error) || !(("code" in error) && error.code === "SQLITE_BUSY") || !(("errno" in error) && error.errno === 5))
                throw error;
              checkSqliteAdmission(budget);
              await waitForSqliteAdmission(new Promise((resolve) => setTimeout(resolve, delay)), budget);
              delay = Math.min(delay * 2, 50);
            }
          }
        })(), budget);
      }
      if (options?.sqliteMode === "deferred") {
        return await this.db.begin("DEFERRED", run);
      }
      return await this.db.begin(run);
    } catch (error) {
      this.handleDbError(error);
    }
  }
  handleDbError(error) {
    const message = error instanceof Error ? error.message : String(error);
    const normalized = message.toLowerCase();
    if (normalized.includes("unique constraint failed") || normalized.includes("duplicate key value violates unique constraint") || normalized.includes("duplicate entry")) {
      throw new UniqueConstraintError(`A record with this unique value already exists in ${this.schema.table}.`);
    }
    if (normalized.includes("foreign key constraint failed") || normalized.includes("violates foreign key constraint") || normalized.includes("foreign key constraint fails")) {
      throw new ForeignKeyError("Cannot delete or update this record because it is referenced by another table.");
    }
    if (normalized.includes("database is locked") || normalized.includes("sqlite_busy")) {
      throw new DatabaseError("The database is busy. Please retry the operation.");
    }
    throw error;
  }
}
// src/db/mapped-repository.ts
class DbRowDecodeError extends Error {
  operation;
  rowIndex;
  constructor(operation, rowIndex) {
    super(`Failed to decode database row for ${operation}${rowIndex === undefined ? "" : ` at index ${rowIndex}`}.`);
    this.operation = operation;
    this.rowIndex = rowIndex;
    this.name = "DbRowDecodeError";
  }
}
function isThenable(value) {
  return (typeof value === "object" && value !== null || typeof value === "function") && typeof value.then === "function";
}
function createView(raw, decode, state, scoped, isActive) {
  const assertActive = () => {
    if (scoped && !isActive()) {
      throw new Error("Mapped transaction repository is no longer active.");
    }
  };
  const decodeOne = (row, operation, rowIndex) => {
    try {
      const result = decode(row);
      if (isThenable(result)) {
        Promise.resolve(result).catch(() => {
          return;
        });
        throw new TypeError("Async row decoders are not supported.");
      }
      return result;
    } catch {
      const error = new DbRowDecodeError(operation, rowIndex);
      if (operation === "insert" || operation === "upsert" || operation === "update" || operation === "delete") {
        state.writeDecodeError ??= error;
      }
      throw error;
    }
  };
  const decodeList = (rows, operation) => rows.map((row, index) => decodeOne(row, operation, index));
  const directWrite = (action) => {
    assertActive();
    if (scoped)
      return action(raw);
    return raw.transaction((transactionRaw) => action(transactionRaw));
  };
  const view = {
    async find(where) {
      assertActive();
      const row = await raw.find(where);
      return row === null ? null : decodeOne(row, "find");
    },
    async findAll(where) {
      assertActive();
      return decodeList(await raw.findAll(where), "findAll");
    },
    async findMany(options) {
      assertActive();
      return decodeList(await raw.findMany(options), "findMany");
    },
    async paginate(page, limit, where) {
      assertActive();
      return decodeList(await raw.paginate(page, limit, where), "paginate");
    },
    insert(data) {
      return directWrite(async (repository) => {
        const row = await repository.insert(data);
        return row === undefined ? undefined : decodeOne(row, "insert");
      });
    },
    upsert(data, conflictColumn) {
      return directWrite(async (repository) => {
        const row = await repository.upsert(data, conflictColumn);
        return row === undefined ? undefined : decodeOne(row, "upsert");
      });
    },
    update(where, data) {
      return directWrite(async (repository) => decodeList(await repository.update(where, data), "update"));
    },
    delete(where) {
      return directWrite(async (repository) => decodeList(await repository.delete(where), "delete"));
    },
    async count(where) {
      assertActive();
      return raw.count(where);
    },
    async exists(where) {
      assertActive();
      return raw.exists(where);
    }
  };
  return view;
}
function mapDbRepository(raw, decode) {
  if (raw.schema.dialect.name !== "sqlite") {
    throw new TypeError("Mapped repositories currently support SQLite only.");
  }
  const topLevel = createView(raw, decode, {}, false, () => true);
  const result = {
    ...topLevel,
    async transaction(callback, options) {
      let active = true;
      const state = {};
      try {
        return await raw.transaction(async (transactionRaw) => {
          const scoped = createView(transactionRaw, decode, state, true, () => active);
          const value = await callback(scoped);
          if (state.writeDecodeError)
            throw state.writeDecodeError;
          return value;
        }, options);
      } finally {
        active = false;
      }
    }
  };
  return result;
}
// src/db/schema.ts
function validateIndices(table, definitions, indices) {
  const knownColumns = new Set(Object.keys(definitions));
  const names = new Set;
  return indices.map((index) => {
    if (typeof index.name !== "string" || index.name.trim().length === 0) {
      throw new TypeError("Index names must be non-empty strings.");
    }
    if (names.has(index.name)) {
      throw new TypeError(`Duplicate index name '${index.name}' on '${table}'.`);
    }
    names.add(index.name);
    if (!Array.isArray(index.columns) || index.columns.length === 0) {
      throw new TypeError(`Index '${index.name}' on '${table}' must declare at least one column.`);
    }
    for (const column of index.columns) {
      if (typeof column !== "string" || !knownColumns.has(column)) {
        throw new TypeError(`Index '${index.name}' references unknown column '${String(column)}' on '${table}'.`);
      }
    }
    if (index.unique !== undefined && typeof index.unique !== "boolean") {
      throw new TypeError(`Index '${index.name}' on '${table}' has a non-boolean 'unique' flag.`);
    }
    const copy = {
      name: index.name,
      columns: [...index.columns]
    };
    if (index.unique !== undefined)
      copy.unique = index.unique;
    return copy;
  });
}

class DbSchema {
  table;
  definitions;
  dialect;
  indexDefinitions;
  constructor(table, definitions, dialect, options = {}) {
    this.table = table;
    this.definitions = definitions;
    this.dialect = dialect;
    this.indexDefinitions = validateIndices(table, definitions, options.indices ?? []);
  }
  entries() {
    return Object.entries(this.definitions);
  }
  get indices() {
    return this.indexDefinitions.map((index) => {
      const copy = {
        name: index.name,
        columns: [...index.columns]
      };
      if (index.unique !== undefined)
        copy.unique = index.unique;
      return copy;
    });
  }
  withDialect(dialect) {
    const definitions = Object.fromEntries(this.entries());
    return new DbSchema(this.table, definitions, dialect, {
      indices: this.indices
    });
  }
  createTableSQL(adapter = this.dialect) {
    const columns = this.entries();
    if (columns.length === 0) {
      throw new Error(`Cannot create table '${this.table}' without columns.`);
    }
    return `CREATE TABLE IF NOT EXISTS ${adapter.quoteTable(this.table)} (
${columns.map(([name, column]) => adapter.buildColumn(name, column)).join(`,
`)}
);`;
  }
  createIndexSQLs(adapter = this.dialect) {
    return this.indexDefinitions.map((index) => adapter.createIndexSQL(this.table, index));
  }
  createStatements(adapter = this.dialect) {
    return [this.createTableSQL(adapter), ...this.createIndexSQLs(adapter)];
  }
  createSQL(adapter = this.dialect) {
    return this.createStatements(adapter).join(`
`);
  }
  columnDefinitions(adapter = this.dialect) {
    return Object.fromEntries(this.entries().map(([name, column]) => [
      name,
      adapter.buildColumnType(column)
    ]));
  }
  get columns() {
    return new Proxy({}, {
      get: (_target, key) => typeof key === "string" ? key : undefined
    });
  }
}
// src/db/dialects/redis.ts
var {RedisClient: RedisClient2 } = globalThis.Bun;
async function createRedisClient(url, options) {
  const client = new RedisClient2(url, options);
  try {
    await client.connect();
    const pong = await client.ping();
    if (pong !== "PONG") {
      throw new Error("Redis did not return PONG during connection setup.");
    }
  } catch (error) {
    client.close();
    throw error;
  }
  let closed = false;
  return {
    client,
    get connected() {
      return client.connected;
    },
    close() {
      if (closed)
        return;
      closed = true;
      client.close();
    }
  };
}
// src/db/dialects/sqlite-config.ts
var {SQL, sql: sql5 } = globalThis.Bun;
import { mkdir } from "fs/promises";
import { dirname as dirname2, resolve as resolve3 } from "path";
import { pathToFileURL } from "url";
var JOURNAL_MODES = [
  "WAL",
  "DELETE",
  "TRUNCATE",
  "PERSIST",
  "MEMORY",
  "OFF"
];
var SYNCHRONOUS_MODES = [
  "EXTRA",
  "FULL",
  "NORMAL",
  "OFF"
];
var TEMP_STORES = ["MEMORY", "FILE", "DEFAULT"];
function assertOption(value, allowed, name) {
  if (!allowed.includes(value)) {
    throw new RangeError(`SQLite ${name} must be one of: ${allowed.join(", ")}.`);
  }
}
function firstRow(rows, label) {
  const [row] = rows;
  if (!row) {
    throw new Error(`SQLite did not return a row for ${label}.`);
  }
  return row;
}
async function configureSqlite(db, options = {}) {
  const journalMode = options.journalMode ?? "WAL";
  const synchronous = options.synchronous ?? "NORMAL";
  const busyTimeoutMs = options.busyTimeoutMs ?? 5000;
  const foreignKeys = options.foreignKeys ?? true;
  const cacheSizeKiB = options.cacheSizeKiB ?? -32000;
  const tempStore = options.tempStore;
  assertOption(journalMode, JOURNAL_MODES, "journalMode");
  assertOption(synchronous, SYNCHRONOUS_MODES, "synchronous");
  if (tempStore !== undefined) {
    assertOption(tempStore, TEMP_STORES, "tempStore");
  }
  if (!Number.isSafeInteger(busyTimeoutMs) || busyTimeoutMs < 0) {
    throw new RangeError("SQLite busyTimeoutMs must be a safe integer greater than or equal to 0.");
  }
  if (!Number.isSafeInteger(cacheSizeKiB) || cacheSizeKiB === 0) {
    throw new RangeError("SQLite cacheSizeKiB must be a nonzero safe integer.");
  }
  await db`${sql5.unsafe(`PRAGMA journal_mode = ${journalMode}`)}`;
  await db`${sql5.unsafe(`PRAGMA synchronous = ${synchronous}`)}`;
  await db`${sql5.unsafe(`PRAGMA busy_timeout = ${busyTimeoutMs}`)}`;
  await db`${sql5.unsafe(`PRAGMA foreign_keys = ${foreignKeys ? "ON" : "OFF"}`)}`;
  await db`${sql5.unsafe(`PRAGMA cache_size = ${cacheSizeKiB}`)}`;
  if (tempStore !== undefined) {
    await db`${sql5.unsafe(`PRAGMA temp_store = ${tempStore}`)}`;
  }
  const journal = firstRow(await db`${sql5.unsafe("PRAGMA journal_mode")}`, "journal_mode");
  const sync = firstRow(await db`${sql5.unsafe("PRAGMA synchronous")}`, "synchronous");
  const busy = firstRow(await db`${sql5.unsafe("PRAGMA busy_timeout")}`, "busy_timeout");
  const fk = firstRow(await db`${sql5.unsafe("PRAGMA foreign_keys")}`, "foreign_keys");
  const pageSize = firstRow(await db`${sql5.unsafe("PRAGMA page_size")}`, "page_size");
  const pageCount = firstRow(await db`${sql5.unsafe("PRAGMA page_count")}`, "page_count");
  return {
    journalMode: String(journal.journal_mode).toLowerCase(),
    synchronous: Number(sync.synchronous),
    busyTimeoutMs: Number(busy.timeout),
    foreignKeys: Number(fk.foreign_keys) === 1,
    cacheSizeKiB,
    pageSize: Number(pageSize.page_size),
    pageCount: Number(pageCount.page_count)
  };
}
async function createSqliteDatabase(filename, options = {}) {
  if (!filename) {
    throw new RangeError("SQLite filename must be a non-empty string.");
  }
  if (filename === ":memory:") {
    const db = new SQL(":memory:");
    try {
      const info = await configureSqlite(db, options);
      return {
        db,
        filename,
        info,
        close: async () => {
          await db.close();
        }
      };
    } catch (error) {
      try {
        await db.close();
      } catch {}
      throw error;
    }
  }
  const absolute = resolve3(filename);
  await mkdir(dirname2(absolute), { recursive: true });
  const db = new SQL({ filename: pathToFileURL(absolute) });
  try {
    const info = await configureSqlite(db, options);
    return {
      db,
      filename: absolute,
      info,
      close: async () => {
        await db.close();
      }
    };
  } catch (error) {
    try {
      await db.close();
    } catch {}
    throw error;
  }
}
async function sqliteIntegrityCheck(db) {
  const rows = await db`
    ${sql5.unsafe("PRAGMA integrity_check")}
  `;
  const messages = rows.map((row) => String(row.integrity_check));
  if (messages.length === 0) {
    return { ok: false, messages: ["integrity_check returned no rows"] };
  }
  return { ok: messages.length === 1 && messages[0] === "ok", messages };
}
async function sqliteWalCheckpoint(db, mode = "PASSIVE") {
  assertOption(mode, ["PASSIVE", "FULL", "RESTART", "TRUNCATE"], "checkpoint mode");
  const [row] = await db`
    ${sql5.unsafe(`PRAGMA wal_checkpoint(${mode})`)}
  `;
  return {
    busy: Number(row?.busy ?? 0),
    log: Number(row?.log ?? 0),
    checkpointed: Number(row?.checkpointed ?? 0)
  };
}
// src/guard/auth.guard.ts
var authBearer = createGuard(async (ctx, next, validator, errorConfig) => {
  const token = ctx.req.headers.get("Authorization")?.trim();
  const match = token?.match(/^Bearer\s+(\S+)$/i);
  if (!match || !await validator(ctx, match[1])) {
    return sendError(errorConfig);
  }
  return await next();
}, {
  id: "auth-guard",
  code: 401,
  message: "Unauthorized Access"
});
var apiKey = createGuard(async (ctx, next, validator, errorConfig) => {
  const token = ctx.req.headers.get("x-api-key");
  if (!token) {
    return sendError({
      code: 401,
      message: "Missing api key"
    });
  }
  if (!await validator(ctx, token)) {
    return sendError({
      code: 401,
      message: "Invalid API Key."
    });
  }
  return await next();
}, {
  id: "auth-guard",
  code: 401,
  message: "Unauthorized Access"
});
var auth = createGuard(async (ctx, next, validator, errorConfig) => {
  for (const [headerName, validatorCallback] of Object.entries(validator)) {
    const hname = ctx.req.headers.get(headerName);
    if (!hname) {
      return sendError({
        code: 401,
        message: `Missing ${headerName} header.`
      });
    }
    if (!await validatorCallback(ctx, hname))
      return sendError({
        code: 401,
        message: "Invalid."
      });
  }
  return await next();
}, {
  id: "auth-guard",
  code: 401,
  message: "Unauthorized Access"
});
var authorize = createGuard(async (ctx, next, canAccess, errorConfig) => {
  if (!canAccess || !await canAccess(ctx))
    return sendError(errorConfig);
  return next();
}, {
  id: "authorize-guard",
  code: 403,
  message: "Forbidden"
});
// src/guard/cache.guard.ts
var cacheStore = new Map;
var cacheEntryCount = 0;
var MAX_CACHE_ENTRIES2 = 1000;
var BYPASS_CACHE_DIRECTIVES = new Set(["no-cache", "no-store"]);
var NO_STORE_RESPONSE_DIRECTIVES = new Set(["private", "no-store", "no-cache"]);
var ZERO_FRESHNESS_DIRECTIVES = /(?:^|,)\s*(?:max-age|s-maxage)\s*=\s*["']?0(?:\s|,|$)/i;
function hasDirective(value, directives) {
  return value?.split(",").some((item) => directives.has(item.trim().split("=", 1)[0].toLowerCase())) ?? false;
}
function shouldBypass(ctx) {
  const requestHeaders = ctx.req.headers;
  if (requestHeaders.has("authorization") || requestHeaders.has("cookie") || requestHeaders.has("range")) {
    return true;
  }
  return hasDirective(requestHeaders.get("cache-control"), BYPASS_CACHE_DIRECTIVES) || requestHeaders.get("pragma")?.toLowerCase().includes("no-cache") === true;
}
function varySelectsOnlyEncoding(vary) {
  if (vary === null)
    return true;
  for (const member of vary.split(",")) {
    const name = member.trim().toLowerCase();
    if (name && name !== "accept-encoding")
      return false;
  }
  return true;
}
function representationCoding(headers) {
  const value = headers.get("content-encoding");
  if (value === null)
    return "";
  const coding = value.split(",").map((member) => member.trim().toLowerCase()).filter(Boolean).join(",");
  return coding === "identity" ? "" : coding;
}
function codingQuality(acceptEncoding, coding) {
  if (!acceptEncoding)
    return coding === "" ? 1 : 0;
  const explicit = new Map;
  let wildcard;
  for (const part of acceptEncoding.split(",")) {
    const [name, ...parameters] = part.trim().toLowerCase().split(";");
    if (!name)
      continue;
    let q = 1;
    for (const parameter of parameters) {
      const match = parameter.trim().match(/^q\s*=\s*(0(?:\.\d+)?|1(?:\.0+)?)$/);
      if (match)
        q = Number(match[1]);
    }
    if (name === "*")
      wildcard = q;
    else
      explicit.set(name, q);
  }
  if (coding === "") {
    const identity = explicit.get("identity");
    if (identity !== undefined)
      return identity;
    return wildcard ?? 1;
  }
  let quality = 1;
  for (const member of coding.split(",")) {
    quality = Math.min(quality, explicit.get(member) ?? wildcard ?? 0);
  }
  return quality;
}
function selectVariant(variants, acceptEncoding) {
  let selected;
  let selectedQuality = 0;
  let selectedIsIdentity = false;
  for (const [coding, entry] of variants) {
    const quality = codingQuality(acceptEncoding, coding);
    if (quality <= 0)
      continue;
    const identity = coding === "";
    if (quality > selectedQuality || quality === selectedQuality && selectedIsIdentity && !identity) {
      selected = entry;
      selectedQuality = quality;
      selectedIsIdentity = identity;
    }
  }
  return selected;
}
function sweepExpired(now) {
  for (const [url, variants] of cacheStore) {
    for (const [coding, entry] of variants) {
      if (entry.expires <= now) {
        variants.delete(coding);
        cacheEntryCount -= 1;
      }
    }
    if (variants.size === 0)
      cacheStore.delete(url);
  }
}
function evictOldestEntry() {
  const oldestUrl = cacheStore.keys().next().value;
  if (oldestUrl === undefined)
    return;
  const variants = cacheStore.get(oldestUrl);
  if (!variants)
    return;
  const oldestCoding = variants.keys().next().value;
  if (oldestCoding === undefined) {
    cacheStore.delete(oldestUrl);
    return;
  }
  variants.delete(oldestCoding);
  cacheEntryCount -= 1;
  if (variants.size === 0)
    cacheStore.delete(oldestUrl);
}
function storeEntry(url, coding, entry) {
  let variants = cacheStore.get(url);
  if (variants?.has(coding)) {
    variants.set(coding, entry);
    return;
  }
  if (cacheEntryCount >= MAX_CACHE_ENTRIES2) {
    evictOldestEntry();
    variants = cacheStore.get(url);
  }
  if (!variants) {
    variants = new Map;
    cacheStore.set(url, variants);
  }
  variants.set(coding, entry);
  cacheEntryCount += 1;
}
function responseIsCacheable(response) {
  const cacheControl = response.headers.get("cache-control") ?? "";
  return response.status === 200 && !response.headers.has("set-cookie") && !response.headers.has("content-range") && varySelectsOnlyEncoding(response.headers.get("vary")) && !hasDirective(cacheControl, NO_STORE_RESPONSE_DIRECTIVES) && !ZERO_FRESHNESS_DIRECTIVES.test(cacheControl);
}
async function readCacheBody(response, maxEntryBytes) {
  if (maxEntryBytes === undefined) {
    return new Uint8Array(await response.arrayBuffer());
  }
  if (!response.body)
    return new Uint8Array;
  const reader = response.body.getReader();
  const chunks = [];
  let byteLength = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done)
        break;
      if (byteLength + value.byteLength > maxEntryBytes) {
        reader.cancel("Response exceeds smartCache maxEntryBytes").catch(() => {
          return;
        });
        return null;
      }
      chunks.push(value);
      byteLength += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}
var smartCache = createGuard(async (ctx, next, options) => {
  const maxEntryBytes = options?.maxEntryBytes;
  if (maxEntryBytes !== undefined && (!Number.isSafeInteger(maxEntryBytes) || maxEntryBytes <= 0)) {
    throw new RangeError("maxEntryBytes must be a positive safe integer");
  }
  if (ctx.req.method !== "GET" || shouldBypass(ctx))
    return await next();
  const ttlMs = options?.ttlMs;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0)
    return await next();
  const now = Date.now();
  sweepExpired(now);
  const cacheKey = ctx.req.url.href;
  const variants = cacheStore.get(cacheKey);
  const cached = variants ? selectVariant(variants, ctx.req.headers.get("accept-encoding")) : undefined;
  if (cached) {
    return new Response(cached.body.slice(), {
      status: cached.status,
      statusText: cached.statusText,
      headers: new Headers(cached.headers)
    });
  }
  const response = await next();
  if (!responseIsCacheable(response))
    return response;
  const clonedResponse = response.clone();
  const body = await readCacheBody(clonedResponse, maxEntryBytes);
  if (!body)
    return response;
  storeEntry(cacheKey, representationCoding(clonedResponse.headers), {
    expires: now + ttlMs,
    body,
    headers: new Headers(clonedResponse.headers),
    status: clonedResponse.status,
    statusText: clonedResponse.statusText
  });
  return response;
});
// src/guard/content.guard.ts
var contentType = createGuard(async (ctx, next, rules, errorConfig) => {
  if (!rules)
    return next();
  const raw = ctx.req.header("content-type") ?? null;
  const baseType = raw ? raw.split(";")[0].trim().toLowerCase() : null;
  let isValid = false;
  if (typeof rules === "function") {
    isValid = rules(baseType, ctx);
  } else {
    const allowed = Array.isArray(rules) ? rules.map(normalizeContentType) : [normalizeContentType(rules)];
    isValid = baseType !== null && allowed.includes(baseType);
  }
  if (!isValid)
    return sendError(errorConfig);
  return next();
}, {
  id: "content-type",
  code: 415,
  message: "Unsupported Media Type. The request Content-Type is invalid or missing."
});
function normalizeContentType(value) {
  return value.split(";")[0].trim().toLowerCase();
}
// src/guard/cookie.guard.ts
var cookies = createGuard(async (ctx, next, name, errorConfig) => {
  if (!ctx.req.cookies.has(name))
    return sendError(errorConfig);
  return await next();
}, { id: "cookie-checker", code: 401, message: "Required cookie is missing." });
// src/guard/cors.guard.ts
function formatHeaderValue(value) {
  if (!value)
    return;
  return Array.isArray(value) ? value.join(", ") : value;
}
var cors = createGuard(async (ctx, next, options, cleanErrorConfig) => {
  const {
    origin = "*",
    allowHeaders = "*",
    methods,
    exposeHeaders,
    credentials = false,
    maxAge = 86400
  } = options || {};
  const requestOrigin = ctx.req?.headers?.get("origin") || null;
  let resolvedOrigin = null;
  if (typeof origin === "function") {
    const result = origin(requestOrigin, ctx);
    if (typeof result === "string") {
      resolvedOrigin = result;
    } else {
      resolvedOrigin = result ? requestOrigin : null;
    }
  } else if (Array.isArray(origin)) {
    if (requestOrigin && origin.some((item) => item === requestOrigin)) {
      resolvedOrigin = requestOrigin;
    }
  } else if (origin === "*") {
    resolvedOrigin = credentials ? null : "*";
  } else {
    if (requestOrigin === origin)
      resolvedOrigin = requestOrigin;
  }
  if (credentials && resolvedOrigin === "*") {
    resolvedOrigin = null;
  }
  if (requestOrigin && !resolvedOrigin) {
    return sendError(cleanErrorConfig);
  }
  const corsHeaders = {};
  if (resolvedOrigin) {
    corsHeaders["Access-Control-Allow-Origin"] = resolvedOrigin;
  }
  if (credentials) {
    corsHeaders["Access-Control-Allow-Credentials"] = "true";
  }
  if (exposeHeaders) {
    const formattedExpose = formatHeaderValue(exposeHeaders);
    if (formattedExpose) {
      corsHeaders["Access-Control-Expose-Headers"] = formattedExpose;
    }
  }
  if (allowHeaders) {
    const formattedAllowHeaders = formatHeaderValue(allowHeaders);
    if (formattedAllowHeaders) {
      corsHeaders["Access-Control-Allow-Headers"] = formattedAllowHeaders;
    }
  }
  if (methods) {
    const formattedMethods = formatHeaderValue(methods);
    if (formattedMethods) {
      corsHeaders["Access-Control-Allow-Methods"] = formattedMethods;
    }
  }
  if (maxAge !== undefined) {
    corsHeaders["Access-Control-Max-Age"] = maxAge.toString();
  }
  if (resolvedOrigin && resolvedOrigin !== "*") {
    corsHeaders["Vary"] = "Origin";
  }
  ctx.res.header(corsHeaders);
  return await next();
}, {
  code: 403,
  message: "CORS Origin Not Allowed",
  id: "cors-guard"
});
// src/guard/csrf.guard.ts
var DEFAULT_ISSUE_OPTIONS = {
  path: "/",
  httpOnly: false,
  sameSite: "Lax"
};
async function readBodyToken(req, field, maxSize) {
  const bodyOptions = maxSize === undefined ? undefined : { maxSize };
  if (req.isForm) {
    let form;
    try {
      if (maxSize === undefined) {
        form = await req.request.clone().formData();
      } else {
        const clone = req.request.clone();
        const bytes = await readBodyWithinLimit(clone, maxSize);
        if (bytes instanceof Response)
          throw new RequestBodyTooLargeError(maxSize);
        form = await new Response(bytes, {
          headers: { "content-type": req.headers.get("content-type") ?? "" }
        }).formData();
      }
      req["_formData"] = form;
    } catch (error) {
      if (error instanceof RequestBodyTooLargeError)
        throw error;
      try {
        form = await req.form(bodyOptions);
      } catch (fallbackError) {
        if (fallbackError instanceof RequestBodyTooLargeError)
          throw fallbackError;
        form = new FormData;
      }
    }
    const value = form.get(field);
    return typeof value === "string" ? value : undefined;
  }
  const body = await req.json(bodyOptions);
  const value = body?.[field];
  if (value === undefined || value === null)
    return;
  return typeof value === "string" ? value : String(value);
}
function resolveIssueOptions(requestCtx, options) {
  const { cookieName = "csrf_token", value, ...cookieOptions } = options;
  return {
    cookieName,
    token: value ?? crypto.randomUUID(),
    cookieOptions: {
      ...DEFAULT_ISSUE_OPTIONS,
      secure: requestCtx.req.url.protocol === "https:",
      ...cookieOptions
    }
  };
}
function issue(requestCtx, options = {}) {
  const { cookieName, token, cookieOptions } = resolveIssueOptions(requestCtx, options);
  const cookie = setCookie(cookieName, token, cookieOptions);
  if (typeof requestCtx.res.setCookie === "function") {
    requestCtx.res.setCookie(cookieName, token, cookieOptions);
  }
  return { token, cookie };
}
async function matchingToken(requestCtx, options, cookieName, maxSize) {
  const headerName = options?.headerName || "x-csrf-token";
  const expected = requestCtx.req.cookies.get(cookieName) || "";
  const header = requestCtx.req.headers.get(headerName);
  if (options?.mode !== "double-submit") {
    return expected && header === expected ? expected : undefined;
  }
  let body;
  try {
    body = await readBodyToken(requestCtx.req, options.bodyField || "csrf_token", maxSize);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return sendError({ code: 413, message: error.message });
    }
    throw error;
  }
  return expected && body === expected && (header === null || header === expected) ? expected : undefined;
}
async function tokenDigest(token) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function session(options) {
  if (!Number.isSafeInteger(options.ttlMs) || options.ttlMs <= 0 || options.ttlMs > 86400000) {
    throw new RangeError("ttlMs must be a positive integer no greater than 86400000");
  }
  const cookieName = options.cookieName || "csrf_token";
  const guard = createGuard(async (requestCtx, next, _unused, errorConfig) => {
    const maxSize = errorConfig.maxSize;
    if (maxSize !== undefined && (!Number.isSafeInteger(maxSize) || maxSize <= 0)) {
      throw new RangeError("maxSize must be a positive safe integer");
    }
    if (!["POST", "PUT", "DELETE", "PATCH"].includes(requestCtx.req.method))
      return await next();
    const token = await matchingToken(requestCtx, options, cookieName, maxSize);
    if (token instanceof Response)
      return token;
    if (!token)
      return sendError(errorConfig);
    try {
      const scope = await options.scope(requestCtx);
      if (!scope || typeof scope !== "string")
        return sendError(errorConfig);
      const record = await options.store.get(scope);
      if (!record || !Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now() || record.digest !== await tokenDigest(token))
        return sendError(errorConfig);
    } catch {
      return sendError(errorConfig);
    }
    return await next();
  }, { id: "csrf-session-guard", code: 403, message: "CSRF Token Validation Failed" });
  return {
    guard,
    async issue(requestCtx) {
      const scope = await options.scope(requestCtx);
      if (!scope || typeof scope !== "string")
        throw new Error("Authenticated CSRF session scope required");
      const token = crypto.randomUUID() + crypto.randomUUID();
      const record = { digest: await tokenDigest(token), expiresAt: Date.now() + options.ttlMs };
      await options.store.rotate(scope, record);
      return issue(requestCtx, { ...options.cookieOptions, cookieName, value: token });
    }
  };
}
var csrfGuard = createGuard(async (ctx, next, options, errorConfig) => {
  const maxSize = errorConfig.maxSize;
  if (maxSize !== undefined && (!Number.isSafeInteger(maxSize) || maxSize <= 0)) {
    throw new RangeError("maxSize must be a positive safe integer");
  }
  if (["POST", "PUT", "DELETE", "PATCH"].includes(ctx.req.method)) {
    const result = await matchingToken(ctx, options, "csrf_token", maxSize);
    if (result instanceof Response)
      return result;
    if (!result)
      return sendError(errorConfig);
  }
  return await next();
}, { id: "csrf-guard", code: 403, message: "CSRF Token Validation Failed" });
var csrf = Object.assign(csrfGuard, {
  issue,
  session,
  token(requestCtx) {
    return issue(requestCtx).token;
  }
});
// src/guard/deny.guard.ts
var deny = createGuard(async (ctx, next, options, errorConfig) => {
  const { when, ...rest } = options ?? {};
  if (when && !await when(ctx))
    return await next();
  const overrides = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
  return sendError({ ...errorConfig, ...overrides });
}, { id: "deny", code: 403, message: "Forbidden" });
// src/guard/error.guard.ts
var safeErrorResponse = (message) => new Response(message, {
  status: 500,
  headers: { "Content-Type": "text/plain; charset=utf-8" }
});
var errorHandler = createGuard(async (ctx, next, options) => {
  try {
    return await next();
  } catch (error) {
    if (options?.logErrors)
      console.error("[errorHandler] Downstream request failed.");
    if (options?.onError)
      return await options.onError(error, ctx);
    try {
      return ctx.res.error(500, options?.message ?? "Internal Server Error");
    } catch {
      return safeErrorResponse(options?.message ?? "Internal Server Error");
    }
  }
}, { id: "error-handler" });
// src/guard/header.guard.ts
var header = createGuard(async (ctx, next, rules, errorConfig) => {
  const checker = (hname) => {
    return ctx.req.headers.get(hname);
  };
  if (rules) {
    let strRules = null;
    if (Array.isArray(rules)) {
      strRules = rules;
    } else if (typeof rules === "string") {
      strRules = [rules];
    }
    if (strRules) {
      for (const _hdCheck of strRules) {
        if (!checker(_hdCheck)) {
          return sendError({
            code: 401,
            message: `Missing required ${_hdCheck} property.`
          });
        }
      }
    } else {
      for (const [headerName, validatorCallback] of Object.entries(rules)) {
        const hname = checker(headerName);
        if (!hname) {
          return sendError({
            code: 401,
            message: `Missing required ${headerName} property.`
          });
        }
        if (!validatorCallback(ctx, headerName, hname)) {
          return sendError(errorConfig);
        }
      }
    }
  }
  return await next();
}, {
  code: 400,
  message: "Required headers are missing or invalid."
});
// src/guard/shared/get-ip.ts
var getIP = (ctx) => ctx.req.ip?.address ?? "";

// src/guard/shared/ip-matcher.ts
function parseIPv4(ip) {
  const parts = ip.split(".");
  if (parts.length !== 4)
    return null;
  const octets = [];
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part))
      return null;
    const octet = Number(part);
    if (octet > 255)
      return null;
    octets.push(octet);
  }
  return (octets[0] << 24 | octets[1] << 16 | octets[2] << 8 | octets[3]) >>> 0;
}
function parseIPv6(ip) {
  let text = ip.trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    text = text.slice(1, -1);
  }
  const zoneIndex = text.indexOf("%");
  if (zoneIndex !== -1)
    text = text.slice(0, zoneIndex);
  if (!text.includes(":"))
    return null;
  const lastColon = text.lastIndexOf(":");
  const tail = text.slice(lastColon + 1);
  if (tail.includes(".")) {
    const ipv4 = parseIPv4(tail);
    if (ipv4 === null)
      return null;
    const high = (ipv4 >>> 16).toString(16);
    const low = (ipv4 & 65535).toString(16);
    text = `${text.slice(0, lastColon + 1)}${high}:${low}`;
  }
  const parseGroups = (part) => {
    if (part === "")
      return [];
    const groups = [];
    for (const group of part.split(":")) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(group))
        return null;
      groups.push(parseInt(group, 16));
    }
    return groups;
  };
  const halves = text.split("::");
  if (halves.length > 2)
    return null;
  let groups;
  if (halves.length === 2) {
    const left = parseGroups(halves[0] ?? "");
    const right = parseGroups(halves[1] ?? "");
    if (!left || !right)
      return null;
    const missing = 8 - left.length - right.length;
    if (missing < 1)
      return null;
    groups = [...left, ...new Array(missing).fill(0), ...right];
  } else {
    const parsed = parseGroups(text);
    if (!parsed)
      return null;
    groups = parsed;
  }
  if (groups.length !== 8)
    return null;
  const bytes = new Uint8Array(16);
  groups.forEach((group, index) => {
    bytes[index * 2] = group >>> 8 & 255;
    bytes[index * 2 + 1] = group & 255;
  });
  return bytes;
}
function normalizeClientIp(ip) {
  let text = ip.trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    text = text.slice(1, -1);
  }
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(text);
  if (mapped && parseIPv4(mapped[1]) !== null)
    return mapped[1];
  return text;
}
function sameAddress(left, right) {
  return left.every((byte, index) => byte === right[index]);
}
function matchesPrefix(value, network, bits) {
  const fullBytes = Math.floor(bits / 8);
  for (let index = 0;index < fullBytes; index++) {
    if (value[index] !== network[index])
      return false;
  }
  const remaining = bits % 8;
  if (remaining === 0)
    return true;
  const mask = 255 << 8 - remaining & 255;
  return (value[fullBytes] & mask) === (network[fullBytes] & mask);
}

class IpMatcher {
  rules = [];
  constructor(ipList) {
    this.compileRules(ipList);
  }
  test(clientIp) {
    const cleanIp = normalizeClientIp(clientIp.split(",")[0]?.trim() ?? "");
    const value = parseIPv4(cleanIp);
    return this.rules.some((rule) => rule(cleanIp, value));
  }
  compileRules(ipList) {
    for (const rule of ipList) {
      const cleanRule = normalizeClientIp(rule);
      const slash = cleanRule.lastIndexOf("/");
      if (slash !== -1) {
        this.rules.push(this.compileCidr(cleanRule, slash));
      } else if (cleanRule.includes("*")) {
        this.rules.push(this.compileWildcard(cleanRule));
      } else {
        const expected = parseIPv4(cleanRule);
        if (expected !== null) {
          this.rules.push((_ip, value) => value === expected);
          continue;
        }
        const expectedV6 = parseIPv6(cleanRule);
        if (expectedV6 === null) {
          throw new RangeError(`Invalid IP rule: ${rule}`);
        }
        this.rules.push((ip) => {
          const candidate = parseIPv6(ip);
          return candidate !== null && sameAddress(candidate, expectedV6);
        });
      }
    }
  }
  compileCidr(cidr, slash) {
    const host = cidr.slice(0, slash);
    const prefix = cidr.slice(slash + 1);
    const network = parseIPv4(host);
    if (network !== null) {
      if (!/^(0|[1-9]\d?)$/.test(prefix)) {
        throw new RangeError(`Invalid CIDR rule: ${cidr}`);
      }
      const bits = Number(prefix);
      if (bits > 32)
        throw new RangeError(`Invalid CIDR rule: ${cidr}`);
      const mask = bits === 0 ? 0 : 4294967295 << 32 - bits >>> 0;
      const target = (network & mask) >>> 0;
      return (_ip, value) => value !== null && (value & mask) >>> 0 === target;
    }
    const networkV6 = parseIPv6(host);
    if (networkV6 === null)
      throw new RangeError(`Invalid CIDR rule: ${cidr}`);
    if (!/^(0|[1-9]\d{0,2})$/.test(prefix)) {
      throw new RangeError(`Invalid CIDR rule: ${cidr}`);
    }
    const bits = Number(prefix);
    if (bits > 128)
      throw new RangeError(`Invalid CIDR rule: ${cidr}`);
    return (ip) => {
      const candidate = parseIPv6(ip);
      return candidate !== null && matchesPrefix(candidate, networkV6, bits);
    };
  }
  compileWildcard(wildcard) {
    const expected = wildcard.split(".");
    if (expected.length !== 4 || expected.some((part) => part !== "*" && parseIPv4(`0.0.0.${part}`) === null)) {
      throw new RangeError(`Invalid IPv4 wildcard rule: ${wildcard}`);
    }
    return (ip, value) => value !== null && ip.split(".").every((octet, index) => {
      const expectedOctet = expected[index];
      return expectedOctet === "*" || octet === expectedOctet;
    });
  }
}

// src/guard/ip.guard.ts
var ipFilter = createGuard(async (ctx, next, options, errorConfig) => {
  const clientIP = getIP(ctx);
  const { blacklist = [], whitelist = [] } = options ?? {};
  if (blacklist.length) {
    if (new IpMatcher(blacklist).test(clientIP))
      return sendError(errorConfig);
  }
  if (whitelist.length) {
    if (!new IpMatcher(whitelist).test(clientIP))
      return sendError(errorConfig);
  }
  return await next();
}, { id: "ip-filter", code: 403, message: "Forbidden" });
// src/guard/json.guard.ts
var ALLOWED_METHODS = ["POST", "PUT", "PATCH"];
var DEFAULT_MAX_SIZE2 = 1 * 1024 * 1024;
function validateStructuralLimit(value, name) {
  if (value !== undefined && (!Number.isSafeInteger(value) || value <= 0)) {
    throw new RangeError(`${name} must be a positive safe integer`);
  }
}
function exceedsStructure(root, maxDepth, maxNodes) {
  let nodes = 1;
  if (maxNodes !== undefined && nodes > maxNodes)
    return true;
  if (maxDepth !== undefined && maxDepth < 1)
    return true;
  const stack = [{ container: root, depth: 1, index: 0 }];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const container = frame.container;
    let keys;
    let length;
    if (Array.isArray(container)) {
      length = container.length;
    } else {
      keys = frame.keys ??= Object.keys(container);
      length = keys.length;
    }
    if (frame.index >= length) {
      stack.pop();
      continue;
    }
    const index = frame.index++;
    const value = Array.isArray(container) ? container[index] : container[keys[index]];
    nodes++;
    if (maxNodes !== undefined && nodes > maxNodes)
      return true;
    if (value !== null && typeof value === "object") {
      const depth = frame.depth + 1;
      if (maxDepth !== undefined && depth > maxDepth)
        return true;
      stack.push({ container: value, depth, index: 0 });
    }
  }
  return false;
}
var json = createGuard(async (ctx, next, schema, errorConfig) => {
  validateStructuralLimit(errorConfig.maxDepth, "maxDepth");
  validateStructuralLimit(errorConfig.maxNodes, "maxNodes");
  if (!ALLOWED_METHODS.includes(ctx.req.method.toUpperCase())) {
    return await next();
  }
  const contentType = ctx.req.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return sendError({
      code: 415,
      message: "Content-Type must be application/json"
    });
  }
  const maxAllowedBytes = resolveMaxSize(errorConfig.maxSize);
  const declaredError = checkContentLength(ctx.req.headers, maxAllowedBytes);
  if (declaredError)
    return declaredError;
  let rawText = "";
  try {
    const body = await readBodyWithinLimit(ctx.req.request, maxAllowedBytes);
    if (body instanceof Response)
      return body;
    rawText = new TextDecoder().decode(body);
    ctx.req["_txt"] = rawText;
  } catch {
    return sendError({
      code: 400,
      message: "Failed to read request stream"
    });
  }
  if (!rawText || rawText.trim().length === 0) {
    return sendError({
      code: 400,
      message: "Request body cannot be empty"
    });
  }
  let body;
  try {
    body = JSON.parse(rawText);
  } catch (e) {
    return sendError({
      code: 400,
      message: `Invalid JSON syntax: ${e.message}`
    });
  }
  if (typeof body !== "object" || body === null) {
    return sendError({
      code: 400,
      message: "JSON payload must be a valid JSON object or array"
    });
  }
  if (exceedsStructure(body, errorConfig.maxDepth, errorConfig.maxNodes)) {
    return sendError({ code: 413, message: "JSON structure exceeded configured limits" });
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    return sendError({
      ...errorConfig,
      message: `Validation failed: ${result.error.issues.map((issue) => issue.message).join(", ")}`
    }, errorConfig.includeIssues ? {
      issues: result.error.issues.map((issue) => ({
        code: issue.code ?? "custom",
        path: issue.path,
        message: issue.message
      }))
    } : undefined);
  }
  ctx.req["_json"] = result.data;
  ctx.body = result.data;
  return await next();
}, { id: "json-validator", code: 400 });
var keys = createGuard(async (ctx, next, keys, errorConfig) => {
  if (errorConfig.maxSize !== undefined && (!Number.isSafeInteger(errorConfig.maxSize) || errorConfig.maxSize <= 0)) {
    throw new RangeError("maxSize must be a positive safe integer");
  }
  let body;
  try {
    const bodyOptions = errorConfig.maxSize === undefined ? undefined : { maxSize: errorConfig.maxSize };
    body = await ctx.req.json(bodyOptions);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return sendError({ code: 413, message: error.message });
    }
    throw error;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return sendError({ code: 400, message: "JSON body must be an object" });
  }
  const missingKeys = keys.filter((key) => !Object.hasOwn(body, key));
  if (missingKeys.length > 0) {
    return sendError({
      code: 400,
      message: `Missing required fields: ${missingKeys.join(", ")}`
    });
  }
  ctx.body = body;
  return await next();
}, { id: "require-keys", code: 400 });
// src/guard/jwt.guard.ts
function challengeHeaders(headers) {
  return { ...headers ?? {}, "WWW-Authenticate": "Bearer" };
}
function parseBearer(header) {
  if (!header)
    return null;
  const match = header.trim().match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}
function denyAccess(headers) {
  return sendError({
    code: 401,
    message: "Unauthorized Access",
    headers: challengeHeaders(headers)
  });
}
async function refreshError(errorConfig, reason) {
  const base = sendError({
    ...errorConfig,
    headers: challengeHeaders(errorConfig.headers)
  });
  if (base.status === 302)
    return base;
  const headers = new Headers(base.headers);
  let payload;
  try {
    payload = await base.json();
  } catch {
    payload = {
      success: false,
      error: errorConfig.message ?? "Refresh Token Failed"
    };
  }
  payload.error_code = reason;
  return new Response(JSON.stringify(payload), {
    status: base.status,
    headers
  });
}
async function consumeRefresh(service, token) {
  const detailed = service;
  if (typeof detailed.consumeWithReason === "function") {
    return detailed.consumeWithReason(token);
  }
  const claims = await service.consume(token);
  return claims ? { ok: true, claims } : { ok: false, reason: "invalid" };
}
var jwtAuth = createGuard(async (ctx, next, service, errorConfig) => {
  if (!service) {
    throw new Error("jwtAuth requires a JWTAuthService instance.");
  }
  const authHeader = ctx.req.headers.get("Authorization");
  const token = parseBearer(authHeader);
  if (!token) {
    return sendError({
      ...errorConfig,
      headers: challengeHeaders(errorConfig.headers)
    });
  }
  const decodedPayload = service.verify(token);
  if (!decodedPayload) {
    return sendError({
      ...errorConfig,
      headers: challengeHeaders(errorConfig.headers)
    });
  }
  ctx.jwtData = decodedPayload;
  return await next();
}, {
  id: "jwt-auth-guard",
  code: 401,
  message: "Unauthorized Access"
});
var jwtRefresh = createGuard(async (ctx, next, service, errorConfig) => {
  if (!service) {
    throw new Error("jwtRefresh requires a JWTAuthService instance.");
  }
  const authHeader = ctx.req.headers.get("Authorization");
  if (authHeader !== null) {
    const accessToken = parseBearer(authHeader);
    if (!accessToken || !service.verify(accessToken)) {
      return denyAccess(errorConfig.headers);
    }
  }
  const refreshToken = ctx.req.headers.get("x-refresh-token")?.trim();
  if (!refreshToken || /\s/.test(refreshToken)) {
    return await refreshError(errorConfig, "invalid");
  }
  const result = await consumeRefresh(service, refreshToken);
  if (!result.ok)
    return await refreshError(errorConfig, result.reason);
  const claims = result.claims;
  ctx.data.jwtRefreshData = claims;
  if (Object.keys(ctx.jwtData).length === 0) {
    ctx.jwtData = claims;
  }
  ctx.data.jwtTokens = await service.issue(claims);
  return await next();
}, {
  id: "jwt-refresh-guard",
  code: 401,
  message: "Refresh Token Failed"
});
var jwtRotate = createGuard(async (ctx, next, service, errorConfig) => {
  if (!service) {
    throw new Error("jwtRotate requires a JWTAuthService instance.");
  }
  const authHeader = ctx.req.headers.get("Authorization");
  let accessClaims = null;
  if (authHeader !== null) {
    const accessToken = parseBearer(authHeader);
    accessClaims = accessToken ? service.verify(accessToken) : null;
    if (!accessClaims)
      return denyAccess(errorConfig.headers);
  }
  const refreshToken = ctx.req.headers.get("x-refresh-token")?.trim();
  if (!refreshToken || /\s/.test(refreshToken)) {
    return await refreshError(errorConfig, "invalid");
  }
  const result = await consumeRefresh(service, refreshToken);
  if (!result.ok)
    return await refreshError(errorConfig, result.reason);
  const claims = result.claims;
  ctx.data.jwtRefreshData = claims;
  if (accessClaims) {
    ctx.jwtData = accessClaims;
  } else if (Object.keys(ctx.jwtData).length === 0) {
    ctx.jwtData = claims;
  }
  ctx.data.jwtTokens = await service.issue(claims);
  return await next();
}, {
  id: "jwt-rotate-guard",
  code: 401,
  message: "Refresh Token Failed"
});
// src/guard/shared/form-data.util.ts
function formDataToObject(formData) {
  const values = Object.create(null);
  for (const [key, value] of formData.entries()) {
    if (!Object.prototype.hasOwnProperty.call(values, key)) {
      values[key] = value;
      continue;
    }
    const previous = values[key];
    values[key] = Array.isArray(previous) ? [...previous, value] : [previous, value];
  }
  return values;
}
function getMultipartBoundary(contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  const boundary = match?.[1] ?? match?.[2];
  return boundary?.trim() || undefined;
}
function readPartMeta(contentType, body) {
  const boundary = getMultipartBoundary(contentType);
  if (!boundary || body.byteLength === 0)
    return [];
  const raw = new TextDecoder("latin1").decode(body);
  const segments = raw.split(`--${boundary}`);
  const parts = [];
  for (let index = 1;index < segments.length; index += 1) {
    let segment = segments[index];
    if (segment.startsWith("--"))
      break;
    if (segment.startsWith(`\r
`))
      segment = segment.slice(2);
    else if (segment.startsWith(`
`))
      segment = segment.slice(1);
    const headerEnd = /\r?\n\r?\n/.exec(segment);
    if (!headerEnd)
      continue;
    const headerBlock = segment.slice(0, headerEnd.index);
    const disposition = /content-disposition:[^\r\n]*/i.exec(headerBlock)?.[0] ?? "";
    const name = /\bname="([^"]*)"/i.exec(disposition)?.[1];
    if (name === undefined)
      continue;
    const isFile = /\bfilename\*?=/i.test(disposition);
    const type = /^content-type:[ \t]*([^\r\n]+)$/im.exec(headerBlock)?.[1]?.trim();
    parts.push({
      name,
      isFile,
      ...type ? { type } : {}
    });
  }
  return parts;
}
function restoreFileTypes(formData, contentType, body) {
  const parts = readPartMeta(contentType, body);
  if (parts.length === 0)
    return formData;
  const rebuilt = new FormData;
  let partIndex = 0;
  for (const [key, value] of formData.entries()) {
    while (partIndex < parts.length && parts[partIndex].name !== key) {
      partIndex += 1;
    }
    const part = parts[partIndex];
    if (part)
      partIndex += 1;
    const entry = value;
    if (entry instanceof File && part?.isFile && part.type) {
      rebuilt.append(key, new File([entry], entry.name, {
        type: part.type,
        lastModified: entry.lastModified
      }));
      continue;
    }
    rebuilt.append(key, value);
  }
  return rebuilt;
}

// src/guard/multipart.guard.ts
var multipart = createGuard(async (ctx, next, options) => {
  if (options?.maxParts !== undefined && (!Number.isSafeInteger(options.maxParts) || options.maxParts <= 0)) {
    throw new RangeError("maxParts must be a positive safe integer");
  }
  const contentType = ctx.req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return next();
  }
  const maxAllowedBytes = resolveMaxSize(options?.maxSize);
  const declaredError = checkContentLength(ctx.req.headers, maxAllowedBytes);
  if (declaredError)
    return declaredError;
  try {
    const body = await readBodyWithinLimit(ctx.req.request, maxAllowedBytes);
    if (body instanceof Response)
      return body;
    const formData = await new Response(body, {
      headers: { "content-type": contentType }
    }).formData();
    if (options?.maxParts !== undefined) {
      let partCount = 0;
      for (const _entry of formData.entries())
        partCount++;
      if (partCount > options.maxParts) {
        return sendError({
          code: 413,
          message: "Multipart form exceeded configured part limit"
        });
      }
    }
    const typedFormData = restoreFileTypes(formData, contentType, body);
    ctx.req["_formData"] = typedFormData;
    ctx.form = formDataToObject(typedFormData);
  } catch {
    return sendError({ code: 400, message: "Invalid multipart form data" });
  }
  return next();
}, { id: "multipart-parser", code: 400, message: "Invalid multipart form data" });
// src/guard/queries.guard.ts
var validateQuery = createGuard(async (ctx, next, _schema, errorConfig) => {
  const schema = _schema;
  if (typeof schema?.safeParse !== "function") {
    return sendError({
      code: 500,
      message: "Framework Error: Missing schema in validateQuery guard."
    });
  }
  let urlObj;
  try {
    urlObj = typeof ctx.req.url === "string" ? new URL(ctx.req.url, "http://localhost") : ctx.req.url;
  } catch {
    return sendError({
      code: errorConfig.code ?? 400,
      message: "Malformed URL structure."
    });
  }
  const rawQuery = Object.create(null);
  urlObj.searchParams.forEach((val, key) => {
    rawQuery[key] = val;
  });
  const result = schema.safeParse(rawQuery);
  if (!result.success) {
    return sendError({
      code: errorConfig.code ?? 400,
      message: `Query Validation Error: ${result.error.issues.map((issue) => issue.message).join("; ")}`
    }, errorConfig.includeIssues ? {
      issues: result.error.issues.map((issue) => ({
        code: issue.code ?? "custom",
        path: issue.path,
        message: issue.message
      }))
    } : undefined);
  }
  ctx.query = result.data;
  return await next();
}, {
  id: "query-validator",
  code: 400,
  message: "Query validation failed"
});
var validateForm = createGuard(async (ctx, next, _schema, errorConfig) => {
  const schema = _schema;
  if (typeof schema?.safeParse !== "function") {
    return sendError({
      code: 500,
      message: "Framework Error: Missing schema in validateForm guard."
    });
  }
  if (errorConfig.maxSize !== undefined && (!Number.isSafeInteger(errorConfig.maxSize) || errorConfig.maxSize <= 0)) {
    throw new RangeError("maxSize must be a positive safe integer");
  }
  let rawForm;
  try {
    const bodyOptions = errorConfig.maxSize === undefined ? undefined : { maxSize: errorConfig.maxSize };
    const formData = await ctx.req.form(bodyOptions);
    rawForm = formDataToObject(formData);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return sendError({ code: 413, message: error.message });
    }
    return sendError({
      code: errorConfig.code ?? 400,
      message: "Invalid or malformed form payload."
    });
  }
  const result = schema.safeParse(rawForm);
  if (!result.success) {
    return sendError({
      code: errorConfig.code ?? 400,
      message: `Form Validation Error: ${result.error.issues.map((issue) => issue.message).join("; ")}`
    }, errorConfig.includeIssues ? {
      issues: result.error.issues.map((issue) => ({
        code: issue.code ?? "custom",
        path: issue.path,
        message: issue.message
      }))
    } : undefined);
  }
  ctx.form = result.data;
  return await next();
}, {
  id: "form-validator",
  code: 400,
  message: "Form validation failed"
});
// src/guard/shared/rate-store.ts
var RateStore = new Map;
var SWEEP_INTERVAL_MS = 60 * 1000;
var MAX_ENTRIES = 1e5;
var nextSweepAt = 0;
function sweepExpiredRateLimits(now = Date.now()) {
  for (const [key, record] of RateStore) {
    if (record.reset <= now)
      RateStore.delete(key);
  }
  nextSweepAt = now + SWEEP_INTERVAL_MS;
}
function checkRateLimit(key, limit, windowMs) {
  const now = Date.now();
  if (now >= nextSweepAt)
    sweepExpiredRateLimits(now);
  const record = RateStore.get(key);
  if (!record || record.reset < now) {
    const resetTime = now + windowMs;
    if (!record && RateStore.size >= MAX_ENTRIES) {
      const oldestKey = RateStore.keys().next().value;
      if (oldestKey !== undefined)
        RateStore.delete(oldestKey);
    }
    RateStore.set(key, { count: 1, reset: resetTime });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      resetTime
    };
  }
  if (record.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetTime: record.reset
    };
  }
  record.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - record.count),
    resetTime: record.reset
  };
}

// src/guard/rate.guard.ts
var rateLimit = createGuard(async (ctx, next, options, errorConfig) => {
  const {
    max = 100,
    windowMs = 60 * 1000,
    expose = true,
    store
  } = options || {};
  const ip = getIP(ctx);
  const method = ctx.req.method;
  const routeKey = `rate_${ip}_${method}_${new URL(ctx.req.url).pathname}`;
  const result = store ? await store.consume(routeKey, max, windowMs) : checkRateLimit(routeKey, max, windowMs);
  const { allowed, remaining } = result;
  const resetTime = "resetAtMs" in result ? result.resetAtMs : result.resetTime;
  const headers = {};
  if (expose) {
    headers["X-RateLimit-Limit"] = max.toString();
    headers["X-RateLimit-Remaining"] = remaining.toString();
    headers["X-RateLimit-Reset"] = Math.ceil(resetTime / 1000).toString();
  }
  if (!allowed) {
    if (expose) {
      const retryAfterSeconds = Math.max(1, Math.ceil((resetTime - Date.now()) / 1000));
      headers["Retry-After"] = retryAfterSeconds.toString();
    }
    return sendError({
      ...errorConfig,
      headers
    });
  }
  const response = await next();
  if (expose) {
    Object.entries(headers).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
  }
  return response;
}, { id: "rate-limiter", code: 429, message: "Too Many Requests" });
// src/guard/response-schema.guard.ts
var DEFAULT_MAX_SIZE3 = 1024 * 1024;
var SAFE_FAILURE = () => sendError({ code: 500, message: "Internal Server Error" });
function isJsonMediaType(value) {
  if (!value)
    return false;
  const mediaType = value.split(";", 1)[0].trim().toLowerCase();
  return mediaType === "application/json" || /^application\/[a-z0-9!#$&^_.+-]+\+json$/.test(mediaType);
}
async function readBounded(response, maxSize) {
  const body = response.body;
  if (!body)
    throw new Error("empty body");
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done)
        break;
      size += value.byteLength;
      if (size > maxSize) {
        await reader.cancel();
        throw new Error("body limit exceeded");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}
async function conforms(schema, value) {
  try {
    if ("safeParse" in schema && typeof schema.safeParse === "function") {
      const result = await schema.safeParse(value);
      return result?.success === true;
    }
    if ("~standard" in schema && typeof schema["~standard"]?.validate === "function") {
      const result = await schema["~standard"].validate(value);
      return result != null && result.issues === undefined;
    }
  } catch {
    return false;
  }
  return false;
}
function responseSchema(statusSchemas, options = {}) {
  if (!statusSchemas || typeof statusSchemas !== "object" || Array.isArray(statusSchemas)) {
    throw new TypeError("responseSchema requires a status-to-schema object");
  }
  const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE3;
  if (!Number.isSafeInteger(maxSize) || maxSize <= 0) {
    throw new RangeError("responseSchema maxSize must be a positive safe integer");
  }
  const schemas = new Map;
  for (const [key, schema] of Object.entries(statusSchemas)) {
    const status = Number(key);
    if (!/^\d{3}$/.test(key) || !Number.isInteger(status) || status < 100 || status > 599) {
      throw new RangeError("responseSchema keys must be integer HTTP statuses from 100 to 599");
    }
    if (!schema || typeof schema !== "object" || !(typeof schema.safeParse === "function" || typeof schema["~standard"]?.validate === "function")) {
      throw new TypeError("responseSchema values must implement safeParse or Standard Schema");
    }
    schemas.set(status, schema);
  }
  return createGuard(async (_ctx, next) => {
    const response = await next();
    const schema = schemas.get(response.status);
    if (!schema)
      return response;
    try {
      if (!isBufferedResponse(response) || !isJsonMediaType(response.headers.get("content-type"))) {
        return SAFE_FAILURE();
      }
      const encoding = response.headers.get("content-encoding");
      if (encoding && encoding.trim().toLowerCase() !== "identity")
        return SAFE_FAILURE();
      const bytes = await readBounded(response.clone(), maxSize);
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      const value = JSON.parse(text);
      if (!await conforms(schema, value))
        return SAFE_FAILURE();
      return response;
    } catch {
      return SAFE_FAILURE();
    }
  }, { id: "response-schema" })();
}
// src/guard/sanitize.guard.ts
function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#x27;";
    }
  });
}
function sanitizeValue2(value, sanitizeString, visited = new WeakMap) {
  if (typeof value === "string")
    return sanitizeString(value);
  if (Array.isArray(value)) {
    if (visited.has(value))
      return visited.get(value);
    const result = [];
    visited.set(value, result);
    for (const item of value)
      result.push(sanitizeValue2(item, sanitizeString, visited));
    return result;
  }
  if (value === null || typeof value !== "object" || value instanceof Blob) {
    return value;
  }
  if (visited.has(value))
    return visited.get(value);
  const result = Object.create(null);
  visited.set(value, result);
  for (const [key, item] of Object.entries(value)) {
    result[key] = sanitizeValue2(item, sanitizeString, visited);
  }
  return result;
}
var sanitize = createGuard(async (ctx, next, options) => {
  const sanitizeString = options?.sanitizeString ?? escapeHtml;
  if (options?.query !== false) {
    ctx.query = sanitizeValue2(ctx.query, sanitizeString);
  }
  if (options?.form !== false) {
    ctx.form = sanitizeValue2(ctx.form, sanitizeString);
  }
  if (options?.body !== false) {
    const parsedJson = ctx.req["_json"];
    if (ctx.body !== undefined && ctx.body === parsedJson) {
      const sanitized = sanitizeValue2(ctx.body, sanitizeString);
      ctx.body = sanitized;
      ctx.req["_json"] = sanitized;
    } else {
      if (ctx.body !== undefined) {
        ctx.body = sanitizeValue2(ctx.body, sanitizeString);
      }
      if (parsedJson !== undefined) {
        ctx.req["_json"] = sanitizeValue2(parsedJson, sanitizeString);
      }
    }
  }
  return next();
}, { id: "sanitize-guard" });
// src/guard/security.guard.ts
function applyHeaders(response, options) {
  const values = {
    "Content-Security-Policy": options.contentSecurityPolicy,
    "Cross-Origin-Embedder-Policy": options.crossOriginEmbedderPolicy,
    "Cross-Origin-Opener-Policy": options.crossOriginOpenerPolicy,
    "Cross-Origin-Resource-Policy": options.crossOriginResourcePolicy,
    "Strict-Transport-Security": options.hsts,
    "Permissions-Policy": options.permissionsPolicy,
    "Referrer-Policy": options.referrerPolicy ?? "strict-origin-when-cross-origin",
    "X-Content-Type-Options": options.xContentTypeOptions ?? "nosniff",
    "X-Frame-Options": options.xFrameOptions ?? "DENY"
  };
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(values)) {
    if (value === false)
      headers.delete(name);
    else if (value)
      headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
var security = createGuard(async (_ctx, next, options) => {
  const response = await next();
  return applyHeaders(response, options ?? {});
}, { id: "security-headers" });
// src/auth/session/server-side.ts
var requestStates = new WeakMap;
function setSessionRequestState(session, state) {
  requestStates.set(session, state);
}
function getSessionRequestState(session) {
  return requestStates.get(session);
}

class ServerSide {
  sid;
  data;
  isNew;
  isModified;
  isReadOnly;
  isFound;
  length = 0;
  constructor(sid = "", initialData = {}, readOnly = false, isNew = true, isFound = false) {
    this.sid = sid;
    this.data = { ...initialData };
    this.length = Object.keys(initialData).length;
    if (this.length) {
      isNew = false;
    }
    this.isReadOnly = readOnly;
    this.isNew = isNew;
    this.isModified = false;
    this.isFound = isFound;
  }
  get session() {
    return new Proxy(this, {
      get(target, prop) {
        if (prop in target) {
          const value = Reflect.get(target, prop);
          return typeof value === "function" ? value.bind(target) : value;
        }
        return target.data[prop];
      },
      set(target, prop, value) {
        if (target.isReadOnly) {
          console.warn("session: readonly");
          return true;
        }
        if (prop in target) {
          throw new Error(`Cannot overwrite internal session property: ${String(prop)}`);
        }
        if (target.data[prop] !== value) {
          target.isModified = true;
          if (!(prop in target.data)) {
            target.length++;
          }
          target.data[prop] = value;
        }
        return true;
      },
      deleteProperty(target, prop) {
        if (target.isReadOnly) {
          console.warn("session: readonly");
          return true;
        }
        if (prop in target)
          return false;
        if (prop in target.data) {
          target.isModified = true;
          delete target.data[prop];
          target.length--;
        }
        return true;
      },
      has(target, prop) {
        return prop in target || prop in target.data;
      },
      ownKeys(target) {
        return Reflect.ownKeys(target.data);
      },
      getOwnPropertyDescriptor(target, prop) {
        if (prop in target.data) {
          return {
            enumerable: true,
            configurable: true,
            value: target.data[prop]
          };
        }
        return;
      }
    });
  }
  async rotate() {
    if (this.isReadOnly) {
      console.warn("session: readonly");
      return;
    }
    const requestState = requestStates.get(this);
    if (!requestState?.stageRotation) {
      throw new Error("session: rotate() requires a session service; use session(auth) first.");
    }
    if (!requestState?.managed) {
      throw new Error("session: rotate() requires a writable session() guard.");
    }
    await requestState.stageRotation();
  }
  async reset(data = {}) {
    if (this.isReadOnly) {
      console.warn("session: readonly");
      return;
    }
    if (!requestStates.get(this)?.managed) {
      throw new Error("session: reset() requires a writable session() guard.");
    }
    await this.rotate();
    this.data = { ...data };
    this.length = Object.keys(this.data).length;
    this.isModified = true;
  }
  async clear() {
    if (this.isReadOnly) {
      console.warn("session: readonly");
      return;
    }
    this.data = {};
    this.length = 0;
    this.isModified = true;
  }
}

// src/guard/session.guard.ts
function isMount(value) {
  return typeof value === "object" && value !== null && "auth" in value && Boolean(value.auth);
}
var sessionGuard = createGuard(async (ctx, next, mount, errorConfig) => {
  const { auth, readonly } = mount;
  const request = ctx.req.request;
  const handshake = request.headers.get("upgrade")?.toLowerCase() === "websocket";
  let loaded;
  try {
    [, loaded] = await auth.loadHeader(request, readonly || handshake);
  } catch {
    return sendError({ code: 503, message: "Service Unavailable" });
  }
  ctx.session = loaded;
  const current = loaded;
  const state = getSessionRequestState(current);
  if (state)
    state.managed = !readonly && !handshake;
  let response;
  try {
    response = await next();
  } catch (error) {
    throw error;
  }
  if (current.isReadOnly || readonly || handshake || !state)
    return response;
  if (response.status < 200 || response.status >= 400 || request.signal.aborted)
    return response;
  const hasData = Object.keys(current.data).length > 0;
  const dataChanged = !sameSessionData(current.data, state.originalData);
  if (!current.isModified && !state.rotated && !dataChanged)
    return response;
  const expected = state.original;
  let mutation;
  let cookie;
  let finalData;
  const ttlMs = auth.config.SESSION_LIFETIME * 86400000;
  try {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0)
      throw new Error("Invalid session lifetime");
    finalData = structuredClone(current.data);
    if (!hasData) {
      if (expected) {
        mutation = { kind: "revoke", expected };
        cookie = auth.buildCookieString({ sid: state.targetSid }, 0);
      }
    } else if (expected) {
      if (state.rotated) {
        mutation = { kind: "rotate", expected, next: { sid: state.targetSid, data: finalData, ttlMs } };
      } else {
        mutation = { kind: "update", expected, data: finalData, ttlMs };
      }
      cookie = auth.buildCookieString({ sid: state.targetSid });
    } else {
      mutation = { kind: "create", next: { sid: state.targetSid, data: finalData, ttlMs } };
      cookie = auth.buildCookieString({ sid: state.targetSid });
    }
  } catch {
    releaseResponse(response);
    return sendError(errorConfig);
  }
  if (!mutation || !cookie)
    return response;
  let prepared;
  try {
    prepared = prepareSessionResponse(response, auth.config.COOKIE_NAME, cookie);
  } catch {
    releaseResponse(response);
    return sendError(errorConfig);
  }
  if (request.signal.aborted) {
    releaseResponse(prepared);
    return response;
  }
  try {
    const result = await auth.store.commit(mutation);
    if (result === "conflict") {
      releaseResponse(prepared);
      return sendError({ code: 409, message: "Conflict" });
    }
    if (result !== "applied") {
      releaseResponse(prepared);
      return sendError({ code: 503, message: "Service Unavailable" });
    }
    return prepared;
  } catch {
    releaseResponse(prepared);
    return sendError({ code: 503, message: "Service Unavailable" });
  }
}, {
  id: "session-manager",
  code: 500,
  message: "Internal Server Error"
});
function prepareSessionResponse(response, cookieName, cookie) {
  const headers = new Headers(response.headers);
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : response.headers.get("set-cookie") ? [response.headers.get("set-cookie")] : [];
  headers.delete("set-cookie");
  for (const existing of cookies) {
    if (existing.slice(0, existing.indexOf("=")).trim().toLowerCase() !== cookieName.toLowerCase()) {
      headers.append("set-cookie", existing);
    }
  }
  headers.append("set-cookie", cookie);
  const prepared = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
  return isBufferedResponse(response) ? markBufferedResponse(prepared) : prepared;
}
function releaseResponse(response) {
  try {
    const cancellation = response.body?.cancel();
    if (cancellation)
      cancellation.catch(() => {});
  } catch {}
}
function sameSessionData(left, right) {
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}
function session2(mount, overrideConfig = {}) {
  const normalized = isMount(mount) ? { auth: mount.auth, readonly: mount.readonly ?? false } : { auth: mount, readonly: false };
  return sessionGuard(normalized, overrideConfig);
}
var requireSession = createGuard(async (ctx, next, validator, errorConfig) => {
  const current = ctx.session;
  if (!current || !getSessionRequestState(current)?.original) {
    return sendError(errorConfig);
  }
  if (validator && !await validator(current)) {
    return sendError(errorConfig);
  }
  return await next();
}, { id: "require-session", code: 401, message: "Authentication required" });
// src/guard/static.guard.ts
var scopedMounts = new WeakMap;
function getScopedMount(options) {
  const root = options.root?.trim();
  const extensions = options.extensions?.filter((item) => item.trim()) ?? [];
  if (!root && extensions.length === 0)
    return;
  let mount = scopedMounts.get(options);
  if (!mount) {
    const server = root ? new StaticFileServer(root, extensions, { dev: options.dev === true }) : undefined;
    const additional = new Set(extensions);
    mount = {
      server,
      isFile: server ? (pathname) => server.isFile(pathname) : (pathname) => isFile(pathname, additional)
    };
    scopedMounts.set(options, mount);
  }
  return mount;
}
function normalizePrefix(prefix) {
  if (!prefix)
    return;
  let normalized = prefix.trim().replace(/\/+$/, "");
  if (!normalized)
    return;
  if (!normalized.startsWith("/"))
    normalized = `/${normalized}`;
  return normalized;
}
function matchesPrefix2(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
var staticFiles = createGuard(async (ctx, next, options) => {
  if (!["GET", "HEAD"].includes(ctx.req.method))
    return next();
  const config = options ?? {};
  const prefix = normalizePrefix(config.prefix);
  let pathname = ctx.req.path;
  if (prefix) {
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return next();
    }
    if (!matchesPrefix2(decoded, prefix))
      return next();
    pathname = decoded;
  }
  const mount = getScopedMount(config);
  const isFile = ctx.req.isFile || (mount ? mount.isFile(pathname) : false);
  if (!isFile)
    return next();
  const lookup = prefix && mount?.server ? pathname.slice(prefix.length) || "/" : undefined;
  const response = mount?.server ? await mount.server.serve(ctx.req, ctx.res, lookup) : await ctx.res.fileServer();
  if (response.status === 404) {
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(null, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
  if (ctx.req.method !== "HEAD")
    return response;
  return new Response(null, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  });
}, { id: "static-files" });
// src/guard/timeout.guard.ts
var timeout = createGuard(async (ctx, next, ms, errorConfig) => {
  let timer;
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => resolve(sendError(errorConfig)), ms);
  });
  try {
    return await Promise.race([next(), timeoutPromise]);
  } finally {
    if (timer)
      clearTimeout(timer);
  }
}, { id: "timeout-guard", code: 408, message: "Request Timeout" });
// src/guard/url.guard.ts
var DEFAULT_MAX_URL = 2048;
var DEFAULT_MAX_QUERY = 1024;
function decodeFully(value) {
  let decoded = value;
  let previous = "";
  while (decoded !== previous && decoded.includes("%")) {
    previous = decoded;
    decoded = decodeURIComponent(decoded);
  }
  return decoded;
}
function hasTraversalMarker(value) {
  return value.includes("../") || value.includes("..\\") || value.includes("/..");
}
var validateUrl = createGuard(async (ctx, next, options, errorConfig) => {
  const opts = typeof options === "number" ? { maxUrlLength: options } : options || {};
  const maxUrl = opts.maxUrlLength ?? DEFAULT_MAX_URL;
  const maxQuery = opts.maxQueryLength ?? DEFAULT_MAX_QUERY;
  let urlObj;
  try {
    urlObj = typeof ctx.req.url === "string" ? new URL(ctx.req.url, "http://localhost") : ctx.req.url;
  } catch {
    return sendError({
      code: 400,
      message: "Malformed URL structure."
    });
  }
  const fullUrl = urlObj.href;
  if (fullUrl.length > maxUrl) {
    return sendError({
      code: 414,
      message: `URI Too Long. Exceeds limit of ${maxUrl} characters.`
    });
  }
  const queryString = urlObj.search.startsWith("?") ? urlObj.search.slice(1) : urlObj.search;
  if (queryString.length > maxQuery) {
    return sendError({
      code: 414,
      message: `Query string too long. Exceeds limit of ${maxQuery} characters.`
    });
  }
  if (opts.sanitizePaths !== false) {
    let decodedPath;
    let decodedSearch;
    try {
      decodedPath = decodeFully(urlObj.pathname);
      decodedSearch = decodeFully(urlObj.search);
    } catch {
      return sendError({
        code: 400,
        message: "Malformed percent-encoding in URL."
      });
    }
    if (decodedPath.includes("\x00") || decodedSearch.includes("\x00")) {
      return sendError({
        code: 400,
        message: "Null byte injection detected in URL."
      });
    }
    if (hasTraversalMarker(decodedPath) || hasTraversalMarker(decodedSearch)) {
      return sendError({
        code: 400,
        message: "Path traversal attempt detected in URL."
      });
    }
  }
  const searchParams = urlObj.searchParams;
  const keysPresent = Array.from(searchParams.keys());
  if (keysPresent.length > 0) {
    if (opts.noDuplicates) {
      const uniqueKeys = new Set(keysPresent);
      if (uniqueKeys.size !== keysPresent.length) {
        return sendError({
          code: errorConfig.code ?? 400,
          message: "Duplicate query parameters are not allowed."
        });
      }
    }
    if (opts.allowedKeys) {
      const allowedSet = new Set(opts.allowedKeys);
      for (const key of keysPresent) {
        if (!allowedSet.has(key)) {
          return sendError({
            code: errorConfig.code ?? 400,
            message: `Unauthorized query parameter: '${key}'`
          });
        }
      }
    }
    if (opts.disallowedKeys) {
      const forbiddenSet = new Set(opts.disallowedKeys);
      for (const key of keysPresent) {
        if (forbiddenSet.has(key)) {
          return sendError({
            code: errorConfig.code ?? 400,
            message: `Forbidden query parameter: '${key}'`
          });
        }
      }
    }
    if (opts.patterns) {
      for (const [key, pattern] of Object.entries(opts.patterns)) {
        const values = searchParams.getAll(key);
        for (const val of values) {
          pattern.lastIndex = 0;
          const matches = pattern.test(val);
          pattern.lastIndex = 0;
          if (!matches) {
            return sendError({
              code: errorConfig.code ?? 400,
              message: `Invalid format for query parameter '${key}'.`
            });
          }
        }
      }
    }
  }
  return await next();
}, {
  id: "url-validator",
  code: 400,
  message: "URL validation failed"
});
// src/guard/urlencoded.guard.ts
var MALFORMED_PERCENT = /%(?![0-9A-Fa-f]{2})/;
var URLENCODED_TYPE = "application/x-www-form-urlencoded";
var urlencoded = createGuard(async (ctx, next, options, errorConfig) => {
  const contentTypeHeader = ctx.req.headers.get("content-type") ?? "";
  if (!contentTypeHeader.toLowerCase().startsWith(URLENCODED_TYPE)) {
    return next();
  }
  const maxAllowedBytes = resolveMaxSize(options?.maxSize);
  const declaredError = checkContentLength(ctx.req.headers, maxAllowedBytes);
  if (declaredError)
    return declaredError;
  if (options?.strict) {
    const body = await readBodyWithinLimit(ctx.req.request, maxAllowedBytes);
    if (body instanceof Response)
      return body;
    const rawText = new TextDecoder().decode(body);
    ctx.req["_txt"] = rawText;
    if (MALFORMED_PERCENT.test(rawText) || rawText.includes("\x00")) {
      return sendError(errorConfig);
    }
    const formData = new FormData;
    for (const [key, value] of new URLSearchParams(rawText)) {
      if (key.includes("\x00") || value.includes("\x00")) {
        return sendError(errorConfig);
      }
      formData.append(key, value);
    }
    ctx.req["_formData"] = formData;
    ctx.form = formDataToObject(formData);
    return next();
  }
  try {
    const body = await readBodyWithinLimit(ctx.req.request, maxAllowedBytes);
    if (body instanceof Response)
      return body;
    const formData = await new Response(body, {
      headers: { "content-type": contentTypeHeader }
    }).formData();
    ctx.req["_formData"] = formData;
    ctx.form = formDataToObject(formData);
  } catch {
    return sendError({ code: 400, message: "Invalid URL-encoded form data" });
  }
  return next();
}, {
  id: "urlencoded-parser",
  code: 400,
  message: "Invalid URL-encoded form data"
});
// src/schema/types.ts
function createIssue(code, path, message) {
  return { code, path: [...path], message };
}

class SchemaError extends Error {
  issues;
  constructor(issues) {
    const normalizedIssues = issues.map((issue) => ({
      code: issue.code ?? "custom",
      path: [...issue.path],
      message: issue.message
    }));
    super(normalizedIssues.map((issue) => issue.message).join(", "));
    this.name = "SchemaError";
    this.issues = normalizedIssues;
  }
}
function initialSchemaState() {
  return {
    optional: false,
    nullable: false,
    hasDefault: false,
    defaultValue: undefined
  };
}
function formatPath(path) {
  if (path.length === 0)
    return "value";
  let rendered = "";
  for (const segment of path) {
    if (typeof segment === "number") {
      rendered += `[${segment}]`;
    } else {
      rendered += rendered === "" ? segment : `.${segment}`;
    }
  }
  return `'${rendered}'`;
}

class Schema {
  "~standard";
  _state;
  constructor(state = initialSchemaState()) {
    this._state = state;
    this["~standard"] = {
      version: 1,
      vendor: "rossa",
      validate: (value) => {
        const result = this.safeParse(value);
        if (result.success)
          return { value: result.data };
        return {
          issues: result.error.issues.map((issue) => ({
            message: issue.message,
            path: issue.path
          }))
        };
      },
      jsonSchema: {
        input: (options) => this.toJSONSchema(options),
        output: (options) => this.toJSONSchema(options)
      }
    };
  }
  toJSONSchema(options = { target: "draft-2020-12" }) {
    return this._jsonSchema(options);
  }
  _isRequired() {
    return !this._state.optional && !this._state.hasDefault;
  }
  optional() {
    const clone = this._clone();
    clone._state.optional = true;
    return clone;
  }
  nullable() {
    const clone = this._clone();
    clone._state.nullable = true;
    return clone;
  }
  default(value) {
    const clone = this._clone();
    clone._state.hasDefault = true;
    clone._state.defaultValue = value;
    return clone;
  }
  _run(value, path, issues) {
    if (value === undefined) {
      if (this._state.hasDefault) {
        return this._state.defaultValue;
      }
      if (this._state.optional)
        return;
      issues.push(createIssue("required", path, `${formatPath(path)} is required`));
      return;
    }
    if (value === null) {
      if (this._state.nullable)
        return null;
      issues.push(createIssue("invalid_type", path, `${formatPath(path)} must not be null`));
      return;
    }
    return this._validate(value, path, issues);
  }
  safeParse(data) {
    const issues = [];
    const value = this._run(data, [], issues);
    if (issues.length > 0) {
      return { success: false, error: new SchemaError(issues) };
    }
    return { success: true, data: value };
  }
  parse(data) {
    const result = this.safeParse(data);
    if (!result.success)
      throw result.error;
    return result.data;
  }
}
// src/schema/json-schema.ts
function withSchemaState(node, state) {
  let result = node;
  if (state.nullable) {
    result = { anyOf: [result, { type: "null" }] };
  }
  if (state.hasDefault) {
    result = { ...result, default: state.defaultValue };
  }
  return result;
}
function stringJSONSchema(rules, state) {
  let minLength;
  let maxLength;
  let email = false;
  for (const rule of rules) {
    if (rule.kind === "min" && rule.value !== undefined) {
      minLength = minLength === undefined ? rule.value : Math.max(minLength, rule.value);
    } else if (rule.kind === "max" && rule.value !== undefined) {
      maxLength = maxLength === undefined ? rule.value : Math.min(maxLength, rule.value);
    } else if (rule.kind === "email") {
      email = true;
    }
  }
  const node = { type: "string" };
  if (minLength !== undefined)
    node.minLength = minLength;
  if (maxLength !== undefined)
    node.maxLength = maxLength;
  if (email)
    node.format = "email";
  return withSchemaState(node, state);
}
function numberJSONSchema(rules, state) {
  let minimum;
  let maximum;
  let integer = false;
  for (const rule of rules) {
    if (rule.kind === "min" && rule.value !== undefined) {
      minimum = minimum === undefined ? rule.value : Math.max(minimum, rule.value);
    } else if (rule.kind === "max" && rule.value !== undefined) {
      maximum = maximum === undefined ? rule.value : Math.min(maximum, rule.value);
    } else if (rule.kind === "int") {
      integer = true;
    }
  }
  const node = {
    type: integer ? "integer" : "number"
  };
  if (minimum !== undefined)
    node.minimum = minimum;
  if (maximum !== undefined)
    node.maximum = maximum;
  return withSchemaState(node, state);
}
function booleanJSONSchema(state) {
  return withSchemaState({ type: "boolean" }, state);
}
function arrayJSONSchema(items, rules, state) {
  let minItems;
  let maxItems;
  for (const rule of rules) {
    if (rule.kind === "min" && rule.value !== undefined) {
      minItems = minItems === undefined ? rule.value : Math.max(minItems, rule.value);
    } else if (rule.kind === "max" && rule.value !== undefined) {
      maxItems = maxItems === undefined ? rule.value : Math.min(maxItems, rule.value);
    }
  }
  const node = { type: "array", items };
  if (minItems !== undefined)
    node.minItems = minItems;
  if (maxItems !== undefined)
    node.maxItems = maxItems;
  return withSchemaState(node, state);
}
function objectJSONSchema(properties, required, state) {
  const node = { type: "object" };
  if (Object.keys(properties).length > 0) {
    node.properties = properties;
    if (required.length > 0)
      node.required = [...required];
  }
  node.additionalProperties = false;
  return withSchemaState(node, state);
}

// src/schema/primitives.ts
class StringSchema extends Schema {
  _rules;
  _coerce;
  constructor(options = {}) {
    super(options.state);
    this._rules = options.rules ? [...options.rules] : [];
    this._coerce = options.coerce ?? false;
  }
  _clone() {
    return new StringSchema({
      coerce: this._coerce,
      rules: this._rules,
      state: { ...this._state }
    });
  }
  min(length) {
    return this._withRule({ kind: "min", value: length });
  }
  max(length) {
    return this._withRule({ kind: "max", value: length });
  }
  email() {
    return this._withRule({ kind: "email" });
  }
  trim() {
    return this._withRule({ kind: "trim" });
  }
  _withRule(rule) {
    const clone = this._clone();
    clone._rules.push(rule);
    return clone;
  }
  _jsonSchema(_options) {
    return stringJSONSchema(this._rules, this._state);
  }
  _validate(value, path, issues) {
    let input = value;
    if (this._coerce && typeof input !== "string") {
      if (typeof input === "number" || typeof input === "boolean" || typeof input === "bigint") {
        input = String(input);
      }
    }
    if (typeof input !== "string") {
      issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be a string`));
      return;
    }
    const text = this._rules.some((rule) => rule.kind === "trim") ? input.trim() : input;
    for (const rule of this._rules) {
      if (rule.kind === "min" && text.length < rule.value) {
        issues.push(createIssue("too_small", path, `${formatPath(path)} must have at least ${rule.value} characters`));
      }
      if (rule.kind === "max" && text.length > rule.value) {
        issues.push(createIssue("too_big", path, `${formatPath(path)} must have at most ${rule.value} characters`));
      }
      if (rule.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        issues.push(createIssue("invalid_string", path, `${formatPath(path)} must be a valid email`));
      }
    }
    return text;
  }
}

class NumberSchema extends Schema {
  _rules;
  _coerce;
  constructor(options = {}) {
    super(options.state);
    this._rules = options.rules ? [...options.rules] : [];
    this._coerce = options.coerce ?? false;
  }
  _clone() {
    return new NumberSchema({
      coerce: this._coerce,
      rules: this._rules,
      state: { ...this._state }
    });
  }
  min(minimum) {
    return this._withRule({ kind: "min", value: minimum });
  }
  max(maximum) {
    return this._withRule({ kind: "max", value: maximum });
  }
  int() {
    return this._withRule({ kind: "int" });
  }
  _withRule(rule) {
    const clone = this._clone();
    clone._rules.push(rule);
    return clone;
  }
  _jsonSchema(_options) {
    return numberJSONSchema(this._rules, this._state);
  }
  _validate(value, path, issues) {
    let input = value;
    if (this._coerce && typeof input === "string") {
      const trimmed = input.trim();
      const parsed = trimmed === "" ? Number.NaN : Number(trimmed);
      if (!Number.isFinite(parsed)) {
        issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be a number`));
        return;
      }
      input = parsed;
    }
    if (typeof input !== "number" || !Number.isFinite(input)) {
      issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be a number`));
      return;
    }
    for (const rule of this._rules) {
      if (rule.kind === "min" && input < rule.value) {
        issues.push(createIssue("too_small", path, `${formatPath(path)} must be at least ${rule.value}`));
      }
      if (rule.kind === "max" && input > rule.value) {
        issues.push(createIssue("too_big", path, `${formatPath(path)} must be at most ${rule.value}`));
      }
      if (rule.kind === "int" && !Number.isInteger(input)) {
        issues.push(createIssue("invalid_number", path, `${formatPath(path)} must be an integer`));
      }
    }
    return input;
  }
}

class BooleanSchema extends Schema {
  _coerce;
  constructor(options = {}) {
    super(options.state);
    this._coerce = options.coerce ?? false;
  }
  _clone() {
    return new BooleanSchema({
      coerce: this._coerce,
      state: { ...this._state }
    });
  }
  _jsonSchema(_options) {
    return booleanJSONSchema(this._state);
  }
  _validate(value, path, issues) {
    let input = value;
    if (this._coerce && typeof input === "string") {
      const normalized = input.toLowerCase();
      if (normalized === "true" || normalized === "1") {
        input = true;
      } else if (normalized === "false" || normalized === "0") {
        input = false;
      } else {
        issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be a boolean`));
        return;
      }
    }
    if (typeof input !== "boolean") {
      issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be a boolean`));
      return;
    }
    return input;
  }
}
// src/schema/object.ts
class ArraySchema extends Schema {
  _item;
  _rules;
  constructor(item, options = {}) {
    super(options.state);
    this._item = item;
    this._rules = options.rules ? [...options.rules] : [];
  }
  _clone() {
    return new ArraySchema(this._item, {
      rules: this._rules,
      state: { ...this._state }
    });
  }
  min(length) {
    return this._withRule({ kind: "min", value: length });
  }
  max(length) {
    return this._withRule({ kind: "max", value: length });
  }
  _withRule(rule) {
    const clone = this._clone();
    clone._rules.push(rule);
    return clone;
  }
  _jsonSchema(options) {
    return arrayJSONSchema(this._item.toJSONSchema(options), this._rules, this._state);
  }
  _validate(value, path, issues) {
    if (!Array.isArray(value)) {
      issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be an array`));
      return;
    }
    for (const rule of this._rules) {
      if (rule.kind === "min" && value.length < rule.value) {
        issues.push(createIssue("too_small", path, `${formatPath(path)} must have at least ${rule.value} items`));
      }
      if (rule.kind === "max" && value.length > rule.value) {
        issues.push(createIssue("too_big", path, `${formatPath(path)} must have at most ${rule.value} items`));
      }
    }
    return value.map((item, index) => this._item._run(item, [...path, index], issues));
  }
}

class ObjectSchema extends Schema {
  shape;
  constructor(shape, options = {}) {
    super(options.state);
    this.shape = shape;
  }
  _clone() {
    return new ObjectSchema(this.shape, {
      state: { ...this._state }
    });
  }
  _jsonSchema(options) {
    const properties = {};
    const required = [];
    for (const key of Object.keys(this.shape)) {
      const field = this.shape[key];
      if (!field)
        continue;
      properties[key] = field.toJSONSchema(options);
      if (field._isRequired())
        required.push(key);
    }
    return objectJSONSchema(properties, required, this._state);
  }
  _validate(value, path, issues) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      issues.push(createIssue("invalid_type", path, `${formatPath(path)} must be an object`));
      return;
    }
    const input = value;
    const output = {};
    for (const key of Object.keys(this.shape)) {
      const field = this.shape[key];
      if (!field)
        continue;
      const hasKey = Object.hasOwn(input, key);
      const parsed = field._run(hasKey ? input[key] : undefined, [...path, key], issues);
      if (!hasKey && parsed === undefined)
        continue;
      output[key] = parsed;
    }
    return output;
  }
}
// src/schema/union.ts
class UnionSchema extends Schema {
  _schemas;
  constructor(schemas, options = {}) {
    super(options.state);
    if (schemas.length === 0) {
      throw new RangeError("A union schema requires at least one branch");
    }
    this._schemas = [...schemas];
  }
  _clone() {
    return new UnionSchema(this._schemas, {
      state: { ...this._state }
    });
  }
  _jsonSchema(options) {
    return withSchemaState({ anyOf: this._schemas.map((schema) => schema.toJSONSchema(options)) }, this._state);
  }
  _validate(value, path, issues) {
    const failures = [];
    for (let index = 0;index < this._schemas.length; index += 1) {
      const schema = this._schemas[index];
      if (!schema)
        continue;
      const branchIssues = [];
      const parsed = schema._run(value, path, branchIssues);
      if (branchIssues.length === 0)
        return parsed;
      failures.push({ branch: index, issues: branchIssues });
    }
    for (const failure of failures) {
      for (const issue of failure.issues) {
        issues.push(createIssue("invalid_union", issue.path, `union branch ${failure.branch}: ${issue.message}`));
      }
    }
    return;
  }
}
// src/schema/z.ts
var string = () => new StringSchema;
var number = () => new NumberSchema;
var boolean = () => new BooleanSchema;
var array = (item) => new ArraySchema(item);
var object = (shape) => new ObjectSchema(shape);
var union = (schemas) => new UnionSchema(schemas);
var coerce = {
  string: () => new StringSchema({ coerce: true }),
  number: () => new NumberSchema({ coerce: true }),
  boolean: () => new BooleanSchema({ coerce: true })
};
// src/auth/jwt/jwt-engine.ts
import { createHmac, randomUUID as randomUUID2, timingSafeEqual } from "crypto";

class JwtEngine {
  secretKey;
  constructor(secret) {
    if (!secret) {
      throw new Error("JWT secret key must be provided.");
    }
    this.secretKey = Buffer.from(secret, "utf8");
  }
  sign(payload, expiresInMinutes = 15) {
    if (!Number.isFinite(expiresInMinutes) || expiresInMinutes <= 0) {
      throw new RangeError("Token validity must be a positive number of minutes.");
    }
    return this.build(payload, expiresInMinutes * 60);
  }
  signSeconds(payload, expiresInSeconds) {
    if (!Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) {
      throw new RangeError("Token lifetime must be a positive number of seconds.");
    }
    return this.build(payload, expiresInSeconds);
  }
  build(payload, lifetimeSeconds) {
    const header = { alg: "HS256", typ: "JWT" };
    const now = Math.floor(Date.now() / 1000);
    const fullPayload = {
      ...payload,
      iat: now,
      exp: now + lifetimeSeconds,
      jti: randomUUID2()
    };
    const encodedHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
    const encodedPayload = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
    const unsignedToken = `${encodedHeader}.${encodedPayload}`;
    const signature = createHmac("sha256", this.secretKey).update(unsignedToken).digest("base64url");
    return `${unsignedToken}.${signature}`;
  }
  inspect(token) {
    try {
      const parts = token.split(".");
      if (parts.length !== 3)
        return { ok: false, reason: "invalid" };
      const [encodedHeader, encodedPayload, providedSignature] = parts;
      const unsignedToken = `${encodedHeader}.${encodedPayload}`;
      const header = JSON.parse(Buffer.from(encodedHeader || "", "base64url").toString("utf8"));
      if (!header || typeof header !== "object" || header.alg !== "HS256" || header.typ !== "JWT")
        return { ok: false, reason: "invalid" };
      const expectedSignature = createHmac("sha256", this.secretKey).update(unsignedToken).digest("base64url");
      const expectedBuffer = Buffer.from(expectedSignature);
      const providedBuffer = Buffer.from(providedSignature || "");
      if (expectedBuffer.length !== providedBuffer.length || !timingSafeEqual(expectedBuffer, providedBuffer)) {
        return { ok: false, reason: "invalid" };
      }
      const payload = JSON.parse(Buffer.from(encodedPayload || "", "base64url").toString("utf8"));
      if (!payload || typeof payload !== "object" || !Number.isFinite(payload.iat) || !Number.isFinite(payload.exp))
        return { ok: false, reason: "invalid" };
      const now = Math.floor(Date.now() / 1000);
      if (payload.exp <= now) {
        return { ok: false, reason: "expired" };
      }
      return { ok: true, payload };
    } catch {
      return { ok: false, reason: "invalid" };
    }
  }
  verify(token) {
    const inspection = this.inspect(token);
    return inspection.ok ? inspection.payload : null;
  }
  issue(data, daysValid = 7) {
    return this.signSeconds(data, daysValid * 24 * 60 * 60);
  }
}

// src/auth/jwt/jwt-service.ts
class JWTAuthService {
  refreshTokens;
  config;
  engine;
  constructor(refreshTokens, secret, config = {}) {
    this.refreshTokens = refreshTokens;
    this.engine = new JwtEngine(secret);
    const { refreshValidity = 7, tokenValidity = 15 } = config;
    if (!Number.isFinite(refreshValidity) || refreshValidity <= 0) {
      throw new RangeError("Refresh token validity must be a positive number of days.");
    }
    if (!Number.isFinite(tokenValidity) || tokenValidity <= 0) {
      throw new RangeError("Access token validity must be a positive number of minutes.");
    }
    this.config = { refreshValidity, tokenValidity };
  }
  async init() {
    await this.refreshTokens.initialize?.();
  }
  sign(payload, lifetimeSeconds) {
    if (lifetimeSeconds === undefined) {
      return this.engine.sign(payload, this.config.tokenValidity);
    }
    return this.engine.signSeconds(payload, lifetimeSeconds);
  }
  verify(token) {
    return this.engine.verify(token);
  }
  async consume(token) {
    const result = await this.consumeWithReason(token);
    return result.ok ? result.claims : null;
  }
  async consumeWithReason(token) {
    const inspection = this.engine.inspect(token);
    if (!inspection.ok) {
      return { ok: false, reason: inspection.reason };
    }
    const consumed = await this.refreshTokens.consume(token);
    if (!consumed)
      return { ok: false, reason: "reused" };
    return { ok: true, claims: inspection.payload };
  }
  async deleteExpired(before = Date.now()) {
    return this.refreshTokens.deleteExpired?.(before);
  }
  async issue(payload) {
    const refreshToken = this.engine.issue(payload, this.config.refreshValidity);
    const expiresAt = Date.now() + this.config.refreshValidity * 24 * 60 * 60 * 1000;
    await this.refreshTokens.save(refreshToken, expiresAt);
    return {
      accessToken: this.sign(payload),
      refreshToken
    };
  }
}
// src/auth/session/session-store.ts
function isSessionStore(value) {
  if (!value || typeof value !== "object")
    return false;
  const candidate = value;
  return typeof candidate.load === "function" && typeof candidate.commit === "function";
}

// src/auth/session/sid-generator.ts
import { randomBytes } from "crypto";

// src/auth/session/signator.ts
import { createHmac as createHmac2, createHash, timingSafeEqual as timingSafeEqual2 } from "crypto";

class Signator {
  salt;
  key;
  constructor(salt) {
    this.salt = salt;
    this.key = createHash("sha256").update(salt).digest();
  }
  getSignature(val) {
    return createHmac2("sha256", this.key).update(val).digest("base64url");
  }
  sign(val) {
    const sig = this.getSignature(val);
    return `${val}.${sig}`;
  }
  unsign(signedVal) {
    const separatorIndex = signedVal.indexOf(".");
    if (separatorIndex === -1) {
      return null;
    }
    const val = signedVal.slice(0, separatorIndex);
    const sig = signedVal.slice(separatorIndex + 1);
    if (this.verifySignature(val, sig)) {
      return val;
    }
    return null;
  }
  verifySignature(val, providedSig) {
    const expectedSig = Buffer.from(this.getSignature(val), "utf8");
    const incomingSig = Buffer.from(providedSig, "utf8");
    if (expectedSig.length !== incomingSig.length) {
      return false;
    }
    return timingSafeEqual2(expectedSig, incomingSig);
  }
}

// src/auth/session/sid-generator.ts
class SidGenerator {
  signer;
  constructor(salt) {
    this.signer = new Signator(salt);
  }
  generate(len = 21) {
    const rawUrlSafeBase64 = randomBytes(len).toString("base64url");
    return this.signer.sign(rawUrlSafeBase64);
  }
}

// src/auth/session/auth-interface.ts
var DAY_IN_MILLISECONDS = 86400000;

class SessionAuthInterface extends SidGenerator {
  config;
  store;
  constructor(config, salt, store) {
    if (typeof salt !== "string" || salt.trim().length === 0) {
      throw new Error("Session signing secret must be provided.");
    }
    if (!isSessionStore(store)) {
      throw new Error("Session store migration required: provide load() and atomic commit().");
    }
    super(salt);
    this.store = store;
    config.COOKIE_NAME = config.COOKIE_NAME ?? "session";
    const {
      COOKIE_NAME = "session",
      COOKIE_LIFETIME = 31,
      COOKIE_DOMAIN = undefined,
      COOKIE_PATH = "/",
      COOKIE_HTTPONLY = true,
      COOKIE_SECURE = true,
      COOKIE_SAMESITE = "Lax",
      MAX_COOKIE_SIZE = 4093,
      SESSION_LIFETIME = 31
    } = config;
    this.config = {
      COOKIE_NAME,
      COOKIE_LIFETIME,
      COOKIE_DOMAIN,
      COOKIE_PATH,
      COOKIE_HTTPONLY,
      COOKIE_SECURE,
      COOKIE_SAMESITE,
      MAX_COOKIE_SIZE,
      SESSION_LIFETIME
    };
  }
  async init() {}
  async openSession(sid, readonly = false) {
    if (sid && this.signer.unsign(sid)) {
      return await this.fetchSession(sid, readonly);
    }
    return this.new({ readonly });
  }
  async fetchSession(sid, readonly) {
    const row = await this.store.load(sid);
    if (row) {
      if (typeof row.version !== "string" || row.version.length === 0 || !row.data || typeof row.data !== "object" || Array.isArray(row.data) || !Number.isFinite(row.expiresAtMs)) {
        throw new Error("Session store returned a malformed record.");
      }
      const initialData = { ...row.data };
      const session = new ServerSide(sid, initialData, readonly, false, true);
      setSessionRequestState(session, {
        original: { sid, version: row.version },
        originalData: structuredClone(initialData),
        targetSid: sid,
        rotated: false,
        managed: false
      });
      return this.materialize(session);
    }
    return this.new({ readonly });
  }
  new({ readonly = false }) {
    const sid = this.generate();
    const session = new ServerSide(sid, {}, readonly, true, false);
    setSessionRequestState(session, { targetSid: sid, originalData: {}, rotated: false, managed: false });
    return this.materialize(session);
  }
  get readonly() {
    return this.materialize(new ServerSide(this.generate(), {}, true));
  }
  materialize(session) {
    const exposed = session.session;
    const state = getSessionRequestState(session);
    if (state) {
      state.stageRotation = () => this.rotateSession(session);
      setSessionRequestState(exposed, state);
    }
    return exposed;
  }
  async rotateSession(session) {
    if (session.isReadOnly) {
      console.warn("session: readonly");
      return;
    }
    const state = getSessionRequestState(session);
    if (!state?.managed) {
      throw new Error("session: rotate() requires a writable session() guard.");
    }
    state.targetSid = this.generate();
    session.sid = state.targetSid;
    session.isModified = true;
    state.rotated = true;
  }
  get getSessionExpirationDate() {
    return new Date(Date.now() + this.config.SESSION_LIFETIME * DAY_IN_MILLISECONDS);
  }
  get getCookieExpirationDate() {
    return new Date(Date.now() + this.config.COOKIE_LIFETIME * DAY_IN_MILLISECONDS);
  }
  isNotExpired(_date) {
    const expireTime = _date.getTime();
    const currentTime = Date.now();
    return expireTime > currentTime;
  }
  buildCookieString(session, expirationOverride, sameSiteOverride) {
    const parts = [`${this.config.COOKIE_NAME}=${session.sid}`];
    parts.push(`Path=${this.config.COOKIE_PATH}`);
    if (this.config.COOKIE_DOMAIN) {
      parts.push(`Domain=${this.config.COOKIE_DOMAIN}`);
    }
    if (typeof expirationOverride === "number") {
      parts.push(`Max-Age=${expirationOverride}`);
    } else {
      const expiryDate = expirationOverride || this.getCookieExpirationDate;
      parts.push(`Expires=${expiryDate.toUTCString()}`);
    }
    if (this.config.COOKIE_HTTPONLY)
      parts.push("HttpOnly");
    if (this.config.COOKIE_SECURE)
      parts.push("Secure");
    const sameSite = sameSiteOverride || this.config.COOKIE_SAMESITE;
    if (sameSite)
      parts.push(`SameSite=${sameSite}`);
    const finalCookieString = parts.join("; ");
    const byteLength = Buffer.byteLength(finalCookieString, "utf8");
    const maxSize = this.config.MAX_COOKIE_SIZE;
    if (byteLength > maxSize) {
      throw new Error(`[Framework Guard] Cookie exceeds maximum allowed size! ` + `Size: ${byteLength} bytes. Max allowed: ${maxSize} bytes. ` + `The browser will reject this cookie.`);
    }
    return finalCookieString;
  }
  setCookie(session, headers) {
    const cookieString = this.buildCookieString(session);
    headers.append("Set-Cookie", cookieString);
  }
  removeCookie(session, headers) {
    const cookieString = this.buildCookieString(session, 0);
    headers.append("Set-Cookie", cookieString);
  }
  async loadHeader(req, readonly = false) {
    const cookieHeader = req.headers.get("cookie");
    if (cookieHeader) {
      const match = cookieHeader.match(new RegExp(`(^| )${this.config.COOKIE_NAME}=([^;]+)`));
      if (match) {
        const sid = match[2];
        return [sid, await this.openSession(sid, readonly)];
      }
    }
    return [undefined, this.new({ readonly })];
  }
}
// src/services/field.service.ts
class _FieldScope {
  static registry = new Map;
  static register(data) {
    for (const [name, initial] of Object.entries(data)) {
      const state = Object.seal({ ...initial });
      this.registry.set(name, state);
    }
    return {
      use: (name) => this.use(name)
    };
  }
  static use(scopeName) {
    return new Proxy({}, {
      get: (_target, propName) => {
        return (_value, context) => {
          if (context.kind !== "field") {
            throw new Error("Field decorators can only be used on class fields.");
          }
          return function() {
            const scope = _FieldScope.registry.get(scopeName);
            return scope ? scope[propName] : undefined;
          };
        };
      }
    });
  }
}
var Field = _FieldScope;
// src/services/scope.service.ts
class _Scope {
  static registry = new Map;
  static register(data) {
    for (const [name, initial] of Object.entries(data)) {
      this.registry.set(name, Object.seal({ ...initial }));
    }
    return {
      use: (name) => this.use(name)
    };
  }
  static use(name) {
    const scope = this.registry.get(name);
    if (!scope) {
      throw new Error(`Scope "${name}" has not been registered.`);
    }
    return scope;
  }
}
var Scope = _Scope;
export {
  AdapterBackendUnavailableError,
  ArraySchema,
  BROADCAST_ENVELOPE_VERSION,
  BooleanSchema,
  Column,
  DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES2 as DEFAULT_BROADCAST_MAX_ENVELOPE_BYTES,
  DEFAULT_BROADCAST_MAX_ID_BYTES2 as DEFAULT_BROADCAST_MAX_ID_BYTES,
  DEFAULT_MAX_SIZE2 as DEFAULT_MAX_SIZE,
  DEFAULT_TOPIC_HISTORY_LIMIT,
  DatabaseError,
  DbInspector,
  DbRepository,
  DbRowDecodeError,
  DbSchema,
  Field,
  ForeignKeyError,
  InvalidBroadcastEnvelopeError,
  JWTAuthService,
  JwtEngine,
  METRIC_HISTOGRAM_BOUNDS_MS,
  McpController,
  McpServer2 as McpServer,
  Methods,
  MetricsRegistry,
  NumberSchema,
  ObjectSchema,
  PluginCleanupError,
  PluginStartupError,
  req as Req,
  res as Res,
  Rossa,
  RouterManager,
  Schema,
  SchemaError,
  Scope,
  ServerSide,
  SessionAuthInterface,
  SharedWssBackendError,
  SqliteAdmissionTimeoutError,
  StringSchema,
  TopicStateCapacityError,
  UnionSchema,
  UniqueConstraintError,
  WSSMAN,
  Websocket,
  WssManager,
  apiKey,
  auth,
  authBearer,
  authorize,
  configureSqlite,
  contentType,
  cookies,
  cors,
  createGuard,
  createPlugin,
  createRedisBroadcastTransport,
  createRedisClient,
  createRedisPresenceStore,
  createRedisRateLimitStore,
  createRedisSessionStore,
  createServiceToken,
  createSqliteDatabase,
  csrf,
  ctx,
  deny,
  errorHandler,
  generateFetchClient,
  generateOpenAPIDocument,
  generateTypeScriptFetchClient,
  getDialect,
  header,
  healthPlugin,
  ipFilter,
  isLocalRedirectTarget,
  json,
  jwtAuth,
  jwtRefresh,
  jwtRotate,
  keys,
  logger,
  loggerFN,
  mapDbRepository,
  mariadbDialect,
  mcp,
  multipart,
  mysqlDialect,
  observeDatabase,
  observeMcpTool,
  openAPIDocsHTML,
  operation,
  operationInput,
  postgresDialect,
  rateLimit,
  requestLoggingPlugin,
  requireSession,
  responseSchema,
  route,
  sanitize,
  security,
  sendError,
  session2 as session,
  smartCache,
  sqliteDialect,
  sqliteIntegrityCheck,
  sqliteWalCheckpoint,
  staticFiles,
  subManager,
  t,
  timeout,
  urlencoded,
  use,
  validateBroadcastEnvelope,
  validateForm,
  validateQuery,
  validateUrl,
  wss,
  exports_z as z
};
