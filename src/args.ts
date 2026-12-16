export interface CliArgs {
  urls: string[];
  timeoutMs: number;
  retries: number;
  json: boolean;
  version: boolean;
  /** true when a lone `-` asks for URLs on stdin */
  readStdin: boolean;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { urls: [], timeoutMs: 5000, retries: 0, json: false, version: false, readStdin: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--version") return { ...args, version: true };
    if (a === "--json") args.json = true;
    else if (a === "--timeout" || a === "--retries") {
      const raw = argv[++i];
      const n = Number(raw);
      if (raw === undefined || !Number.isInteger(n) || n < 0) {
        throw new Error(`${a} expects a non-negative integer`);
      }
      if (a === "--timeout") args.timeoutMs = n;
      else args.retries = n;
    } else if (a.startsWith("--")) {
      throw new Error(`unknown option ${a}`);
    } else if (a === "-") {
      args.readStdin = true;
    } else {
      args.urls.push(a);
    }
  }
  if (args.urls.length === 0 && !args.readStdin) throw new Error("at least one URL is required");
  for (const u of args.urls) {
    try {
      new URL(u);
    } catch {
      throw new Error(`invalid URL: ${u}`);
    }
  }
  return args;
}
