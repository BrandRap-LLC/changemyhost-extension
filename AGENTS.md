# changemyhost-extension

One click shows who hosts a website, how healthy it is, and what is on the page you have open. Works in Chrome, Edge, Firefox, and Safari on macOS.

## Stack
- Node.js (npm)

## Commands
- `npm run build` — build (node scripts/build.mjs)
- `npm run test` — test (node --test test/*.test.mjs)
- `npm run build:safari` — build:safari (node scripts/build-safari.mjs)
- `npm run bump` — bump (node scripts/bump-version.mjs)
- `npm run hooks:install` — hooks:install (git config core.hooksPath .githooks)
- `npm run publish:stores` — publish:stores (node scripts/publish-stores.mjs)
- `npm run setup-secrets` — setup-secrets (node scripts/setup-secrets.mjs)
- `npm run ship` — ship (node scripts/ship.mjs)

## Layout
- `README.md`
- `package.json`
- `safari/` (1 items)
- `scripts/` (7 items)
- `src/` (9 items)
- `test/` (4 items)

## Working Rules
- Keep diffs minimal and scoped to the requested change.
- Read relevant files before editing; run the commands above before finishing.
