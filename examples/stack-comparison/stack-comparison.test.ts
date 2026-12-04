import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

type RunningExample = {
  child: ReturnType<typeof Bun.spawn>;
  url: string;
  directory: string;
};

const running: RunningExample[] = [];

async function startExample(name: "rossa" | "hono"): Promise<RunningExample> {
  const directory = await mkdtemp(join(tmpdir(), `rossa-stack-${name}-`));
  const script = join(import.meta.dir, name, "server.ts");
  const child = Bun.spawn(["bun", "run", script], {
    cwd: join(import.meta.dir, name),
    env: { ...process.env, DB_FILE: join(directory, "notes.sqlite"), PORT: "0" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const reader = child.stdout.getReader();
  const decoder = new TextDecoder();
  let output = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
      const match = output.match(/listening at (http:\/\/127\.0\.0\.1:\d+)/i);
      if (match) {
        const example = { child, url: match[1]!, directory };
        running.push(example);
        return example;
      }
      if (child.exitCode !== null) break;
    }
  } finally {
    reader.releaseLock();
  }
  const exitCode = await child.exited;
  const stderr = await new Response(child.stderr).text();
  throw new Error(`${name} did not start (exit ${exitCode}): ${output}\n${stderr}`);
}

afterAll(async () => {
  for (const example of running) {
    if (example.child.exitCode === null) example.child.kill("SIGTERM");
    expect(await example.child.exited).toBe(0);
    await rm(example.directory, { recursive: true, force: true });
  }
});

describe("equivalent notes applications", () => {
  for (const name of ["rossa", "hono"] as const) {
    test(`${name}: validates, persists and shuts down cleanly`, async () => {
      const example = await startExample(name);
      const initial = await fetch(`${example.url}/notes`);
      expect(initial.status).toBe(200);
      expect(await initial.json()).toEqual({ notes: [] });

      const invalid = await fetch(`${example.url}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "   " }),
      });
      expect(invalid.status).toBe(400);

      const created = await fetch(`${example.url}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "  shared behavior  " }),
      });
      expect(created.status).toBe(201);
      expect(await created.json()).toEqual({ note: { id: 1, title: "shared behavior" } });

      const listed = await fetch(`${example.url}/notes`);
      expect(listed.status).toBe(200);
      expect(await listed.json()).toEqual({ notes: [{ id: 1, title: "shared behavior" }] });
    });
  }
});
