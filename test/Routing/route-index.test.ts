import { describe, expect, it } from "bun:test";
import { RouterManager } from "../../src/router/router.main";
import type { HttpRouteMatch } from "../../src/router/router.main";
import { Methods } from "../../src/router/methods.router";
import type { methodsKeys } from "../../src/router/methods.router";
import { route } from "../../src/router/@";
import { toRoutePath } from "../../src/router/route-path";
import type { ctx } from "../../src/http/ctx";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

class DifferentialRouter extends RouterManager {
  linear(method: methodsKeys, url: string): HttpRouteMatch {
    return this.matchLinear(method, url);
  }

  indexed(method: methodsKeys, url: string): HttpRouteMatch {
    return this.match(method, url);
  }

  addRoute(
    path: string,
    handlers: Partial<Record<methodsKeys, () => Response>>,
    options?: { replace?: boolean },
  ): void {
    this.registerHandlerRoute(path, handlers, options);
  }
}

@route("/overlap/:id")
class OverlapDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ route: "overlap-dynamic", id: params.id });
  }
}

@route("/overlap/special")
class OverlapStatic extends Methods {
  get({ res }: ctx): Response {
    return res.json({ route: "overlap-static" });
  }
}

@route("/overlap/special")
class DuplicateOverlapStatic extends Methods {
  get({ res }: ctx): Response {
    return res.json({ route: "duplicate-overlap-static" });
  }
}

@route("/overlap/:id/deep")
class OverlapDeepDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ route: "overlap-deep-dynamic", id: params.id });
  }
}

@route("/overlap/special/deep")
class OverlapDeepStatic extends Methods {
  get({ res }: ctx): Response {
    return res.json({ route: "overlap-deep-static" });
  }
}

@route("/multi/x")
class MultiStatic extends Methods {
  get({ res }: ctx): Response {
    return res.text("multi-static");
  }
}

@route("/multi/:a/:b")
class MultiDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ route: "multi-dynamic", a: params.a, b: params.b });
  }
}

@route("/:tenant/items")
class TenantDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ route: "tenant-dynamic", tenant: params.tenant });
  }
}

@route("/acme/items")
class TenantStatic extends Methods {
  get({ res }: ctx): Response {
    return res.text("tenant-static");
  }
}

@route("/cases/:value")
class CaseDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ route: "case-dynamic", value: params.value });
  }
}

@route("/cases/Case")
class CaseStatic extends Methods {
  get({ res }: ctx): Response {
    return res.text("case-static");
  }
}

@route("/literal/*")
class LiteralStar extends Methods {
  get({ res }: ctx): Response {
    return res.text("literal-star");
  }
}

@route("/")
class RootRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text("root");
  }
}

@route("/methods/all")
class MethodsAll extends Methods {
  get({ res }: ctx): Response {
    return res.text("get");
  }

  post({ res }: ctx): Response {
    return res.text("post");
  }

  put({ res }: ctx): Response {
    return res.text("put");
  }

  patch({ res }: ctx): Response {
    return res.text("patch");
  }

  delete({ res }: ctx): Response {
    return res.text("delete");
  }

  head({ res }: ctx): Response {
    return res.text("head");
  }
}

@route("/methods/get-only")
class MethodsGetOnly extends Methods {
  get({ res }: ctx): Response {
    return res.text("get-only");
  }
}

@route("/events/stream")
class EventStreamRoute extends Methods {
  get({ res }: ctx): Response {
    return res.text("event-get");
  }

  event({ res }: ctx): Response {
    return res.text("event");
  }
}

@route("/params/:first/:second")
class TwoParams extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ first: params.first, second: params.second });
  }
}

@route("/alias/item")
class AliasStatic extends Methods {
  get({ res }: ctx): Response {
    return res.text("alias-static");
  }
}

@route("/aliased/:id")
class AliasDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ id: params.id });
  }
}

@route("/")
class AliasRoot extends Methods {
  get({ res }: ctx): Response {
    return res.text("alias-root");
  }
}

@route("/late/static")
class LateStatic extends Methods {
  get({ res }: ctx): Response {
    return res.text("late-static");
  }
}

@route("/late/:id")
class LateDynamic extends Methods {
  get({ params, res }: ctx): Response {
    return res.json({ id: params.id });
  }
}

