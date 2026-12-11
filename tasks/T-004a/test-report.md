# T-004a — test report

| Criterion | Result | Evidence |
|---|---|---|
| 1. Run disabled while any scan is active | PASS | `ScreenerInboxPanel.test.tsx` "disables Run while another scan…"; live screenshot: "Running…" disabled on Scan & universes during the Today refresh |
| 2. Only the server step is marked; Cancel calls cancel | PASS | `ScreenerInboxPanel.test.tsx` "marks only the step the server reports…" |
| 3. Cancel stops polling + POSTs cancel; job ends cancelled | PASS | `api.test.ts` cancel test; `tests/api/test_screener_run_cancel.py` (3 tests) |
| 4. Live phase + cancel | PASS | see below |

## Commands
- pytest: cancel, run-manager, logging, concurrency, screener service tests: 51 passed.
- vitest: 154 files, 1043 tests passed. `tsc --noEmit` clean.

## Live (isolated worktree data, server default mode sync, Vite :5183 → API :8010)
- Today auto-refresh started a 500-ticker job via `?mode=async`; Today showed "Cancel scan" + disabled "Running scan…".
- Scan & universes during that run: "Running…" disabled, panel "Step 2 of 5, as reported by the server",
  "Preparing universe" checked, "Downloading prices" highlighted.
- Clicked Cancel scan at 01:47:33; log: `cancellation requested`, then at 01:47:46 (end of the current 100-ticker
  chunk) `Screener summary: outcome=cancelled … phases=universe=0.05s market_data=64.19s` and
  `screener job … cancelled`. `GET /api/screener/run/<id>` → `"status":"cancelled","error":"Cancelled by user.","phase":"market_data"`.
- Run Screener enabled again afterwards.
