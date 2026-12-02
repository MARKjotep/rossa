import { expect, test } from "bun:test";
import { createGuard, Methods, Rossa, route, use } from "../../src/index";
import {
  FirstSiblingController,
  guardRegistrationTrace,
  resetGuardRegistrationTrace,
  SecondSiblingController,
} from "./fixtures/guard-registration-controller";

const traceGuard = (name: string, id?: string) => {
  const guard = createGuard(async (_ctx, next) => {
    trace.push(`${name}:enter`);
    const response = await next();
    trace.push(`${name}:exit`);
    return response;
  }, id ? { id } : {})();
  return guard;
};

let trace: string[] = [];

test("method guards append and replace inherited class slots after class guards", async () => {
  trace = [];

  const sharedClassDefault = traceGuard("class-shared", "shared");

  @use(traceGuard("class-base"))
  class Base extends Methods {
    @use(traceGuard("base-method"))
    get() {
      trace.push("base-handler");
      return new Response("base");
    }
  }

  @route("/guard-inherited")
  @use(traceGuard("class-child"))
  @use(sharedClassDefault)
  class Inherited extends Base {}

  @route("/guard-overridden")
  @use(traceGuard("class-child"))
  @use(sharedClassDefault)
  class Overridden extends Base {
    @use(traceGuard("method-top"))
    @use(traceGuard("method-replacement", "shared"), traceGuard("method-first"))
    get() {
      trace.push("override-handler");
      return new Response("override");
    }
  }

  const app = new Rossa();
  app.register(Inherited, Overridden);

  const inherited = await app.test(
    new Request("http://localhost/guard-inherited"),
  );
  expect(inherited.status).toBe(200);
  expect(await inherited.text()).toBe("base");
  expect(trace).toEqual([
    "class-base:enter",
    "class-shared:enter",
    "class-child:enter",
    "base-method:enter",
    "base-handler",
    "base-method:exit",
    "class-child:exit",
    "class-shared:exit",
    "class-base:exit",
  ]);

  trace = [];
  const overridden = await app.test(
    new Request("http://localhost/guard-overridden"),
  );
  expect(overridden.status).toBe(200);
  expect(await overridden.text()).toBe("override");
  expect(trace).toEqual([
    "class-base:enter",
    "method-replacement:enter",
    "class-child:enter",
    "method-first:enter",
    "method-top:enter",
    "override-handler",
    "method-top:exit",
    "method-first:exit",
    "class-child:exit",
    "method-replacement:exit",
    "class-base:exit",
  ]);
});

test("re-registering a controller collides without adding another route", async () => {
  trace = [];

  @route("/guard-repeat")
  @use(traceGuard("class"))
  class Controller extends Methods {
    @use(traceGuard("method"))
    get() {
      trace.push("handler");
      return new Response("ok");
    }
  }

  const firstApp = new Rossa();
  firstApp.register(Controller);
  expect(firstApp.httpRoutes).toHaveLength(1);
  expect(() => firstApp.register(Controller)).toThrow(
    "Duplicate http route collision detected: /guard-repeat in controller Controller",
  );
  expect(firstApp.httpRoutes).toHaveLength(1);

  const firstResponse = await firstApp.test(
    new Request("http://localhost/guard-repeat"),
  );
  expect(firstResponse.status).toBe(200);
  expect(trace).toEqual([
    "class:enter",
    "method:enter",
    "handler",
    "method:exit",
    "class:exit",
  ]);

  trace = [];
  const secondApp = new Rossa();
  secondApp.register(Controller);
  expect(secondApp.httpRoutes).toHaveLength(1);
  const secondResponse = await secondApp.test(
    new Request("http://localhost/guard-repeat"),
  );
  expect(secondResponse.status).toBe(200);
  expect(trace).toEqual([
    "class:enter",
    "method:enter",
    "handler",
    "method:exit",
    "class:exit",
  ]);
});

test("imported controller metadata stays isolated across siblings and apps", async () => {
  resetGuardRegistrationTrace();
  const firstApp = new Rossa();
  firstApp.register(FirstSiblingController, SecondSiblingController);

  const inherited = await firstApp.test(
    new Request("http://localhost/module-guard/inherited"),
  );
  expect(inherited.status).toBe(200);
  expect(await inherited.text()).toBe("module-base-result");
  expect(guardRegistrationTrace).toEqual([
    "module-base-class:enter",
    "module-first-sibling:enter",
    "module-base-method:enter",
    "module-base-handler",
    "module-base-method:exit",
    "module-first-sibling:exit",
    "module-base-class:exit",
  ]);

  resetGuardRegistrationTrace();
  const overridden = await firstApp.test(
    new Request("http://localhost/module-guard/override"),
  );
  expect(overridden.status).toBe(200);
  expect(await overridden.text()).toBe("module-override-result");
  expect(guardRegistrationTrace).toEqual([
    "module-method-replacement:enter",
    "module-second-sibling:enter",
    "module-method-first:enter",
    "module-method-top:enter",
    "module-override-handler",
    "module-method-top:exit",
    "module-method-first:exit",
    "module-second-sibling:exit",
    "module-method-replacement:exit",
  ]);

  resetGuardRegistrationTrace();
  const secondApp = new Rossa();
  secondApp.register(FirstSiblingController);
  expect(secondApp.httpRoutes).toHaveLength(1);
  const separatelyRegistered = await secondApp.test(
    new Request("http://localhost/module-guard/inherited"),
  );
  expect(separatelyRegistered.status).toBe(200);
  expect(await separatelyRegistered.text()).toBe("module-base-result");
  expect(guardRegistrationTrace).toEqual([
    "module-base-class:enter",
    "module-first-sibling:enter",
    "module-base-method:enter",
    "module-base-handler",
    "module-base-method:exit",
    "module-first-sibling:exit",
    "module-base-class:exit",
  ]);
});

