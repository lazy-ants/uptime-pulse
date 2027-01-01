import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

let server: Server;
let base: string;

before(async () => {
  server = createServer((req, res) => {
    res.statusCode = req.url === "/down" ? 503 : 200;
    res.end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

function run(args: string[], stdin = ""): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", CLI, ...args]);
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(stdin);
  });
}

test("exit code is 0 when everything is up and 1 when something is down", async () => {
  const up = await run([base]);
  assert.equal(up.code, 0);
  assert.match(up.stdout, /1\/1 up/);
  const down = await run([base, `${base}/down`]);
  assert.equal(down.code, 1);
  assert.match(down.stdout, /1\/2 up/);
});

test("an invalid URL on stdin is a usage error, not a site that is down", async () => {
  const r = await run(["-"], `${base}\nexample.com\n`);
  assert.equal(r.code, 2);
  assert.equal(r.stdout, "");
  assert.match(r.stderr, /invalid URL: example\.com/);
});

test("a report larger than the pipe buffer arrives complete", async () => {
  const urls = Array.from({ length: 1500 }, (_, i) => `${base}/${i}`);
  // A shell pipe with a reader that starts late. A child read from here late would not do: Node.js
  // discards what is still unread when a child exits.
  const child = spawn("sh", ["-c", '"$0" --import tsx "$1" --json - | { sleep 1; cat; }', process.execPath, CLI]);
  let stdout = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
  child.stdin.end(urls.join("\n"));
  await new Promise((resolve) => child.on("close", resolve));
  assert.equal((JSON.parse(stdout) as unknown[]).length, urls.length);
});

test("a reader that leaves early is not an error", async () => {
  const child = spawn(process.execPath, ["--import", "tsx", CLI, "--json", "-"]);
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
  child.stdout.destroy();
  child.stdin.end(`${base}\n`.repeat(500));
  const code = await new Promise((resolve) => child.on("close", resolve));
  assert.equal(stderr, "");
  assert.equal(code, 0);
});

test("--help lists every option of the README on stdout", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const documented = [...readme.matchAll(/^\| `.*?(--[a-z-]+)/gm)].map((m) => m[1]!);
  assert.ok(documented.length >= 9);
  for (const flag of ["--help", "-h"]) {
    const r = await run([flag]);
    assert.equal(r.code, 0);
    assert.equal(r.stderr, "");
    for (const option of documented) assert.ok(r.stdout.includes(`${option} `), option);
  }
});
