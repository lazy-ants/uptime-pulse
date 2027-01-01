import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs } from "../src/args.js";

test("parses urls and defaults", () => {
  const a = parseArgs(["https://a.test"]);
  assert.deepEqual(a, { urls: ["https://a.test"], timeoutMs: 5000, retries: 0, retryDelayMs: 1000, concurrency: 10, json: false, version: false, help: false, readStdin: false, headers: {} });
});

test("parses options", () => {
  const a = parseArgs(["--timeout", "1000", "--retries", "2", "--json", "https://a.test", "https://b.test"]);
  assert.equal(a.timeoutMs, 1000);
  assert.equal(a.retries, 2);
  assert.equal(a.json, true);
  assert.equal(a.urls.length, 2);
});

test("rejects missing urls, bad numbers, unknown flags and invalid urls", () => {
  assert.throws(() => parseArgs([]), /at least one URL/);
  assert.throws(() => parseArgs(["--timeout", "abc", "https://a.test"]), /non-negative integer/);
  assert.throws(() => parseArgs(["--timeout"]), /non-negative integer/);
  assert.throws(() => parseArgs(["--nope", "https://a.test"]), /unknown option/);
  assert.throws(() => parseArgs(["not a url"]), /invalid URL/);
});

test("--version short-circuits URL validation", () => {
  assert.equal(parseArgs(["--version"]).version, true);
});

test("a lone dash means read URLs from stdin", () => {
  const a = parseArgs(["-"]);
  assert.equal(a.readStdin, true);
  assert.deepEqual(a.urls, []);
  assert.equal(parseArgs(["-", "https://a.test"]).urls.length, 1);
});

test("-H collects headers and validates the format", () => {
  const a = parseArgs(["-H", "Authorization: Bearer abc", "--header", "X-Env:prod", "https://a.test"]);
  assert.deepEqual(a.headers, { Authorization: "Bearer abc", "X-Env": "prod" });
  assert.throws(() => parseArgs(["-H", "oops", "https://a.test"]), /Name: value/);
  assert.throws(() => parseArgs(["-H"]), /Name: value/);
});

test("parses --concurrency and defaults to 10", () => {
  assert.equal(parseArgs(["https://example.com"]).concurrency, 10);
  assert.equal(parseArgs(["--concurrency", "3", "https://example.com"]).concurrency, 3);
});

test("rejects a concurrency that is not a positive integer", () => {
  for (const bad of ["0", "-1", "1.5", "x"]) {
    assert.throws(() => parseArgs(["--concurrency", bad, "https://example.com"]), /--concurrency/);
  }
});

test("parses --max-latency and rejects zero", () => {
  assert.equal(parseArgs(["https://a.test"]).maxLatencyMs, undefined);
  assert.equal(parseArgs(["--max-latency", "250", "https://a.test"]).maxLatencyMs, 250);
  assert.throws(() => parseArgs(["--max-latency", "0", "https://a.test"]), /--max-latency/);
});

test("rejects a --timeout that would report every site as down", () => {
  assert.throws(() => parseArgs(["--timeout", "0", "https://a.test"]), /positive integer/);
  assert.throws(() => parseArgs(["--timeout", "9999999999", "https://a.test"]), /must not exceed/);
  assert.equal(parseArgs(["--timeout", "2147483647", "https://a.test"]).timeoutMs, 2147483647);
});

test("rejects URLs without an http or https scheme", () => {
  for (const bad of ["localhost:3000", "example.com", "example.com:443", "ftp://a.test", "file:///etc/hosts"]) {
    assert.throws(() => parseArgs([bad]), /invalid URL: .*expected http/, bad);
  }
  assert.equal(parseArgs(["http://localhost:3000"]).urls.length, 1);
});

test("rejects headers that no request can carry, without printing the value", () => {
  assert.throws(() => parseArgs(["-H", "Bad Name: x", "https://a.test"]), /"Bad Name"/);
  assert.throws(
    () => parseArgs(["-H", "Authorization: Bearer s€cret", "https://a.test"]),
    (err: Error) => /"Authorization"/.test(err.message) && !err.message.includes("cret"),
  );
});

test("the error about an invalid URL does not contain the password", () => {
  for (const [raw, shown] of [
    ["htps://bob:secret@a.test/x", "htps://bob:***@a.test/x"],
    ["bob:secret@a.test", "bob:***@a.test"],
    ["https://bob:sec/ret@a.test", "https://bob:***@a.test"],
    ["localhost:3000", "localhost:3000"],
  ] as const) {
    assert.throws(() => parseArgs([raw]), (err: Error) => err.message.startsWith(`invalid URL: ${shown} (`), raw);
  }
});

test("--retry-delay is a second by default, may be 0 and has the timer limit", () => {
  assert.equal(parseArgs(["https://a.test"]).retryDelayMs, 1000);
  assert.equal(parseArgs(["--retry-delay", "0", "https://a.test"]).retryDelayMs, 0);
  assert.throws(() => parseArgs(["--retry-delay", String(2 ** 31), "https://a.test"]), /--retry-delay must not exceed/);
});

test("a mistyped short option is an unknown option, not an invalid URL", () => {
  assert.throws(() => parseArgs(["-x", "https://a.test"]), /unknown option -x/);
});

test("a value may follow an equals sign", () => {
  const a = parseArgs(["--retries=2", "--timeout=100", "--header=X-Q: a=b", "https://a.test/?--retries=9"]);
  assert.equal(a.retries, 2);
  assert.equal(a.timeoutMs, 100);
  assert.deepEqual(a.headers, { "X-Q": "a=b" });
  assert.deepEqual(a.urls, ["https://a.test/?--retries=9"]);
  assert.throws(() => parseArgs(["--json=1", "https://a.test"]), /unknown option --json=1/);
});

test("an empty value is not read as 0", () => {
  assert.throws(() => parseArgs(["--retries=", "https://a.test"]), /--retries expects/);
  assert.throws(() => parseArgs(["--retry-delay", "", "https://a.test"]), /--retry-delay expects/);
});
