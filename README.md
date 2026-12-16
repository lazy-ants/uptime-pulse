# uptime-pulse

[![CI](https://github.com/lazy-ants/uptime-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/lazy-ants/uptime-pulse/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A tiny TypeScript/Node.js CLI that checks a list of URLs and reports status and latency.

```
$ uptime-pulse --retries 1 https://example.com https://httpstat.us/503
STATUS  CODE  LATENCY  URL
UP      200   143ms    https://example.com
DOWN    503   201ms    https://httpstat.us/503

1/2 up
```

Exit code: `0` all up, `1` at least one down, `2` bad arguments.

## Usage

```bash
npm ci
npm run build
node dist/src/cli.js --timeout 3000 --retries 2 --json https://example.com
```

Options: `--timeout <ms>` (default 5000), `--retries <n>` (default 0), `--json`.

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

## License

MIT © Lazy Ants Agency
