# Contributing

Thanks for helping improve Rossa. Keep changes focused, preserve existing
conventions, and include the evidence needed to review behavior changes.

## Set up a checkout

Rossa uses Bun and TypeScript. CI currently runs Bun 1.4.5 and TypeScript
5.9.3. From the repository root, install the locked dependencies:

```sh
bun install --frozen-lockfile
```

## Validate changes

Run the checks relevant to your change before opening a pull request:

```sh
bun run typecheck
bun test
bun run build
bun run scripts/release/smoke-package.ts
bun run scripts/release/smoke-mcp-example.ts
```

The CI workflow also runs `bun audit` and a secret scan. The package smoke
commands check the built package and the packed MCP example.

## Pull requests

Describe what changed and why, summarize user-visible effects, and list the
validation commands you ran with any relevant results. Update focused guides or
examples when behavior or usage changes. Link related issues or discussions when
useful; no particular branch naming or release process is required here.

## Documentation

Use Markdown, keep links to repository files relative, and follow the nearby
guide's structure and terminology. Document observable behavior and relevant
limits; keep examples consistent with the current public API. Check that new or
changed relative links resolve.

## Security reports

Do not report an unpatched vulnerability in a public issue. Follow the private
reporting options and details in [SECURITY.md](SECURITY.md). Do not include live
credentials or personal data.
