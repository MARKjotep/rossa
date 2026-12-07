import { DEFAULT_FILE_EXTENSIONS, isFile } from "@/core/static-server";
import type { Server, SocketAddress } from "bun";
import { resolveClientIP, type TrustProxyPolicy } from "./client-ip";
import { PortableReq } from "./portable";
export { RequestBodyTooLargeError } from "./portable";
export type { AutoBodyOptions, AutoBodyResult, RawBodyOptions } from "./portable";
export const fileExtensions = DEFAULT_FILE_EXTENSIONS;
export class req extends PortableReq {
  declare readonly server: Server<unknown> | undefined;
  constructor(request: Request, server?: Server<unknown>, fileDetector: (path: string) => boolean = isFile, peer?: SocketAddress | null, trustProxy?: TrustProxyPolicy) {
    const observed = peer === undefined ? server?.requestIP(request) ?? null : peer;
    super(request, server, fileDetector, observed, resolveClientIP(observed, request.headers.get("x-forwarded-for"), trustProxy));
  }
}
