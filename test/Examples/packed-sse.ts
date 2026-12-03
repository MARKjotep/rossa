import { Methods, Rossa, route } from "rossa";
import type { ctx } from "rossa";

@route("/packed-sse")
class PackedSseController extends Methods {
  event({ res }: ctx) {
    return res.event.asyncStream(async function* () {
      yield { package: "rossa", ok: true };
    });
  }
}

const app = new Rossa();
app.register(PackedSseController);
const server = app.serve({ hostname: "127.0.0.1", port: 0 });
try {
  const response = await fetch(`${server.url.origin}/packed-sse`, {
    headers: { accept: "text/event-stream" },
  });
  if (response.status !== 200 || !response.headers.get("content-type")?.includes("text/event-stream")) {
    throw new Error("Packed SSE endpoint returned unexpected status or content type.");
  }
  const body = await response.text();
  if (!body.includes('data: {"package":"rossa","ok":true}')) {
    throw new Error(`Packed SSE stream did not emit the expected package event: ${body}`);
  }
  console.log("Packed SSE stream passed.");
} finally {
  await server.stop(true);
}
