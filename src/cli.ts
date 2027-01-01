#!/usr/bin/env node
import { assertHttpUrl, parseArgs } from "./args.js";
import { checkAll } from "./checker.js";
import { formatTable, summarize } from "./format.js";
import { parseUrlList } from "./stdin.js";
import { VERSION } from "./version.js";

const USAGE = "usage: uptime-pulse [options] <url>... | -";

const HELP = `${USAGE}

Checks that each URL answers with 2xx or 3xx. A lone - reads URLs from stdin, one per line.

  --timeout <ms>        per-request timeout (default 5000)
  --retries <n>         extra attempts on failure (default 0)
  --retry-delay <ms>    pause before each extra attempt (default 1000)
  --concurrency <n>     how many URLs are checked at once (default 10)
  --max-latency <ms>    count a slower response as down
  -H, --header <h>      add a request header, "Name: value", repeatable
  --json                machine-readable output
  --version             print the version
  -h, --help            print this help

Exit code: 0 all up, 1 at least one down, 2 bad arguments.`;

async function readAll(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function main(): Promise<number> {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`error: ${(err as Error).message}`);
    console.error(`${USAGE}\ntry uptime-pulse --help`);
    return 2;
  }

  if (args.help) {
    console.log(HELP);
    return 0;
  }

  if (args.version) {
    console.log(VERSION);
    return 0;
  }

  const urls = [...args.urls];
  if (args.readStdin) {
    urls.push(...parseUrlList(await readAll(process.stdin)));
    if (urls.length === 0) {
      console.error("error: no URLs on stdin");
      return 2;
    }
    try {
      urls.forEach(assertHttpUrl);
    } catch (err) {
      console.error(`error: ${(err as Error).message}`);
      return 2;
    }
  }

  const results = await checkAll(urls, {
    timeoutMs: args.timeoutMs,
    retries: args.retries,
    retryDelayMs: args.retryDelayMs,
    concurrency: args.concurrency,
    ...(args.maxLatencyMs === undefined ? {} : { maxLatencyMs: args.maxLatencyMs }),
    headers: args.headers,
  });
  if (args.json) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    console.log(formatTable(results));
    console.log(`\n${summarize(results)}`);
  }
  return results.every((r) => r.status === "up") ? 0 : 1;
}

// The reader may leave early, as in `uptime-pulse ... | head`.
process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code !== "EPIPE") throw err;
});

// Not process.exit(): it drops whatever a slow reader of a pipe has not taken yet.
main().then((code) => {
  process.exitCode = code;
});
