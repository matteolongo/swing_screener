# T-004c — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. Shell visible while a lazy route loads | PASS | `MainLayout.test.tsx` (navigation present, `status` "Loading page", no "Loading page...") |
| 2. Banner ≈100 px at 1280×800 | PASS | live: 102 px after; 154 px with the previous classes re-applied in place |
| 3. Same left edge | PASS | live at 1280 px: content left = 236 px on /today, /book, /calendar, /strategy, /datasources (width 1012–1016) |

vitest: 156 files, 1046 tests passed; `tsc --noEmit` clean. Not checked: light mode and 1920 px screenshots
(only measurements at 1280 px in dark mode).
