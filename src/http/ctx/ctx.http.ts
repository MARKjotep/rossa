import type { methodsKeys } from "@/router/methods.router";
import type { Req } from "../req";
import type { Res } from "../res";
import { Heder } from "../headr";
import type { ServerSide } from "@/auth/session/server-side";

export class ctx<
  Args extends Record<string, string> = Record<string, string>,
  SessionType = ServerSide,
  BodyType = unknown,
  QueryType = Record<string, string | string[] | undefined>,
  FormType = Record<string, any>,
  JwtDataType = Record<string, any>,
  DataType = Record<string, any>,
> {
  public params: Args = {} as Args;

  /**
   * Custom header maker
   */
  public headr: Heder;
  public url: URL;
  /** Application-owned request-local data. Its type is supplied explicitly. */
  public data: DataType = {} as DataType;
  /** Claims populated by JWT guards. Its type is supplied explicitly. */
  public jwtData: JwtDataType = {} as JwtDataType;
  public session?: SessionType;
  public body?: BodyType;
  /** Query data after any validation/coercion guard has run. */
  public query: QueryType = {} as QueryType;
  /** Form data after any validation/coercion guard has run. */
  public form: FormType = {} as FormType;
  public readonly req: Req;
  /** Trusted or server-generated request correlation ID when observability is enabled. */
  public correlationId?: string;
  /** Validated W3C trace context from configured trusted ingress. */
  public traceContext?: Readonly<{ traceparent: string; tracestate?: string }> | undefined;
  /** @internal Matched, registered route template used by outcome events. */
  public observabilityRouteId?: string;
  /** @internal Indicates a GET response selected for an inbound HEAD request. */
  public synthesizedHead = false;
  public method: string = "GET";
  public methods: string[] = [];
  public clientDirectory: string = "";
  constructor(public readonly res: Res) {
    // Assuming Headers is a globally available class or imported
    this.headr = new Heder();
    this.req = res.req;
    this.url = this.req.url;
    // Extract method directly from request if possible
  }
}

// create additional ctx here? maybe sessionCtx? if used by session
