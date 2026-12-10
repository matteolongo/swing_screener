# T-001 — Test report (2026-12-10, Windows 10, Python .venv, Node via web-ui)

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | `yf.download` calls never overlap | PASS | `test_yfinance_downloads_never_overlap` (4 threads, 0 overlaps) |
| 2 | Identical sync runs execute once, same result | PASS | `test_identical_sync_runs_execute_once`; live: 2 identical curl POSTs → 1 `Screener run:` line, byte-identical responses |
| 3 | Async launch joins active job; new job after completion | PASS | `test_identical_async_launch_joins_active_job` |
| 4 | Fresh Today snapshot (<15 min) → no scan on load; Refresh still scans | PASS | 2 new vitest cases in `useTodayRefresh.test.tsx`; live: reload after scan → no new POST |
| 5 | Reload during a scan: no `dictionary changed size`, one `Screener run:` | PASS | live (below) |

## Commands
- `PYTHONPATH="src;." .venv/Scripts/python.exe -m pytest -q` → 1866 passed, 2 skipped, **5 failed**.
  The same 5 fail on a clean export of `origin/main` (pre-existing, Windows-only `[WinError 5] Access is denied`
  on atomic `tmp.replace()` while a reader holds the file): `test_backtest_run_manager.py` (2),
  `test_screener_endpoints.py::test_screener_async_mode_*` (2), `test_file_lock.py::test_concurrent_write_eventually_succeeds`.
- `tests/api/test_screener_concurrency.py` → 4 passed.
- `cd web-ui && CI=true npx vitest run` → 154 files, 1036 tests passed. `npx tsc --noEmit` → clean.
  (`npm test` is `vitest`, which stays in watch mode outside CI.)

## Live check (backend from this worktree on :8010 with an isolated data dir, Vite on :5183)
- curl: two identical `{"universe":"broad_market_stocks","force_refresh":true}` POSTs 3 s apart plus a
  different one (`top: 5`) concurrently → 2 `Screener run:` lines, 1 `joined an identical run`, r1 == r2 bytes,
  145/145 tickers with market data in both scans, 0 `dictionary changed size`.
- Browser: open `/today` (auto-scan starts, 500 tickers), reload `/today`, open an unknown URL (redirects to
  `/today`) → 1 `Screener run:` line, 2 `joined an identical run`, UI shows "499 requested · 499 with market data".
  Reload afterwards → no new POST; snapshot reused. 0 `dictionary changed size` in the whole log.
