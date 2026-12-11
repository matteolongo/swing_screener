# T-005 — Windows `[WinError 5] Access is denied` on job file replace (spec)

## Evidence
- Full pytest on Windows (main and every task branch): `test_backtest_run_manager` ×2,
  `test_screener_async_mode_returns_job_and_status`, `test_screener_async_mode_records_history` fail with
  "Failed to persist … job …: [WinError 5] Access is denied: '….tmp' -> '….json'"; jobs never reach a terminal
  state on disk.
- Same warning in the live server log during T-004a (status polling while a scan runs).
- Root cause: `RunManager._write_job_to_disk` does `tmp.replace(target)`. On Windows, `MoveFileEx` cannot replace a
  file that another thread has open without `FILE_SHARE_DELETE`; Python's `open()` never sets it. Status reads
  are disk-first, so every poll holds the job file open for a moment. Reproduced: 135 of 199 plain replaces
  fail with one reader thread polling. Real bug, not a test artefact: a dropped write loses phase, result or
  terminal status for the UI.
- `test_file_lock::test_concurrent_write_eventually_succeeds` is a different cause: the test holds a portalocker
  lock (mandatory on Windows) and writes through a *second* handle from the same thread. Test artefact.

## Scope
- Retry the replace on `PermissionError` (20 attempts, linear backoff 10–200 ms, ≈2 s worst case), then log as
  before.
- Test fix: write through the locked handle.

## Acceptance criteria
1. The 5 Windows failures pass; full pytest has no new failures.
2. Unit tests: retry succeeds after transient denials; gives up after the last attempt; 199 writes with a live
   reader all land.
3. Live: a scan polled by 4 concurrent threads completes with no "Failed to persist" in the log.

## Risk
Low (persistence robustness; no screening or data change).
