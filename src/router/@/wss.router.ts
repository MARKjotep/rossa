import { Refl } from "@xyrah/u";
import type { Websocket } from "@/wss/websocket.wss";
import { ROUTE_KEY, type ClassRouteMeta } from "./@.router";
export function wss(basePath: string = "/") {
  return Refl.decorateClass<Websocket, ClassRouteMeta>(ROUTE_KEY, () => ({ basePath, wss: true }));
}
