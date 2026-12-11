# T-003 — test report

| Criterion | Result | Evidence |
|---|---|---|
| 1. Access log has timestamp + `req=` | PASS | `test_uvicorn_loggers_share_the_root_format_with_request_id`; live excerpt below |
| 2. One line per phase + final summary | PASS | `test_run_screener_response_counts_distinct_pipeline_stages` (caplog); live excerpt |
| 3. Job log lines carry the launching request id | PASS | `test_background_job_keeps_the_launching_request_id`; live `req=demo-scan-2` inside the job |
| 4. Failed runs log `outcome=failed` | PASS | `test_run_screener_logs_failed_summary_when_market_data_is_empty` |

## Commands
- Full suite (Windows, before rebase on T-002): 1864 passed, 2 skipped, 6 failed. The 6 also fail on a clean
  `git archive origin/main` export: 5 × `[WinError 5] Access is denied` on atomic replace (T-005) and
  `tests/settings/test_io.py::test_cached_yaml_file_reloads_when_file_changes`, which is flaky on main
  (failed 1 of 2 reruns there).
- After rebase on task/T-002: logging, screener service, breaker, concurrency and run-manager tests: 55 passed.

## Live run (isolated data: worktree `data/`, `AUTH_MODE=disabled`, `SCREENER_RUN_MODE=async`)
Same async scan (AAPL, MSFT, NVDA, ZZZZNOTREAL) on main (:8011) and on this branch (:8010).

Before (main):
```
INFO:     127.0.0.1:54260 - "POST /api/screener/run HTTP/1.1" 202 Accepted
2026-12-11 01:29:25,121 INFO [api.services.screener_service] [req=-] Screener run: universe=broad_market_stocks top=3 tickers=5 provider=yfinance
INFO:     127.0.0.1:54321 - "GET /api/screener/run/abbc6879... HTTP/1.1" 200 OK
2026-12-11 01:29:28,962 INFO [api.services.screener_service] [req=-] Screener completed: candidates=1
```
After:
```
2026-12-11 01:32:27,990 INFO [uvicorn.access] [req=demo-scan-2] 127.0.0.1:55288 - "POST /api/screener/run HTTP/1.1" 202
2026-12-11 01:32:28,045 INFO [api.services.screener_service] [req=demo-scan-2] Screener phase universe took 0.01s
2026-12-11 01:32:29,925 INFO [api.services.screener_service] [req=demo-scan-2] Screener phase market_data took 1.88s
2026-12-11 01:32:30,983 INFO [api.services.screener_service] [req=demo-scan-2] Screener phase signals took 1.05s
2026-12-11 01:32:31,117 INFO [api.services.screener_service] [req=demo-scan-2] Screener phase candidates took 0.12s
2026-12-11 01:32:31,132 INFO [api.services.screener_service] [req=demo-scan-2] Screener phase enrich_rank took 0.00s
2026-12-11 01:32:31,132 INFO [api.services.screener_service] [req=demo-scan-2] Screener summary: outcome=ok tickers_requested=4 received=3 missing=1 duration=3.17s provider=yfinance source_status=ok source_warnings=unofficial_provider phases=universe=0.01s market_data=1.88s signals=1.05s candidates=0.12s enrich_rank=0.00s
```
Finding (not fixed, follow-up): the response field `total_with_market_data` was 4 for this scan, counting the
bogus ticker's all-NaN column; the log summary counts only real closes (3).
