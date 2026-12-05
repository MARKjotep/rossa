import { afterEach, beforeAll, afterAll, describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createConnection } from "node:net";
import { Rossa, staticFiles } from "../../src/index";
import { StaticFileServer } from "../../src/core/static-server";
import { isBufferedResponse } from "../../src/core/lifecycle";
import { Req } from "../../src/http/req";
import { Res } from "../../src/http/res";
import type { ContentEncodingType } from "../../src/http/res/res.compressor";
import { getFreePort } from "../helpers";

const TEN_KIB = 10 * 1024;
const FIFTY_KIB = 50 * 1024;
const LARGE_SIZE = FIFTY_KIB + 1024;

let root: string;
let tenKib: Uint8Array;
let fiftyKib: Uint8Array;
let large: Uint8Array;
const servers: Array<{ stop: (closeActiveConnections?: boolean) => unknown }> = [];

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "rossa-static-parity-"));
  tenKib = new Uint8Array(TEN_KIB).fill(0x61);
  fiftyKib = new Uint8Array(FIFTY_KIB).fill(0x62);
  large = new Uint8Array(LARGE_SIZE).fill(0x63);
  await writeFile(join(root, "ten.js"), tenKib);
  await writeFile(join(root, "fifty.js"), fiftyKib);
  await writeFile(join(root, "large.js"), large);
});

