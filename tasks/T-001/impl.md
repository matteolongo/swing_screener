# T-001 — Implementation

## What changed
- `src/swing_screener/data/providers/yfinance_provider.py`: module-level `YF_DOWNLOAD_LOCK`; `_download_raw`
  holds it around `yf.download`. Batches from concurrent scans now queue instead of overwriting yfinance's
  module globals. Data and fallback behaviour are unchanged.
- `api/services/regime_analytics.py`: the benchmark `yf.download` holds the same lock.
- `api/services/single_flight.py` (new): `SingleFlight.do(key, fn)` runs `fn` once for overlapping calls with
  the same key; followers get the same result or exception.
- `api/services/screener_service.py`: `run_key(request)` = sha256 of request + resolved strategy.
  `start_run_async` returns the still-active job for an identical launch.
- `api/routers/screener.py`: sync runs go through `SingleFlight`; history is recorded once, by the leader.
- `web-ui/src/features/screener/useTodayRefresh.ts`: on mount, if the Today snapshot completed less than
  15 min ago (`AUTO_SCAN_MAX_AGE_MS`) the automatic scan is skipped for the current policy; Refresh and a
  policy change still scan.

## Tests
- `tests/api/test_screener_concurrency.py`: no overlapping downloads; SingleFlight result/exception sharing;
  two identical sync POSTs → one execution, same body; async launch joins active job, new job after completion.
- `web-ui/src/features/screener/useTodayRefresh.test.tsx`: recent snapshot → no scan on load, Refresh scans;
  old snapshot → scan on load.

## How to run
```
PYTHONPATH="src;." .venv/Scripts/python.exe -m pytest -q
cd web-ui && npm test && npm run typecheck
```
