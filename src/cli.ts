#!/usr/bin/env node
import { assertHttpUrl, parseArgs } from "./args.js";
import { checkAll } from "./checker.js";
import { formatTable, summarize } from "./format.js";
import { parseUrlList } from "./stdin.js";
import { VERSION } from "./version.js";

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
    console.error("usage: uptime-pulse [--timeout ms] [--retries n] [--retry-delay ms] [--concurrency n] [--max-latency ms] [-H \"Name: value\"] [--json] [--version] <url>... | -");
    return 2;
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
