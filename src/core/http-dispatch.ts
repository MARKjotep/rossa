/** The shared HTTP dispatcher receives a Fetch request and one invocation's host capabilities. */
export type HttpDispatch<Invocation> = (
  request: Request,
  invocation: Invocation,
) => Response | Promise<Response>;
