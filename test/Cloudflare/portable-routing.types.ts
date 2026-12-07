import { Methods, route, PortableRouterManager, createGuard, use } from "../../src/router/portable";
import { createPlugin, PluginManager } from "../../src/plugins/portable";
import type { PortableContext } from "../../src/http/ctx/portable";
const guard = createGuard(async (ctx, next) => {
  const portable: PortableContext = ctx;
  void portable;
  return next();
})();
@use(guard)
@route("/typed")
class Controller extends Methods { get() { return new Response(); } }
new PortableRouterManager().register(Controller);
new PluginManager().register(createPlugin(context => { context.useGuard(guard); }, { id: "example" })());
type MethodContext = Parameters<NonNullable<InstanceType<typeof Methods>["get"]>>[0];
const checkContext: MethodContext extends PortableContext ? true : false = true;
void checkContext;
