export interface CliArgs {
  urls: string[];
  timeoutMs: number;
  retries: number;
  /** pause before each retry */
  retryDelayMs: number;
  /** maximum number of URLs checked at the same time */
  concurrency: number;
  /** responses slower than this count as down; unset means no limit */
  maxLatencyMs?: number;
  json: boolean;
  version: boolean;
  help: boolean;
  /** true when a lone `-` asks for URLs on stdin */
  readStdin: boolean;
  headers: Record<string, string>;
}

/** The longest delay a Node.js timer supports. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** Turns `--name=value` into `--name value` for the options that take a value. */
function splitAssignments(argv: string[]): string[] {
  return argv.flatMap((a) => {
    const match = /^(--(?:timeout|retries|retry-delay|concurrency|max-latency|header))=(.*)$/s.exec(a);
    return match ? [match[1]!, match[2]!] : [a];
  });
}

export function parseArgs(input: string[]): CliArgs {
  const argv = splitAssignments(input);
  const args: CliArgs = { urls: [], timeoutMs: 5000, retries: 0, retryDelayMs: 1000, concurrency: 10, json: false, version: false, help: false, readStdin: false, headers: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--version") return { ...args, version: true };
    if (a === "--help" || a === "-h") return { ...args, help: true };
    if (a === "--json") args.json = true;
    else if (a === "--timeout" || a === "--retries" || a === "--retry-delay" || a === "--concurrency" || a === "--max-latency") {
      const raw = argv[++i];
      const n = Number(raw);
      if (!raw?.trim() || !Number.isInteger(n) || n < 0) {
        throw new Error(`${a} expects a non-negative integer`);
      }
      if (a === "--retries") {
        args.retries = n;
        continue;
      }
      if (a === "--timeout" || a === "--retry-delay") {
        if (n > MAX_TIMEOUT_MS) throw new Error(`${a} must not exceed ${MAX_TIMEOUT_MS}`);
      }
      if (a === "--retry-delay") {
        args.retryDelayMs = n;
        continue;
      }
      if (n < 1) throw new Error(`${a} expects a positive integer`);
      if (a === "--concurrency") args.concurrency = n;
      else if (a === "--max-latency") args.maxLatencyMs = n;
      else args.timeoutMs = n;
    } else if (a === "-H" || a === "--header") {
      const raw = argv[++i];
      const sep = raw === undefined ? -1 : raw.indexOf(":");
      if (raw === undefined || sep <= 0) throw new Error(`${a} expects "Name: value"`);
      const name = raw.slice(0, sep).trim();
      const value = raw.slice(sep + 1).trim();
      try {
        new Headers([[name, value]]);
      } catch {
        // The value may be a token, so only the name is printed.
        throw new Error(`${a}: "${name}" has a name or value that HTTP does not allow`);
      }
      args.headers[name] = value;
    } else if (a === "-") {
      args.readStdin = true;
    } else if (a.startsWith("-")) {
      throw new Error(`unknown option ${a}`);
    } else {
      args.urls.push(a);
    }
  }
  if (args.urls.length === 0 && !args.readStdin) throw new Error("at least one URL is required");
  args.urls.forEach(assertHttpUrl);
  return args;
}

/** `localhost:3000` is a valid URL too, with the scheme `localhost:`, so the scheme is checked. */
export function assertHttpUrl(raw: string): void {
  let protocol: string | undefined;
  try {
    protocol = new URL(raw).protocol;
  } catch {
    // reported below
  }
  if (protocol !== "http:" && protocol !== "https:") {
    throw new Error(`invalid URL: ${hidePassword(raw)} (expected http://... or https://...)`);
  }
}

/** For text that is not a URL: a typo in it must not put the password into a log. */
function hidePassword(raw: string): string {
  return raw.replace(/^((?:[^/?#@]*\/\/)?[^/?#:@]*):.*@/, "$1:***@");
}
