# T-002 — Test report (2026-12-11, Windows 10)

| # | Criterion | Result | Evidence |
|---|-----------|--------|----------|
| 1 | Opens after N failures; no calls while open; one half-open probe closes/re-opens | PASS | `test_breaker_opens_after_threshold_and_recovers_through_one_probe`, `test_success_resets_...` (fake clock); live: re-opened after the failed probe at 00:03:52 |
| 2 | A failing provider ends a 500-ticker fetch within bounded calls/time | PASS | `test_outage_stops_a_500_ticker_fetch_after_threshold_calls[raise|empty]`: ≤ 3 `yf.download` calls (before: bulk + up to 500 single calls); a second fetch while open makes 0 calls |
| 3 | Breaker open → screener warning + Data Sources shows unavailable with last success; nothing substituted | PASS | `test_screener_warns_when_market_data_circuit_is_open`, `test_datasources_inventory_reports_open_circuit`, `SourceCard.test.tsx` (2), `types.test.ts`; live below |

Also: `test_a_delisted_single_ticker_does_not_open_the_breaker`, `test_backoff_is_capped` (cool-down 60 → 120 → … → max, reset on success).

## Commands
- Full pytest: 1870 passed, 2 skipped, 4 failed: all in the set that fails on clean `main` on Windows
  (`[WinError 5]` on atomic replace; see T-001 test report).
- `CI=true npx vitest run`: 154 files, 1037 tests passed; `npx tsc --noEmit` clean.

## Live check (backend from this worktree on :8010, Yahoo blocked with `HTTPS_PROXY=http://127.0.0.1:9`)
- `POST /api/screener/run {"universe":"broad_market_stocks","force_refresh":true}` → log: bulk of 12 empty →
  `Market data circuit yfinance opened after 3 consecutive failures` 4 s later; no further Yahoo calls.
  Response: `data_freshness: "stale"`, each candidate `data_status: "stale"`, warning "Market data provider
  paused after repeated failures…", market health warnings `circuit_open`, `stale_cache_fallback`. Data came
  only from the existing cache, labelled stale; nothing invented.
- `GET /api/datasources` → yfinance `circuit: {state: open, open_until, last_error, last_success_at: null}`.
- Data Sources page: Yahoo Finance card shows "Paused after repeated failures · retry after …",
  "Error: empty result for 12 tickers", "No successful request since the server started".
- `GET /api/datasources/events` lists "circuit open after 3 consecutive failures; calls paused for 60s".
