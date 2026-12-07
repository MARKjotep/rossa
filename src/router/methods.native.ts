import type { ctx } from "@/http/ctx";
import { Methods as SharedMethods } from "./methods.router";

/** Native controller context, backed by the same constructor as portable controllers. */
export interface Methods extends SharedMethods {
  get?(context: ctx): Promise<Response> | Response;
  post?(context: ctx): Promise<Response> | Response;
  put?(context: ctx): Promise<Response> | Response;
  head?(context: ctx): Promise<Response> | Response;
  delete?(context: ctx): Promise<Response> | Response;
  options(context: ctx): Response;
  patch?(context: ctx): Promise<Response> | Response;
  event?(context: ctx): Promise<Response> | Response;
}
export const Methods = SharedMethods as unknown as { new(): Methods; readonly prototype: Methods };
