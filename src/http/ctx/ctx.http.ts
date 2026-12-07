import type { ServerSide } from "@/auth/session/server-side";
import type { Req } from "../req";
import type { Res } from "../res";
import { PortableContext } from "./portable";
export class ctx<Args extends Record<string, string> = Record<string, string>, SessionType = ServerSide, BodyType = unknown, QueryType = Record<string, string | string[] | undefined>, FormType = Record<string, any>, JwtDataType = Record<string, any>, DataType = Record<string, any>> extends PortableContext<Args, SessionType, BodyType, QueryType, FormType, JwtDataType, DataType, Req, Res> {}
