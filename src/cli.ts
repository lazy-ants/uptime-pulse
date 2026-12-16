#!/usr/bin/env node
import { parseArgs } from "./args.js";
import { checkAll } from "./checker.js";
import { formatTable, summarize } from "./format.js";
import { VERSION } from "./version.js";

async function main(): Promise<number> {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`error: ${(err as Error).message}`);
    console.error("usage: uptime-pulse [--timeout ms] [--retries n] [--json] [--version] <url>...");
    return 2;
  }

  if (args.version) {
    console.log(VERSION);
    return 0;
  }

  const results = await checkAll(args.urls, { timeoutMs: args.timeoutMs, retries: args.retries });
  if (args.json) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    console.log(formatTable(results));
    console.log(`\n${summarize(results)}`);
  }
  return results.every((r) => r.status === "up") ? 0 : 1;
}

main().then((code) => process.exit(code));
