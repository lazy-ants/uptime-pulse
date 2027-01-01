import { setTimeout as sleep } from "node:timers/promises";
import type { CheckOptions, CheckResult } from "./types.js";

export type Fetcher = typeof fetch;

/** Checks a single URL. Any 2xx/3xx response counts as "up". */
export async function checkUrl(
  url: string,
  options: CheckOptions,
  fetcher: Fetcher = fetch,
): Promise<CheckResult> {
  const maxAttempts = options.retries + 1;
  const target = splitCredentials(url, options.headers);
  let last: CheckResult | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (attempt > 1 && options.retryDelayMs) await sleep(options.retryDelayMs);
    last = await singleAttempt(target, options, attempt, fetcher);
    if (last.status === "up") return last;
  }
  return last as CheckResult;
}

interface Target {
  requestUrl: string;
  /** the URL as reported, without the password */
  url: string;
  headers: Record<string, string> | undefined;
}

/** `fetch` refuses `https://user:password@host`, so the credentials are sent as a header. */
function splitCredentials(url: string, headers: Record<string, string> | undefined): Target {
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  if (!parsed || (!parsed.username && !parsed.password)) return { requestUrl: url, url, headers };

  const credentials = `${decode(parsed.username)}:${decode(parsed.password)}`;
  if (parsed.password) parsed.password = "***";
  const shown = parsed.href;
  parsed.username = "";
  parsed.password = "";
  const overridden = Object.keys(headers ?? {}).some((name) => name.toLowerCase() === "authorization");
  return {
    requestUrl: parsed.href,
    url: shown,
    headers: overridden
      ? headers
      : { ...headers, Authorization: `Basic ${Buffer.from(credentials).toString("base64")}` },
  };
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // a stray %
  }
}

async function singleAttempt(
  { requestUrl, url, headers }: Target,
  options: CheckOptions,
  attempt: number,
  fetcher: Fetcher,
): Promise<CheckResult> {
  const started = performance.now();
  try {
    const res = await fetcher(requestUrl, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(options.timeoutMs),
      ...(headers ? { headers } : {}),
    });
    const latencyMs = Math.round(performance.now() - started);
    // Only the status matters. An unread body would hold the connection open, so drop it;
    // a failure to do that says nothing about whether the site is up.
    await res.body?.cancel().catch(() => {});
    const okStatus = res.status >= 200 && res.status < 400;
    const slow = okStatus && options.maxLatencyMs !== undefined && latencyMs > options.maxLatencyMs;
    const up = okStatus && !slow;
    const error = slow ? `latency ${latencyMs}ms exceeds ${options.maxLatencyMs}ms` : `unexpected status ${res.status}`;
    return {
      url,
      status: up ? "up" : "down",
      httpStatus: res.status,
      latencyMs,
      attempts: attempt,
      ...(up ? {} : { error }),
    };
  } catch (err) {
    return {
      url,
      status: "down",
      httpStatus: null,
      latencyMs: Math.round(performance.now() - started),
      attempts: attempt,
      error: describeError(err, options.timeoutMs),
    };
  }
}

/** `fetch` rejects with a bare "fetch failed" and keeps the reason in `cause`. */
function describeError(err: unknown, timeoutMs: number): string {
  if (!(err instanceof Error)) return String(err);
  if (err.name === "TimeoutError") return `no response within ${timeoutMs}ms`;
  let cause: unknown = err.cause;
  // A host with several addresses fails with one error for each of them.
  if (cause instanceof AggregateError && cause.errors.length > 0) cause = cause.errors[0];
  return cause instanceof Error && cause.message ? cause.message : err.message;
}

/** Checks all URLs, at most `concurrency` at a time, preserving input order. */
export async function checkAll(
  urls: string[],
  options: CheckOptions,
  fetcher: Fetcher = fetch,
): Promise<CheckResult[]> {
  const results = new Array<CheckResult>(urls.length);
  const limit = Math.min(options.concurrency ?? urls.length, urls.length);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      results[i] = await checkUrl(urls[i]!, options, fetcher);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}
