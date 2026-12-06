import { SQL } from "bun";
import { pathToFileURL } from "node:url";
import { createInterface } from "node:readline";

const [filename, releaseAfter] = process.argv.slice(2);
if (!filename) throw new Error("Expected database filename");
const db = new SQL({ filename: pathToFileURL(filename), max: 1 });
const input = createInterface({ input: process.stdin });
let release!: () => void;
const released = new Promise<void>((resolve) => { release = resolve; });
input.once("line", (line) => { if (line === "release") release(); });
input.once("close", release);
const watchdog = setTimeout(release, Number(releaseAfter ?? 10000));
try {
  await db`BEGIN IMMEDIATE`;
  console.log("READY");
  await released;
  await db`COMMIT`;
  console.log("RELEASED");
} finally {
  clearTimeout(watchdog);
  input.close();
  await db.close();
}
