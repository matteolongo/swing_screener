# T-006 — `npm test` stays in watch mode (spec)
## Evidence
`web-ui/package.json` had `"test": "vitest"`: outside CI, vitest starts in watch mode and never exits, so the README's
`pytest -q && cd web-ui && npm test` and agent runs hang. `test:watch` already exists for interactive use.
## Scope
`"test": "vitest run"`; web-ui README notes `npm run test:watch`. CI uses `test:coverage`, unaffected.
## Acceptance criteria
1. `npm test` without `CI` set finishes and exits 0. 2. `npm run test:watch` still watches.
## Risk
Low (dev tooling only).