@route("/late-two/static")
class LateStaticTwo extends Methods {
  get({ res }: ctx): Response {
    return res.text("late-static-two");
  }
}

const DYNAMIC_FIRST_ORDER = [
  OverlapDynamic,
  OverlapStatic,
  MultiStatic,
  MultiDynamic,
  TenantDynamic,
  TenantStatic,
  CaseDynamic,
  CaseStatic,
  OverlapDeepDynamic,
  OverlapDeepStatic,
  LiteralStar,
  RootRoute,
  MethodsAll,
  MethodsGetOnly,
  EventStreamRoute,
  TwoParams,
] as const;

const STATIC_FIRST_ORDER = [
  OverlapStatic,
  OverlapDynamic,
  MultiDynamic,
  MultiStatic,
  TenantStatic,
  TenantDynamic,
  CaseStatic,
  CaseDynamic,
  OverlapDeepStatic,
  OverlapDeepDynamic,
  LiteralStar,
  RootRoute,
  MethodsAll,
  MethodsGetOnly,
  EventStreamRoute,
  TwoParams,
] as const;

function createRouter(
  order: readonly (typeof Methods)[],
  basePath = "",
): DifferentialRouter {
  const router = new DifferentialRouter(basePath);
  router.register(...order);
  return router;
}

// ---------------------------------------------------------------------------
// Differential helpers
// ---------------------------------------------------------------------------

/**
 * Mirrors the dispatch-side route identity: URL pathname through
 * `toRoutePath()`, with any query preserved so the matcher's own strip is covered.
 */
function matcherInput(url: string): string {
  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) return toRoutePath(url);
  return toRoutePath(url.slice(0, queryIndex)) + url.slice(queryIndex);
}

function expectEquivalent(
  router: DifferentialRouter,
  method: methodsKeys,
  url: string,
  label: string,
): void {
  const linear = router.linear(method, url);
  const indexed = router.indexed(method, url);

  expect(indexed.handler, `${label} ${method} ${url} handler`).toBe(linear.handler);
  expect(indexed.guards, `${label} ${method} ${url} guards`).toEqual(linear.guards);
  expect(indexed.controller, `${label} ${method} ${url} controller`).toBe(linear.controller);
  expect(indexed.methodKeys, `${label} ${method} ${url} methodKeys`).toEqual(linear.methodKeys);
  expect(indexed.params, `${label} ${method} ${url} params`).toEqual(linear.params);
  expect(indexed.operation, `${label} ${method} ${url} operation`).toEqual(linear.operation);
}

const SUPPORTED_METHODS: readonly methodsKeys[] = [
  "GET",
  "POST",
  "PUT",
  "HEAD",
  "DELETE",
  "PATCH",
  "OPTIONS",
  "EVENT",
];

const UNSUPPORTED_METHODS = ["TRACE", "CONNECT"] as unknown as methodsKeys[];

const MATRIX_METHODS: readonly methodsKeys[] = [
  ...SUPPORTED_METHODS,
  ...UNSUPPORTED_METHODS,
];

const MATRIX_REQUESTS = [
  // Same segment count: literal/parameter overlap.
  "/overlap/special",
  "/overlap/special/",
  "/overlap/special//",
  "/overlap/special///",
  "/overlap/other",
  "/overlap/other/",
  "/overlap/other//",
  "/overlap/other///",
  "/overlap/special/deep",
  "/overlap/special/deep/",
  "/overlap/special/deep//",
  "/overlap/special/deep///",
  "/overlap/other/deep",
  "/overlap/other/deep/",

  // Different segment counts.
  "/multi/x",
  "/multi/x/",
  "/multi/x//",
  "/multi/x/y",
  "/multi/x/y/",
  "/multi/x/y//",
  "/multi/x/y/z",

  // Parameter-first vs literal-first in the same bucket.
  "/acme/items",
  "/acme/items/",
  "/acme/items//",
  "/other/items",
  "/cases/Case",
  "/cases/Case/",
  "/cases/Case//",
  "/cases/Case///",
  "/cases/case",
  "/cases/case/",

  // Literal star.
  "/literal/*",
  "/literal/*/",
  "/literal/*//",
  "/literal/item",

  // Root forms.
  "/",
  "//",
  "///",
  "////",

  // Method eligibility.
  "/methods/all",
  "/methods/all/",
  "/methods/get-only",
  "/methods/missing",

  // EVENT vs GET.
  "/events/stream",
  "/events/stream/",
  "/events/missing",

  // Query strings.
  "/overlap/special?view=full",
  "/params/a/b?x=1?y=2",
  "/methods/all/?drop=this",

  // Params, encoded separators, malformed escapes, empty segments.
  "/params/a/b",
  "/params/a/b/",
  "/params/a/b//",
  "/params/a//b",
  "/params/a%2Fb/bad%ZZ",
  "/params/%E2%9C%93/%E4%BE%8B/",
  "/params/a%5Cb/bad%",
  "/params/",
  "/params//y",

  // Case sensitivity and misses.
  "/Overlap/special",
  "/overlap/Special",
  "/missing",
  "relative",
  "overlap/special",
] as const;

