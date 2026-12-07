import { Methods, createGuard } from "../../src/index";
import type { ctx } from "../../src/http/ctx";
type NativeContext = Parameters<NonNullable<InstanceType<typeof Methods>["get"]>>[0];
type Assert<T extends true> = T;
type NativeContextPreserved = Assert<NativeContext extends ctx ? true : false>;
const check: NativeContextPreserved = true;
void check;
createGuard(async (context, next) => {
  const native: ctx = context;
  void native;
  return next();
});
