# T-006 — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. exits | PASS | `CI` unset, `timeout 300 npm test -- src/hooks/usePageShortcuts.test.tsx`: 2 passed, returned on its own (no timeout) |
| 2. watch kept | PASS | `test:watch` script unchanged (`vitest --watch`) |