afterEach(async () => {
  for (const server of servers) await server.stop(true);
  servers.length = 0;
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

async function start(encoding: "none" | "br" = "none"): Promise<{ origin: string; port: number }> {
  const app = new Rossa({ Encoding: encoding, clientPath: root });
  app.use(staticFiles());
  const server = app.serve({ hostname: "127.0.0.1", port: await getFreePort() });
  servers.push(server);
  const port = server.port as number;
  return { origin: `http://127.0.0.1:${port}`, port };
}

function inProcessResponse(
  pathname: string,
  headers: Record<string, string> = {},
  encoding: ContentEncodingType = "none",
): Promise<Response> {
  const staticServer = new StaticFileServer(root);
  const req = new Req(
    new Request(`http://localhost${pathname}`, { headers }),
    undefined,
    staticServer.isFile.bind(staticServer),
  );
  return staticServer.serve(req, new Res({ encoding }, req, staticServer));
}

async function rawGet(port: number, path: string, headers = ""): Promise<{ headers: Map<string, string>; body: Uint8Array }> {
  const bytes = await new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    const socket = createConnection({ host: "127.0.0.1", port }, () => {
      socket.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n${headers}\r\n`);
    });
    socket.on("data", (chunk: Uint8Array) => chunks.push(new Uint8Array(chunk)));
    socket.on("end", () => {
      const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const wire = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        wire.set(chunk, offset);
        offset += chunk.length;
      }
      resolve(wire);
    });
    socket.on("error", reject);
  });
  const separator = new TextEncoder().encode("\r\n\r\n");
  let split = -1;
  for (let i = 0; i <= bytes.length - separator.length; i += 1) {
    if (separator.every((byte, j) => bytes[i + j] === byte)) {
      split = i;
      break;
    }
  }
  if (split < 0) throw new Error("HTTP response headers were not terminated");
  const headerText = new TextDecoder().decode(bytes.subarray(0, split));
  const responseHeaders = new Map<string, string>();
  for (const line of headerText.split("\r\n").slice(1)) {
    const colon = line.indexOf(":");
    if (colon >= 0) responseHeaders.set(line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim());
  }
  return { headers: responseHeaders, body: bytes.subarray(split + separator.length) };
}

describe("small static transport parity", () => {
  it("serves 10 KiB and 50 KiB cached files with metadata and live HEAD", async () => {
    const { origin } = await start();
    for (const [path, expected] of [["ten.js", tenKib], ["fifty.js", fiftyKib]] as const) {
      const get = await fetch(`${origin}/${path}`);
      expect(get.status).toBe(200);
      expect(Number(get.headers.get("content-length"))).toBe(expected.length);
      expect(get.headers.get("last-modified")).toBeTruthy();
      expect(get.headers.get("accept-ranges")).toBe("bytes");
      expect([...new Uint8Array(await get.arrayBuffer())]).toEqual([...expected]);

      const head = await fetch(`${origin}/${path}`, { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(head.headers.get("content-length")).toBe(String(expected.length));
      expect(head.headers.get("last-modified")).toBeTruthy();
      expect(await head.arrayBuffer()).toHaveLength(0);
    }
  });

  it("reuses Res.file range and conditional policies for owned buffers", async () => {
    const full = await inProcessResponse("/ten.js");
    expect(full.status).toBe(200);
    expect(isBufferedResponse(full)).toBe(true);
    expect(full.headers.get("content-length")).toBe(String(TEN_KIB));
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    const etag = full.headers.get("etag") as string;
    const lastModified = full.headers.get("last-modified") as string;

    const range = await inProcessResponse("/ten.js", { Range: "bytes=0-15" });
    expect(range.status).toBe(206);
    expect(range.headers.get("content-range")).toBe(`bytes 0-15/${TEN_KIB}`);
    expect(range.headers.get("content-length")).toBe("16");
    expect(new Uint8Array(await range.arrayBuffer())).toEqual(tenKib.slice(0, 16));
    expect(isBufferedResponse(range)).toBe(true);

    const clamped = await inProcessResponse("/ten.js", { Range: `bytes=${TEN_KIB - 8}-999999` });
    expect(clamped.status).toBe(206);
    expect(clamped.headers.get("content-range")).toBe(`bytes ${TEN_KIB - 8}-${TEN_KIB - 1}/${TEN_KIB}`);
    expect(new Uint8Array(await clamped.arrayBuffer())).toEqual(tenKib.slice(-8));

    const unsatisfiable = await inProcessResponse("/ten.js", { Range: `bytes=${TEN_KIB}-` });
    expect(unsatisfiable.status).toBe(416);
    expect(unsatisfiable.headers.get("content-range")).toBe(`bytes */${TEN_KIB}`);

    const matchingEtag = await inProcessResponse("/ten.js", { "If-None-Match": etag, Range: "bytes=0-15" });
    expect(matchingEtag.status).toBe(304);
    expect(await matchingEtag.arrayBuffer()).toHaveLength(0);
    const matchingDate = await inProcessResponse("/ten.js", { "If-Modified-Since": lastModified });
    expect(matchingDate.status).toBe(304);

    const matchingIfRange = await inProcessResponse("/ten.js", { Range: "bytes=0-15", "If-Range": etag });
    expect(matchingIfRange.status).toBe(206);
    const staleIfRange = await inProcessResponse("/ten.js", { Range: "bytes=0-15", "If-Range": '"stale"' });
    expect(staleIfRange.status).toBe(200);
    expect(staleIfRange.headers.get("content-length")).toBe(String(TEN_KIB));
  });

  it("reports actual wire lengths for identity and compressed representations", async () => {
    const identityServer = await start();
    const identity = await rawGet(identityServer.port, "/ten.js");
    expect(identity.headers.get("content-length")).toBe(String(identity.body.length));
    expect(identity.body.length).toBe(TEN_KIB);

    const encodedServer = await start("br");
    const encoded = await rawGet(encodedServer.port, "/ten.js", "Accept-Encoding: br\r\n");
    expect(encoded.headers.get("content-encoding")).toBe("br");
    expect(encoded.headers.get("content-length")).toBe(String(encoded.body.length));
    expect(encoded.body.length).toBeLessThan(TEN_KIB);
  });

  it("leaves the above-threshold file on the existing file transport", async () => {
    const { origin } = await start();
    const response = await fetch(`${origin}/large.js`);
    expect(response.status).toBe(200);
    expect(response.headers.get("last-modified")).toBeTruthy();
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([...large]);
  });
});
