import type { BunFile, Server } from "bun";
import type { StaticFileServer } from "@/core/static-server";
import type { Req } from "../req";
import { Compressor } from "./res.compressor";
import { markBufferedResponse } from "../../core/lifecycle";
import { PortableRes, type FileMeta, type HeaderObject, type RespoOptions } from "./portable";
import type { Heder } from "../headr";
export * from "./portable";
export class res extends PortableRes {
  declare readonly req: Req;
  constructor(options: RespoOptions = {}, req: Req, staticServer: StaticFileServer, server?: Server<undefined>) {
    super(options, req, staticServer, server, Compressor, markBufferedResponse, false);
  }

  override file(file: BunFile | Uint8Array, meta?: FileMeta, extraHeaders?: Heder | HeaderObject): Promise<Response> {
    return super.file(file, meta, extraHeaders);
  }
}
