# Contributing

Bug reports and focused pull requests are welcome.

## Setup

Node.js 20 or newer. Docker is only needed to build the image.

```sh
npm ci
npm run typecheck   # tsc --noEmit
npm test            # node:test through tsx
npm run build       # compiles to dist/
```

CI runs `npm ci`, the type check, the tests and a Docker build on every push and pull request.
Run the type check and the tests locally before you open one.

## Layout

- `src/cli.ts`: entry point, exit code and output.
- `src/args.ts`: command-line parsing.
- `src/checker.ts`: the HTTP check (status, latency, timeout). Redirects are not followed.
- `src/format.ts`: output formats.
- `src/stdin.ts`: reading URLs from standard input.

Each module has a matching file in `test/`.

## Guidelines

- No runtime dependencies; please do not add any.
- Behaviour changes come with tests. Network behaviour is tested through an injected `fetch`
  function, not against real sites.
- Keep commits focused, with a short imperative subject in the existing
  `type(scope): summary` style (`feat(cli): ...`, `fix(cli): ...`, `docs: ...`).
- Security issues: do not open a public issue; use GitHub's private vulnerability reporting
  on the repository.
