import { describe, expect, it } from "bun:test";
import { req } from "../../src/http/req/req.http";

const encoder = new TextEncoder();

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
  return new Request("http://localhost/raw", {
    method: "POST",
    headers: { "content-type": contentType, ...headers },
    body,
    duplex: "half",
  } as RequestInit);
}

const bytes = (value: string) => encoder.encode(value);
const tooLarge = (size: number) =>
  `Request body exceeds maximum size of ${size} bytes`;

describe("opt-in raw request reader caps", () => {
  it("leaves omitted text and JSON reads unbounded", async () => {
    const text = "longer than a small limit";
    expect(await new req(streamedRequest([bytes(text)], "text/plain")).text()).toBe(text);

    const json = '{"value":"long"}';
    expect(
      await new req(streamedRequest([bytes(json)], "application/json")).json(),
    ).toEqual({ value: "long" });
  });

  it("accepts exact limits and uses UTF-8 byte counts with absent or understated lengths", async () => {
    const exact = "é";
    expect(
      await new req(streamedRequest([bytes(exact)], "text/plain")).text({
        maxSize: bytes(exact).byteLength,
      }),
    ).toBe(exact);

    const state = { pulls: 0, cancelled: false };
    const request = new req(
      streamedRequest([bytes("éé"), bytes("later")], "text/plain", { "content-length": "1" }, state),
    );
    await expect(request.text({ maxSize: 3 })).rejects.toThrow(tooLarge(3));
    expect(state.cancelled).toBe(true);
    expect(state.pulls).toBe(1);
  });

  it("caps text→JSON cached reads and validates configured values", async () => {
    const raw = '{"name":"Ada"}';
    const request = new req(streamedRequest([bytes(raw)], "application/json"));
    expect(await request.text()).toBe(raw);
    await expect(request.json({ maxSize: bytes(raw).byteLength - 1 })).rejects.toThrow(
      tooLarge(bytes(raw).byteLength - 1),
    );
    expect(await request.json({ maxSize: bytes(raw).byteLength })).toEqual({ name: "Ada" });
    expect(await request.json({ maxSize: bytes(raw).byteLength })).toEqual({ name: "Ada" });

    for (const maxSize of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN]) {
      await expect(request.text({ maxSize })).rejects.toBeInstanceOf(RangeError);
    }
  });

  it("caps form streams, reuses form caches, and preserves helper order", async () => {
    const raw = "name=ada";
    const formRequest = new req(
      streamedRequest([bytes(raw)], "application/x-www-form-urlencoded"),
    );
    const form = await formRequest.form({ maxSize: bytes(raw).byteLength });
    expect(form.get("name")).toBe("ada");
    expect(await formRequest.form({ maxSize: 1 })).toBe(form);
    expect(await formRequest.text()).toBe(raw);

    const overLimit = new req(
      streamedRequest([bytes(raw)], "application/x-www-form-urlencoded"),
    );
    await expect(overLimit.form({ maxSize: 1 })).rejects.toThrow(tooLarge(1));

    const textFirst = new req(streamedRequest([bytes("a=1")], "application/x-www-form-urlencoded"));
    expect(await textFirst.text()).toBe("a=1");
    expect(await textFirst.form({ maxSize: 3 })).toEqual(new FormData());
  });
});
