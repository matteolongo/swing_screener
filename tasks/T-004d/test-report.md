# T-004d — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. j/k from a row | PASS | `CandidateQueue.test.tsx`; live: click BAYN.DE, j → focus and `aria-current` on VPK.AS, panel open |
| 2. `/` focuses search | PASS | test; live: `/` → focused element `type=search` |
| 3. Esc closes panel | PASS | `Today.test.tsx` "Escape closes the detail panel"; live: panel gone after Esc |
| existing | PASS | "does not navigate when the shortcut originates outside the Today list" still passes |

vitest: 157 files, 1050 tests passed; `tsc --noEmit` clean.
