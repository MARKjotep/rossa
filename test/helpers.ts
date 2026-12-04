import { ctx } from "../src/http/ctx";
import { Req } from "../src/http/req";
import { Res } from "../src/http/res";
import { StaticFileServer } from "../src/core/static-server";
import type { GuardReturnType } from "../src/guard/@/base.guard";
export { getFreePort } from "./free-port";

const defaultStaticFiles = new StaticFileServer(process.cwd());

export function makeContext(
  request: Request,
  options: {
    server?: any;
    fileServer?: StaticFileServer;
    fileDetector?: (path: string) => boolean;
  } = {},
): ctx {
  const fileServer = options.fileServer ?? defaultStaticFiles;
  const fileDetector =
    options.fileDetector ?? fileServer.isFile.bind(fileServer);
  const req = new Req(request, options.server, fileDetector);
  return new ctx(new Res({ encoding: "none" }, req, fileServer, options.server));
}

export async function runGuard(
  guard: GuardReturnType,
  request: Request,
  context = makeContext(request),
) {
  let nextCalls = 0;
  const response = await guard(context, () => {
    nextCalls += 1;
    return new Response("next", { status: 200 });
  });
  return { response, context, nextCalls };
}

export function jsonRequest(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  method = "POST",
): Request {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
