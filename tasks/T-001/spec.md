# T-001 — Serialize yfinance downloads and dedup concurrent screener runs

Risk: **high** (market-data provider) — PR without auto-merge, NEEDS HUMAN MERGE.

## Goal
Two scans running at once (typically a page reload during the automatic Today scan) must not corrupt each
other's market data, and identical scans must not run twice.

## Root cause
yfinance 1.2.0 `yf.download` stores per-call results in module globals (`yfinance/shared.py`, reset in
`multi.py:140-143`). Concurrent calls in one process overwrite each other ("dictionary changed size during
iteration", up to 99/100 tickers missing). `yf.Ticker(...)` calls do not use these globals.

## Scope
1. A process-wide lock held around every `yf.download` call
   (`yfinance_provider.py::_download_raw`, `regime_analytics.py`).
2. Sync `POST /api/screener/run`: identical requests in flight (same request body + same resolved strategy)
   share one execution; followers get the leader's result or exception. History is recorded once.
3. Async launch: an identical request whose job is still queued/running returns that job.
4. UI (`useTodayRefresh`): no automatic scan on app load when the Today snapshot completed < 15 min ago.
   The Refresh button keeps forcing a run.

## Out of scope
- Worker pool / cap on job threads, cancellation, progress reporting (T-004 / later).
- Circuit breaker and timeouts (T-002). Logging changes (T-003).

## Acceptance criteria
See BACKLOG.md T-001 (1–5).
