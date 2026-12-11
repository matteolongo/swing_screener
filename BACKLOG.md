# BACKLOG

Order = priority (top first). The Chief of Staff keeps at least 3 tasks in `todo`.

| id | title | type | status | evidence |
|----|-------|------|--------|----------|
| T-001 | Serialize yfinance downloads and dedup concurrent screener runs | bug | done (#502, merged 2026-12-11) | live repro 2026-12-10: reload during a scan → `dictionary changed size during iteration`, missing tickers 4/100 → 99/100 |
| T-002 | Per-provider circuit breaker with timeout/backoff, surfaced as unavailable/stale | data | done (#503, merged 2026-12-11) | `yfinance_provider.py:320-426` swallows errors and retries ticker-by-ticker (up to 500 calls) |
| T-003 | Structured logging: uvicorn access format, per-phase scan timings, request-id in job threads | perf | done (#504, merged 2026-12-11) | `api/main.py:55-58`, `run_jobs.py:128`; a 3-min scan logs one line |
| T-004a | Honest scan state: progress, cancel, Run disabled while running | ux | done (#505, merged 2026-12-11) | T-004 criteria 1 |
| T-004b | 404 page + one account currency on Trading book, Risk bar, Strategy | ux | done (#506, merged 2026-12-11) | T-004 criteria 2-3 |
| T-004c | Compact banner, uniform widths, shell while lazy routes load | ux | done (#507, merged 2026-12-11) | T-004 criterion 4 |
| T-004d | Keyboard: j/k rows, `/` search, Esc closes detail | ux | done (#508, merged 2026-12-11) | T-004 criterion 5 |
| T-004e | Data Sources role labels + one request per endpoint per screen | ux | done (#509, merged 2026-12-11) | T-004 labels; T-003 criterion 4 |
| T-005 | Root cause of Windows `[WinError 5] Access is denied` on atomic replace (5 tests) | bug | done (#510, merged 2026-12-11) | 5 tests fail on clean main on Windows |
| T-006 | `npm test` hangs in watch mode | test | done (#511, merged 2026-12-11) | `web-ui/package.json` test script runs `vitest` |
| T-007 | `total_with_market_data` counts all-NaN columns as tickers with data | data | done (#512, merged 2026-12-11) | T-003 live run: bogus ticker counted (4 vs 3 real) |
| T-008 | `CachedYamlFile` misses a rewrite within the same mtime tick on Windows | bug | done (#513, merged 2026-12-11) | `tests/settings/test_io.py::test_cached_yaml_file_reloads_when_file_changes` fails 3/3 in isolation on Windows 10, intermittently in the full suite; `settings/io.py` invalidates on `st_mtime_ns` only |
| T-009 | Integration fixes after merging T-001..T-008: resume a scan job after reload, request-id in worker threads, quieter health logs, migration hint at startup | bug | pr-open (risk low, no auto-merge) | integrated run 2026-12-11 on merged main: reload after an unobserved completion relaunched a 500-ticker scan; `earnings_proximity` warning logged `req=-`; each `/health` logged two alembic INFO lines; fresh DB start logged only `exception=DatabaseSchemaError` |

## Task template

### T-001 — <title>
- type: bug | feature | ux | data
- status: todo
- evidence: <link / file:line / repro / doc URL>
- acceptance criteria:
  1. <observable, testable behavior>
  2. ...

---

### T-001 — Serialize yfinance downloads and dedup concurrent screener runs
- type: bug
- risk: high (touches the market-data provider) — NEEDS HUMAN MERGE
- status: pr-open — NEEDS HUMAN MERGE
- evidence:
  - Live repro (2026-12-10): `web-ui/src/features/screener/useTodayRefresh.ts:46-53` starts a full scan
    (500 tickers, `forceRefresh: true`) on every app load; a reload during a scan started a second identical
    run (two `Screener run: universe=broad_market_stocks ... tickers=500` log lines).
  - yfinance 1.2.0 `multi.py:140-143` resets the module globals `shared._DFS/_ERRORS/_TRACEBACKS` on every
    `yf.download`; two concurrent downloads overwrite each other. Log: `yfinance download failed for 100
    tickers ...: dictionary changed size during iteration`; missing tickers went from 4/100 (single scan) to
    99/100, 86/100, 72/100. No lock exists around `yf.download`
    (`src/swing_screener/data/providers/yfinance_provider.py:290-318`, `api/services/regime_analytics.py:132`).
  - `api/routers/screener.py:24-33` (sync mode locally) and `api/services/run_jobs.py:123-128` (one thread per
    async job) never dedup identical runs.
- acceptance criteria:
  1. Concurrent `yf.download` calls from this process never overlap (test: two threads, a fake download that
     detects overlap, zero overlaps).
  2. Two identical sync `POST /api/screener/run` requests in flight at once execute the screener once and both
     receive the same result (test).
  3. An async launch identical to a queued/running job returns that job's id instead of starting a new one;
     after it finishes, a new launch starts a new job (test).
  4. Reloading the app with a Today snapshot completed less than 15 minutes ago does not start a scan; the
     Refresh button still does (vitest).
  5. In the real app, reloading during a scan produces no `dictionary changed size during iteration` and only
     one `Screener run:` line.

### T-002 — Per-provider circuit breaker
- type: data
- risk: high (data providers)
- status: pr-open #503 — NEEDS HUMAN MERGE
- evidence: `src/swing_screener/data/providers/yfinance_provider.py:320-426` turns exceptions into empty frames,
  then retries in smaller chunks and finally ticker by ticker (up to 500 sequential calls) with no timeout,
  backoff or state; `src/swing_screener/data/source_health.py:154-207` only keeps an in-memory ring of fallbacks.
- acceptance criteria:
  1. After N consecutive provider failures the breaker opens; while open no network call is made for the
     cool-down period, then one half-open probe decides close/re-open (unit tests with a fake clock).
  2. Each provider call has a timeout; a hung provider fails a 500-ticker scan within a bounded time (test).
  3. With the breaker open, the screener response carries a warning and the Data Sources page shows the provider
     as unavailable with the time of last success; no data is substituted.

### T-003 — Structured logging
- type: perf
- risk: low
- status: todo
- evidence: `api/main.py:55-58` sets a request-id format that uvicorn access logs do not use; a 3+ minute scan
  logs only its start line; `api/services/run_jobs.py:128` threads lose the request-id contextvar; the UI fetches
  `/api/portfolio/positions` 3× and `summary`/`orders/local` 2× per screen.
- acceptance criteria:
  1. Access log lines include timestamp and `req=<id>` (test on the log formatter).
  2. A scan logs one line per phase with duration and a final summary: requested/received/missing tickers and
     total duration (test with caplog).
  3. Log lines emitted inside an async job carry the launching request's id (test).
  4. Each screen issues at most one request per endpoint on load (vitest/msw count). Moved to T-004e.

### T-004 — Desktop UX fixes (follow DESIGN.md)
- type: ux
- risk: low
- status: todo
- evidence (live walkthrough 2026-12-10):
  - During a scan the UI says "progress is not available yet"; "Run Screener" stays enabled while a run is active.
  - Unknown routes silently redirect to `/today` (`web-ui/src/App.tsx`); no 404 page.
  - Trading book shows `€5,000.00`, Risk policy bar and Strategy page show `$5,000.00`.
  - "Market freshness unknown" (amber) on every page until the scan ends.
  - Data Sources labels three market-data providers all "primary".
  - The top banner takes ~20% of the height on every page; page widths vary.
  - DESIGN.md shortcuts j/k, `/`, Esc missing (only in `ActionMenu.tsx`, `ModalShell.tsx`); lazy routes show a
    blank "Loading page..." instead of the shell.
  - Strategy menu contains names like "1000" and "streategy-1000" (user data: report only, do not touch).
- acceptance criteria (split into T-004a..e, one stacked PR each):
  1. "Run Screener" is disabled while a run is active (vitest).
  2. An unknown URL renders a 404 page with a link to Today (vitest).
  3. All money amounts use the configured account currency (vitest on the three screens).
  4. Lazy routes render inside the app shell while loading (vitest).
  5. j/k move the row selection, `/` focuses search, Esc closes the detail panel on table screens (vitest).
