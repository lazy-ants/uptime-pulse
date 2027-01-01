# uptime-pulse

[![CI](https://github.com/lazy-ants/uptime-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/lazy-ants/uptime-pulse/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A tiny TypeScript/Node.js CLI that checks a list of URLs and reports status and latency.

```
$ uptime-pulse --retries 1 https://example.com https://httpstat.us/503
STATUS  CODE  LATENCY  URL                      ERROR
UP      200   143ms    https://example.com
DOWN    503   201ms    https://httpstat.us/503  unexpected status 503

1/2 up
```

Exit code: `0` all up, `1` at least one down, `2` bad arguments.

## Usage

```bash
npm ci
npm run build
node dist/src/cli.js --timeout 3000 --retries 2 --json https://example.com
```

Options:

| Option | Meaning |
|---|---|
| `--timeout <ms>` | per-request timeout (default 5000) |
| `--retries <n>` | extra attempts on failure (default 0) |
| `--retry-delay <ms>` | pause before each extra attempt (default 1000) |
| `--concurrency <n>` | how many URLs are checked at once (default 10) |
| `--max-latency <ms>` | count a slower 2xx/3xx response as down (retried like any failure) |
| `-H, --header "Name: value"` | add a request header, repeatable |
| `--json` | machine-readable output |
| `--version` | print the version |
| `-h`, `--help` | print the options |
| `-` | read URLs from stdin (one per line, `#` comments allowed) |

A value may also follow an equals sign: `--retries=2`.

```bash
cat urls.txt | uptime-pulse -H "Authorization: Bearer $TOKEN" --retries 2 -
```

## Docker

```bash
docker build -t uptime-pulse .
docker run --rm uptime-pulse https://example.com
```

## Development

```bash
npm test         # node:test via tsx
npm run typecheck
```

Redirects are not followed: any 2xx/3xx response counts as up.

Credentials in a URL (`https://user:password@host`) are sent as Basic auth, unless `-H` sets
`Authorization`. The output shows `***` in place of the password.

## License

MIT © Lazy Ants
