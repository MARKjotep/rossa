import { afterEach, expect, jest, test } from "bun:test";
import { timeout } from "../../src/guard/timeout.guard";
import { Methods, Rossa, route } from "../../src";
import type { ctx } from "../../src";
import { makeContext } from "../helpers";

afterEach(() => {
  if (jest.isFakeTimers()) jest.useRealTimers();
});

const globalRequestControl: { finish: (() => void) | undefined } = {
  finish: undefined,
};

function finishPendingGlobalRequest(): void {
  const finish = globalRequestControl.finish;
  if (finish) finish();
}

@route("/timeout/global")
class GlobalTimeoutController extends Methods {
  static workFinished = false;

  async get({ res }: ctx): Promise<Response> {
    await new Promise<void>((resolve) => {
      globalRequestControl.finish = resolve;
    });
    GlobalTimeoutController.workFinished = true;
    return res.text("finished");
  }
}

test("global timeout bounds the request-pipeline wait without aborting the handler", async () => {
  jest.useFakeTimers();
  globalRequestControl.finish = undefined;
  GlobalTimeoutController.workFinished = false;
  const app = new Rossa({ Encoding: "none" });
  app.use(timeout(20));
  app.register(GlobalTimeoutController);

  const responsePromise = app.test(new Request("http://localhost/timeout/global"));
  expect(jest.getTimerCount()).toBe(1);
  jest.advanceTimersByTime(20);
  const response = await responsePromise;

  expect(response.status).toBe(408);
  expect(await response.json()).toEqual({
    success: false,
    error: "Request Timeout",
  });
  expect(GlobalTimeoutController.workFinished).toBe(false);

  finishPendingGlobalRequest();
  await Promise.resolve();
  await Promise.resolve();
  expect(GlobalTimeoutController.workFinished).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

test("timeout returns the configured error response when its timer wins", async () => {
  jest.useFakeTimers();
  const request = new Request("http://localhost/timeout");
  const context = makeContext(request);
  const responsePromise = timeout(25, {
    code: 504,
    message: "Upstream timed out",
  })(context, () => new Promise<Response>(() => {}));

  expect(jest.getTimerCount()).toBe(1);
  jest.advanceTimersByTime(25);
  const response = await responsePromise;

  expect(response.status).toBe(504);
  expect(await response.json()).toEqual({
    success: false,
    error: "Upstream timed out",
  });
  expect(jest.getTimerCount()).toBe(0);
});

test("timeout clears its timer after downstream success and failure", async () => {
  jest.useFakeTimers();
  const context = makeContext(new Request("http://localhost/timeout"));

  const success = await timeout(100)(context, () =>
    new Response("ok", { status: 202 }),
  );
  expect(success.status).toBe(202);
  expect(jest.getTimerCount()).toBe(0);

  await expect(
    timeout(100)(context, () => Promise.reject(new Error("downstream failed"))),
  ).rejects.toThrow("downstream failed");
  expect(jest.getTimerCount()).toBe(0);
});

test("request abort is visible but timeout does not cancel downstream work", async () => {
  jest.useFakeTimers();
  const abort = new AbortController();
  const context = makeContext(
    new Request("http://localhost/timeout", { signal: abort.signal }),
  );
  let finishWork!: (response: Response) => void;
  let workFinished = false;
  const downstream = new Promise<Response>((resolve) => {
    finishWork = resolve;
  }).then((response) => {
    workFinished = true;
    return response;
  });

  const responsePromise = timeout(10)(context, () => downstream);
  abort.abort();
  expect(context.req.request.signal.aborted).toBe(true);

  jest.advanceTimersByTime(10);
  const response = await responsePromise;
  expect(response.status).toBe(408);
  expect(workFinished).toBe(false);

  finishWork(new Response("eventually finished"));
  await downstream;
  expect(workFinished).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});
