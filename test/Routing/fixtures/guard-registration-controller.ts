import { createGuard, Methods, route, use } from "../../../src/index";

export const guardRegistrationTrace: string[] = [];

export const resetGuardRegistrationTrace = () => {
  guardRegistrationTrace.length = 0;
};

const traceGuard = (name: string, id?: string) =>
  createGuard(async (_ctx, next) => {
    guardRegistrationTrace.push(`${name}:enter`);
    const response = await next();
    guardRegistrationTrace.push(`${name}:exit`);
    return response;
  }, id ? { id } : {})();

@use(traceGuard("module-base-class", "module-shared"))
export class BaseController extends Methods {
  @use(traceGuard("module-base-method"))
  get() {
    guardRegistrationTrace.push("module-base-handler");
    return new Response("module-base-result");
  }
}

@route("/module-guard/inherited")
@use(traceGuard("module-first-sibling"))
export class FirstSiblingController extends BaseController {}

@route("/module-guard/override")
@use(traceGuard("module-second-sibling"))
export class SecondSiblingController extends BaseController {
  @use(traceGuard("module-method-top"))
  @use(
    traceGuard("module-method-replacement", "module-shared"),
    traceGuard("module-method-first"),
  )
  get() {
    guardRegistrationTrace.push("module-override-handler");
    return new Response("module-override-result");
  }
}
