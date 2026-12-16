import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUrl, checkAll } from "../src/checker.js";

const opts = { timeoutMs: 500, retries: 0 };

const respond = (status: number) => async () => new Response(null, { status });

test("2xx is up", async () => {
  const r = await checkUrl("https://a.test", opts, respond(200));
  assert.equal(r.status, "up");
  assert.equal(r.httpStatus, 200);
  assert.equal(r.attempts, 1);
});

test("3xx is up (redirects are not followed)", async () => {
  const r = await checkUrl("https://a.test", opts, respond(302));
  assert.equal(r.status, "up");
});

test("5xx is down with an error message", async () => {
  const r = await checkUrl("https://a.test", opts, respond(503));
  assert.equal(r.status, "down");
  assert.match(r.error ?? "", /503/);
});

test("network error is down with httpStatus null", async () => {
  const r = await checkUrl("https://a.test", opts, async () => {
    throw new Error("ECONNREFUSED");
  });
  assert.equal(r.status, "down");
  assert.equal(r.httpStatus, null);
  assert.equal(r.error, "ECONNREFUSED");
});

test("retries until success", async () => {
  let calls = 0;
  const flaky = async () => new Response(null, { status: ++calls < 3 ? 500 : 200 });
  const r = await checkUrl("https://a.test", { timeoutMs: 500, retries: 2 }, flaky);
  assert.equal(r.status, "up");
  assert.equal(r.attempts, 3);
});

test("gives up after retries are exhausted", async () => {
  let calls = 0;
  const r = await checkUrl("https://a.test", { timeoutMs: 500, retries: 1 }, async () => {
    calls++;
    return new Response(null, { status: 500 });
  });
  assert.equal(r.status, "down");
  assert.equal(calls, 2);
});

test("checkAll preserves input order", async () => {
  const fetcher = async (input: string | URL | Request) =>
    new Response(null, { status: String(input).includes("bad") ? 500 : 200 });
  const res = await checkAll(["https://ok.test", "https://bad.test"], opts, fetcher as typeof fetch);
  assert.deepEqual(res.map((r) => r.status), ["up", "down"]);
});

test("custom headers are forwarded to fetch", async () => {
  let seen: HeadersInit | undefined;
  const spy = async (_input: string | URL | Request, init?: RequestInit) => {
    seen = init?.headers;
    return new Response(null, { status: 200 });
  };
  await checkUrl("https://a.test", { timeoutMs: 500, retries: 0, headers: { "X-Env": "prod" } }, spy as typeof fetch);
  assert.deepEqual(seen, { "X-Env": "prod" });
});