const MATRIX_ROUTERS = [
  {
    label: "dynamic-first",
    router: createRouter(DYNAMIC_FIRST_ORDER),
    prefix: "",
  },
  {
    label: "static-first",
    router: createRouter(STATIC_FIRST_ORDER),
    prefix: "",
  },
  {
    label: "base-path",
    router: createRouter(DYNAMIC_FIRST_ORDER, "/api//"),
    prefix: "/api",
  },
] as const;

const ROUTE_MATRIX = MATRIX_ROUTERS.flatMap(({ label, router, prefix }) =>
  MATRIX_METHODS.flatMap((method) =>
    MATRIX_REQUESTS.map((url) => ({
      label,
      router,
      method,
      url: prefix && url.startsWith("/") ? prefix + url : url,
    })),
  ),
);

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("indexed HTTP route matcher differential oracle", () => {
  it(`matches the linear matcher across ${ROUTE_MATRIX.length} route/method/path cases`, () => {
    let comparisons = 0;

    for (const { label, router, method, url } of ROUTE_MATRIX) {
      expectEquivalent(router, method, matcherInput(url), label);
      comparisons += 1;
    }

    expect(comparisons).toBe(ROUTE_MATRIX.length);
  });

  it("keeps registration order as the priority between literals and parameters", () => {
    const dynamicFirst = MATRIX_ROUTERS[0].router;
    const staticFirst = MATRIX_ROUTERS[1].router;

    const expectWinner = (
      router: DifferentialRouter,
      url: string,
      controller: typeof Methods,
      params: Record<string, string>,
    ) => {
      const input = matcherInput(url);
      expect(router.indexed("GET", input).controller).toBe(controller);
      expect(router.linear("GET", input).controller).toBe(controller);
      expect(router.indexed("GET", input).params).toEqual(params);
      expectEquivalent(router, "GET", input, "priority");
    };

    expectWinner(dynamicFirst, "/overlap/special", OverlapDynamic, { id: "special" });
    expectWinner(staticFirst, "/overlap/special", OverlapStatic, {});
    expectWinner(dynamicFirst, "/overlap/special/deep", OverlapDeepDynamic, { id: "special" });
    expectWinner(staticFirst, "/overlap/special/deep", OverlapDeepStatic, {});
    expectWinner(dynamicFirst, "/acme/items", TenantDynamic, { tenant: "acme" });
    expectWinner(staticFirst, "/acme/items", TenantStatic, {});
    expectWinner(dynamicFirst, "/cases/Case", CaseDynamic, { value: "Case" });
    expectWinner(staticFirst, "/cases/Case", CaseStatic, {});

    // Different segment counts never compete.
    expectWinner(dynamicFirst, "/multi/x", MultiStatic, {});
    expectWinner(dynamicFirst, "/multi/x/y", MultiDynamic, { a: "x", b: "y" });
    expectWinner(staticFirst, "/multi/x", MultiStatic, {});
    expectWinner(staticFirst, "/multi/x/y", MultiDynamic, { a: "x", b: "y" });
  });

  it("admits exactly the routePath alias set for static, dynamic and root paths", () => {
    const staticRouter = new DifferentialRouter();
    staticRouter.register(AliasStatic);
    const staticHandler = staticRouter.linear("GET", "/alias/item").handler;

    const check = (
      router: DifferentialRouter,
      input: string,
      expectedHandler: Function | undefined,
      label: string,
    ) => {
      const indexed = router.indexed("GET", input);
      expect(indexed.handler, `${label} indexed handler at ${input}`).toBe(expectedHandler);
      expectEquivalent(router, "GET", input, label);
    };

    // Direct routePath strings: only the path and one extra trailing slash.
    for (const [input, matches] of [
      ["/alias/item", true],
      ["/alias/item/", true],
      ["/alias/item//", false],
      ["/alias/item///", false],
    ] as const) {
      check(staticRouter, input, matches ? staticHandler : undefined, "static-routePath");
    }

    // Inbound pathnames pass through toRoutePath(), so two trailing slashes match.
    for (const [url, matches] of [
      ["/alias/item", true],
      ["/alias/item/", true],
      ["/alias/item//", true],
      ["/alias/item///", false],
    ] as const) {
      check(staticRouter, matcherInput(url), matches ? staticHandler : undefined, "static-inbound");
    }

    const dynamicRouter = new DifferentialRouter();
    dynamicRouter.register(AliasDynamic);
    const dynamicHandler = dynamicRouter.linear("GET", "/aliased/one").handler;

    for (const [input, matches] of [
      ["/aliased/one", true],
      ["/aliased/one/", true],
      ["/aliased/one//", false],
      ["/aliased/one///", false],
    ] as const) {
      check(dynamicRouter, input, matches ? dynamicHandler : undefined, "dynamic-routePath");
    }
    for (const [url, matches] of [
      ["/aliased/one", true],
      ["/aliased/one/", true],
      ["/aliased/one//", true],
      ["/aliased/one///", false],
    ] as const) {
      check(dynamicRouter, matcherInput(url), matches ? dynamicHandler : undefined, "dynamic-inbound");
      if (matches) {
        expect(dynamicRouter.indexed("GET", matcherInput(url)).params).toEqual({ id: "one" });
      }
    }

    const rootRouter = new DifferentialRouter();
    rootRouter.register(AliasRoot);
    const rootHandler = rootRouter.linear("GET", "/").handler;

    for (const [input, matches] of [
      ["/", true],
      ["//", true],
      ["///", false],
      ["////", false],
    ] as const) {
      check(rootRouter, input, matches ? rootHandler : undefined, "root-routePath");
    }
    for (const [url, matches] of [
      ["/", true],
      ["//", true],
      ["///", true],
      ["////", false],
    ] as const) {
      check(rootRouter, matcherInput(url), matches ? rootHandler : undefined, "root-inbound");
    }
  });

  it("preserves method eligibility and has no implicit fallback", () => {
    const router = MATRIX_ROUTERS[0].router;

    const trace = router.indexed("TRACE" as methodsKeys, "/methods/all");
    expect(trace.handler).toBeUndefined();
    expect(trace.params).toEqual({});
    expectEquivalent(router, "TRACE" as methodsKeys, "/methods/all", "unsupported");

    const wrongMethod = router.indexed("POST", "/methods/get-only");
    expect(wrongMethod.handler).toBeUndefined();
    expectEquivalent(router, "POST", "/methods/get-only", "wrong-method");

    const head = router.indexed("HEAD", "/methods/all");
    expect(head.controller).toBe(MethodsAll);
    expect(head.handler).toBeDefined();
    expectEquivalent(router, "HEAD", "/methods/all", "head");

    const options = router.indexed("OPTIONS", "/methods/all");
    expect(options.controller).toBe(MethodsAll);
    expect(options.handler).toBeDefined();
    expect(options.methodKeys).toContain("OPTIONS");
    expectEquivalent(router, "OPTIONS", "/methods/all", "options");

    const event = router.indexed("EVENT", "/events/stream");
    const get = router.indexed("GET", "/events/stream");
    expect(event.handler).toBeDefined();
    expect(get.handler).toBeDefined();
    expect(event.handler).not.toBe(get.handler);
    expectEquivalent(router, "EVENT", "/events/stream", "event");

    const eventOnPlainRoute = router.indexed("EVENT", "/methods/all");
    expect(eventOnPlainRoute.handler).toBeUndefined();
    expectEquivalent(router, "EVENT", "/methods/all", "event-miss");

    const optionsOnMissingPath = router.indexed("OPTIONS", "/methods/missing");
    expect(optionsOnMissingPath.handler).toBeUndefined();
    expectEquivalent(router, "OPTIONS", "/methods/missing", "options-miss");
  });

  it("reflects programmatic (MCP) remove-and-append replacement", () => {
    const router = new DifferentialRouter();
    const dynamicOriginal = () => new Response("dynamic-original");
    const staticRoute = () => new Response("static-route");
    const dynamicReplacement = () => new Response("dynamic-replacement");

    router.addRoute("/programmatic/items/:id", { GET: dynamicOriginal });
    router.addRoute("/programmatic/items/special", { GET: staticRoute });

    // Dynamic registered first wins before replacement.
    expect(router.indexed("GET", "/programmatic/items/special").handler).toBe(dynamicOriginal);
    expectEquivalent(router, "GET", "/programmatic/items/special", "replace-before");

    router.addRoute(
      "/programmatic/items/:id",
      { GET: dynamicReplacement },
      { replace: true },
    );

    // Remove-and-append moves the dynamic route behind the static route.
    expect(router.indexed("GET", "/programmatic/items/special").handler).toBe(staticRoute);
    expect(router.linear("GET", "/programmatic/items/special").handler).toBe(staticRoute);
    expectEquivalent(router, "GET", "/programmatic/items/special", "replace-after");

    expect(router.indexed("GET", "/programmatic/items/other").handler).toBe(dynamicReplacement);
    expectEquivalent(router, "GET", "/programmatic/items/other", "replace-dynamic");
  });

  it("leaves the index untouched after a failed duplicate registration", () => {
    const decorated = new DifferentialRouter();
    decorated.register(OverlapStatic);
    const decoratedBefore = decorated.indexed("GET", "/overlap/special");
    expect(decoratedBefore.controller).toBe(OverlapStatic);

    expect(() => decorated.register(DuplicateOverlapStatic)).toThrow(/route collision detected/);
    expect(decorated.indexed("GET", "/overlap/special").controller).toBe(OverlapStatic);
    expectEquivalent(decorated, "GET", "/overlap/special", "decorated-duplicate");

    // A failing batch must not publish the routes planned before the collision.
    expect(() => decorated.register(LateStatic, DuplicateOverlapStatic)).toThrow(
      /route collision detected/,
    );
    expect(decorated.indexed("GET", "/late/static").handler).toBeUndefined();
    expect(decorated.indexed("GET", "/overlap/special").controller).toBe(OverlapStatic);

    const programmatic = new DifferentialRouter();
    const keeper = () => new Response("keeper");
    const intruder = () => new Response("intruder");
    programmatic.addRoute("/programmatic/fixed", { GET: keeper });
    expect(programmatic.indexed("GET", "/programmatic/fixed").handler).toBe(keeper);

    expect(() => programmatic.addRoute("/programmatic/fixed", { GET: intruder })).toThrow(
      /route collision detected/,
    );
    expect(programmatic.indexed("GET", "/programmatic/fixed").handler).toBe(keeper);
    expectEquivalent(programmatic, "GET", "/programmatic/fixed", "programmatic-duplicate");
  });

  it("picks up late registration without disturbing earlier ordinals", () => {
    const router = new DifferentialRouter();
    router.register(LateStatic);

    // Force an index build before the late mutation.
    expect(router.indexed("GET", "/late/other").handler).toBeUndefined();

    router.register(LateDynamic);
    router.register(LateStaticTwo);

    expect(router.indexed("GET", "/late/static").controller).toBe(LateStatic);
    expectEquivalent(router, "GET", "/late/static", "late-static");

    expect(router.indexed("GET", "/late/other").controller).toBe(LateDynamic);
    expect(router.indexed("GET", "/late/other").params).toEqual({ id: "other" });
    expectEquivalent(router, "GET", "/late/other", "late-dynamic");

    expect(router.indexed("GET", "/late-two/static").controller).toBe(LateStaticTwo);
    expectEquivalent(router, "GET", "/late-two/static", "late-static-two");
  });
});
