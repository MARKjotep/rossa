import { describe, expect, it } from "bun:test";
import { json } from "../../src/guard/json.guard";
import { urlencoded } from "../../src/guard/urlencoded.guard";
import { req } from "../../src/http/req/req.http";
import { makeContext, runGuard } from "../helpers";

function streamedRequest(
  chunks: Uint8Array[],
  contentType: string,
  headers: Record<string, string> = {},
  state: { pulls: number; cancelled: boolean } = { pulls: 0, cancelled: false },
): Request {
  let index = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        state.pulls++;
        const chunk = chunks[index++];
        if (chunk) controller.enqueue(chunk);
        else controller.close();
      },
      cancel() {
        state.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return new Request("http://localhost/body", {
    method: "POST",
    headers: { "content-type": contentType, ...headers },
    body,
    // Bun's RequestInit supports streamed bodies with this option.
    duplex: "half",
  } as RequestInit);
}

const bytes = (text: string) => new TextEncoder().encode(text);

describe("bounded body stream reads", () => {
  it("cancels on the first over-limit chunk without reading later chunks", async () => {
    const state = { pulls: 0, cancelled: false };
    const request = streamedRequest(
      [bytes('{"x":"12345"}'), bytes("unread")],
      "application/json",
      {},
      state,
    );
    const schema = { safeParse: (value: unknown) => ({ success: true, data: value }) };

    const { response, nextCalls } = await runGuard(
      json(schema as any, { maxSize: 8 }),
      request,
    );

    expect(response.status).toBe(413);
    expect(nextCalls).toBe(0);
    expect(state.cancelled).toBe(true);
    expect(state.pulls).toBe(1);
  });

  it("uses UTF-8 bytes and accepts exact-limit JSON with absent Content-Length", async () => {
    const raw = '{"é":1}';
    const request = streamedRequest([bytes(raw)], "application/json");
    const schema = { safeParse: (value: unknown) => ({ success: true, data: value }) };
    const { response, nextCalls, context } = await runGuard(
      json(schema as any, { maxSize: bytes(raw).byteLength }),
      request,
    );

    expect(response.status).toBe(200);
    expect(nextCalls).toBe(1);
    expect(await context.req.json()).toEqual({ "é": 1 });
    expect(await context.req.text()).toBe(raw);
  });

  it("bounds strict URL-encoded parsing even when Content-Length understates the body", async () => {
    const state = { pulls: 0, cancelled: false };
    const request = streamedRequest(
      [bytes("a=123456"), bytes("&later=1")],
      "application/x-www-form-urlencoded",
      { "content-length": "1" },
      state,
    );
    const { response, nextCalls } = await runGuard(
      urlencoded({ strict: true, maxSize: 5 }),
      request,
    );

    expect(response.status).toBe(413);
    expect(nextCalls).toBe(0);
    expect(state.cancelled).toBe(true);
    expect(state.pulls).toBe(1);
  });

  it("bounds autoBody form parsing and leaves cached helpers coherent", async () => {
    const raw = "name=ada&tag=one";
    const request = streamedRequest(
      [bytes(raw)],
      "application/x-www-form-urlencoded",
    );
    const requestWrapper = new req(request);
    const result = await requestWrapper.autoBody<FormData>({
      maxSize: bytes(raw).byteLength,
    });

    expect(result.parsedWith).toBe("form");
    expect((result.body as FormData).get("name")).toBe("ada");
    expect(await requestWrapper.text()).toBe(raw);
    expect(await requestWrapper.form()).toBe(result.body as FormData);
    expect(await requestWrapper.json()).toEqual({});
  });

  it("reuses cached text without rereading and still enforces its byte limit", async () => {
    const oversized = new req(
      streamedRequest([bytes("éé")], "text/plain"),
    );
    expect(await oversized.text()).toBe("éé");
    await expect(oversized.autoBody({ maxSize: 3 })).rejects.toThrow(
      "Payload exceeded maximum allowed size of 0.0029296875 KB",
    );

    const withinLimit = new req(
      streamedRequest([bytes("hello")], "text/plain"),
    );
    expect(await withinLimit.text()).toBe("hello");
    await expect(withinLimit.autoBody({ maxSize: 5 })).resolves.toEqual({
      body: "hello",
      parsedWith: "text",
    });
  });

  it("enforces a stricter cap on a repeated cached autoBody call", async () => {
    const requestWrapper = new req(
      streamedRequest([bytes("12345")], "text/plain"),
    );
    await expect(requestWrapper.autoBody({ maxSize: 5 })).resolves.toEqual({
      body: "12345",
      parsedWith: "text",
    });
    await expect(requestWrapper.autoBody({ maxSize: 1 })).rejects.toThrow(
      "Payload exceeded maximum allowed size of 0.0009765625 KB",
    );
  });

  it("reuses an already parsed FormData cache without rereading", async () => {
    const requestWrapper = new req(
      streamedRequest(
        [bytes("name=already-consumed")],
        "application/x-www-form-urlencoded",
      ),
    );
    const form = await requestWrapper.form();
    const result = await requestWrapper.autoBody<FormData>({ maxSize: 1 });

    expect(result.parsedWith).toBe("form");
    expect(result.body).toBe(form);
    expect(form.get("name")).toBe("already-consumed");
  });

  it("bounds autoBody text and multipart form branches on received bytes", async () => {
    const textContext = makeContext(
      streamedRequest([bytes("éé")], "text/plain", { "content-length": "1" }),
    );
    await expect(textContext.req.autoBody({ maxSize: 3 })).rejects.toThrow(
      "Payload exceeded maximum allowed size of 0.0029296875 KB",
    );

    const boundary = "stream-bound";
    const multipart = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="note"',
      "",
      "ok",
      `--${boundary}--`,
      "",
    ].join("\r\n");
    const multipartContext = makeContext(
      streamedRequest(
        [bytes(multipart)],
        `multipart/form-data; boundary=${boundary}`,
      ),
    );
    const result = await multipartContext.req.autoBody<FormData>({
      maxSize: bytes(multipart).byteLength,
    });
    expect(result.parsedWith).toBe("form");
    expect((result.body as FormData).get("note")).toBe("ok");
    expect(await multipartContext.req.text()).toBe(multipart);
  });

  it("rejects over-limit autoBody JSON and form streams and cancels the source", async () => {
    const jsonContext = makeContext(
      streamedRequest(
        [bytes('{"value":"long"}')],
        "application/json",
        { "content-length": "1" },
      ),
    );
    await expect(jsonContext.req.autoBody({ maxSize: 8 })).rejects.toThrow(
      "Payload exceeded maximum allowed size of 0.0078125 KB",
    );

    const state = { pulls: 0, cancelled: false };
    const formContext = makeContext(
      streamedRequest(
        [bytes("name=too-long"), bytes("&tail=unread")],
        "application/x-www-form-urlencoded",
        {},
        state,
      ),
    );
    await expect(formContext.req.autoBody({ maxSize: 5 })).rejects.toThrow(
      "Payload exceeded maximum allowed size of 0.0048828125 KB",
    );
    expect(state.cancelled).toBe(true);
    expect(state.pulls).toBe(1);
  });
});
