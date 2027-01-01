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

test("checkAll never exceeds the concurrency limit and keeps input order", async () => {
  let active = 0;
  let peak = 0;
  const fetcher = (async (url: string) => {
    peak = Math.max(peak, ++active);
    // later URLs finish first, so completion order differs from input order
    await new Promise((resolve) => setTimeout(resolve, 30 - Number(url.slice(-1)) * 5));
    active--;
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;
  const urls = [0, 1, 2, 3, 4].map((n) => `https://example.com/${n}`);

  const results = await checkAll(urls, { timeoutMs: 1000, retries: 0, concurrency: 2 }, fetcher);

  assert.equal(peak, 2);
  assert.deepEqual(results.map((r) => r.url), urls);
});

test("checkAll handles an empty list and a limit above the list size", async () => {
  const fetcher = (async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
  const options = { timeoutMs: 1000, retries: 0, concurrency: 50 };
  assert.deepEqual(await checkAll([], options, fetcher), []);
  assert.equal((await checkAll(["https://example.com"], options, fetcher)).length, 1);
});

const delayed = (ms: number, status = 200) =>
  (async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    return new Response(null, { status });
  }) as unknown as typeof fetch;

test("a successful but too slow response counts as down and is retried", async () => {
  const r = await checkUrl("https://a.test", { timeoutMs: 1000, retries: 1, maxLatencyMs: 5 }, delayed(30));
  assert.equal(r.status, "down");
  assert.equal(r.httpStatus, 200);
  assert.equal(r.attempts, 2);
  assert.match(r.error ?? "", /^latency \d+ms exceeds 5ms$/);
});

test("a response within --max-latency is up, and a bad status keeps its own error", async () => {
  const options = { timeoutMs: 1000, retries: 0, maxLatencyMs: 500 };
  assert.equal((await checkUrl("https://a.test", options, delayed(0))).status, "up");
  const bad = await checkUrl("https://a.test", { ...options, maxLatencyMs: 5 }, delayed(30, 503));
  assert.equal(bad.error, "unexpected status 503");
});

test("the unread response body is cancelled, for up and down responses alike", async () => {
  for (const status of [200, 503]) {
    let cancelled = 0;
    const body = new ReadableStream({ cancel: () => void cancelled++ });
    const r = await checkUrl("https://a.test", opts, async () => new Response(body, { status }));
    assert.equal(cancelled, 1);
    assert.equal(r.httpStatus, status);
  }
});

test("a body that cannot be cancelled does not turn a healthy site into a down one", async () => {
  const body = new ReadableStream({ cancel: () => Promise.reject(new Error("boom")) });
  const r = await checkUrl("https://a.test", opts, async () => new Response(body, { status: 200 }));
  assert.equal(r.status, "up");
});

test("a failed request reports the cause, not just that fetch failed", async () => {
  const failing = (cause: unknown) => async () => {
    throw new TypeError("fetch failed", { cause });
  };
  const errorFor = async (cause: unknown) => (await checkUrl("https://a.test", opts, failing(cause))).error;
  assert.equal(await errorFor(new Error("certificate has expired")), "certificate has expired");
  const perAddress = [new Error("connect ECONNREFUSED ::1:80"), new Error("connect ECONNREFUSED 127.0.0.1:80")];
  assert.equal(await errorFor(new AggregateError(perAddress)), "connect ECONNREFUSED ::1:80");
  assert.equal(await errorFor(undefined), "fetch failed");
});

test("a timeout names the limit", async () => {
  const hanging = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      const keepAlive = setTimeout(() => {}, 5000);
      init.signal!.addEventListener("abort", () => {
        clearTimeout(keepAlive);
        reject(init.signal!.reason);
      });
    })) as unknown as typeof fetch;
  const r = await checkUrl("https://a.test", { timeoutMs: 20, retries: 0 }, hanging);
  assert.equal(r.error, "no response within 20ms");
});

test("credentials in the URL are sent as Basic auth and the password is not reported", async () => {
  const requests: { url: string; headers: HeadersInit | undefined }[] = [];
  const spy = (async (url: string, init?: RequestInit) => {
    requests.push({ url, headers: init?.headers });
    new Request(url, init); // throws for the URLs that the real fetch refuses
    return new Response(null, { status: 200 });
  }) as unknown as typeof fetch;

  const r = await checkUrl("https://user:p%40ss@a.test/x", opts, spy);
  assert.equal(r.status, "up");
  assert.equal(r.url, "https://user:***@a.test/x");
  assert.deepEqual(requests[0], {
    url: "https://a.test/x",
    headers: { Authorization: `Basic ${Buffer.from("user:p@ss").toString("base64")}` },
  });

  const own = { authorization: "Bearer t" };
  await checkUrl("https://user:100%@a.test", { ...opts, headers: own }, spy);
  assert.deepEqual(requests[1]!.headers, own);
});

test("a site that is back after a moment is up when retries wait", async () => {
  const back = performance.now() + 60;
  const restarting = async () => new Response(null, { status: performance.now() < back ? 502 : 200 });
  const r = await checkUrl("https://a.test", { timeoutMs: 500, retries: 1, retryDelayMs: 80 }, restarting);
  assert.equal(r.status, "up");
  assert.equal(r.attempts, 2);
});

test("there is no pause before the first attempt or after the last", async () => {
  const started = performance.now();
  await checkUrl("https://a.test", { timeoutMs: 500, retries: 0, retryDelayMs: 5000 }, respond(500));
  await checkUrl("https://a.test", { timeoutMs: 500, retries: 3, retryDelayMs: 5000 }, respond(200));
  assert.ok(performance.now() - started < 1000);
});
