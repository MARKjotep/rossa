import type { ctx } from "@/http/ctx";

export const getIP = (ctx: ctx) => ctx.req.ip?.address ?? "";
