# T-002 — Per-provider circuit breaker for market data

Risk: **high** (data provider) — PR without auto-merge, NEEDS HUMAN MERGE.

## Goal
When Yahoo Finance is down or rate-limiting, a scan must stop hammering it (today: bulk call, then smaller
chunks, then up to 500 sequential single-ticker calls, each with a 10 s HTTP timeout) and must say clearly that
market data is unavailable/stale. Never substitute data.

## Evidence
- `src/swing_screener/data/providers/yfinance_provider.py` `_download_batch` swallows exceptions into an empty
  frame; `_download_sequential` / `_retry_missing_tickers` then call `yf.download` once per ticker, no state.
- `src/swing_screener/data/source_health.py` keeps only an in-memory ring of fallback events.
- yfinance `download(timeout=10)` is per HTTP request
  (https://ranaroussi.github.io/yfinance/reference/api/yfinance.download.html); yfinance usually reports an
  outage as an empty frame, not an exception.

## Design
- `swing_screener/data/circuit_breaker.py`: `CircuitBreaker` (closed → open after N=3 consecutive failures →
  half-open after a 60 s cool-down → one probe call closes or re-opens it). Injectable clock. Process registry
  `get_breaker(name)`.
- yfinance: every `yf.download` passes through the breaker in `_download_raw`. Failure = exception, or an empty
  result for a multi-ticker batch. Success = non-empty result. An empty single-ticker result is neutral
  (delisted symbol) except while half-open, where it counts as a failure.
  The per-request timeout stays yfinance's 10 s default (not changed here, to avoid touching `_download_raw`, which T-001 also edits); the breaker bounds the number of calls instead.
- While open: no network call; sequential/retry loops stop; existing stale-cache fallback (already labelled
  `stale_cache_fallback`) still applies; with nothing cached the fetch raises an error naming the breaker.
- Surfacing: `get_source_health()` → status `failed`, warning `circuit_open`; the screener adds a readable
  warning; `GET /api/datasources` carries a `circuit` block (state, open_until, last_success_at, last_error),
  and the Data Sources card shows "Paused after repeated failures" with retry time and last success.
  Opening the breaker records a fallback event (visible in the events list).

## Out of scope
Breakers for fundamentals/calendar/intelligence providers; Alpaca; the manual probe ("Test") bypasses the
breaker by design (it is the user's explicit check).

## Acceptance criteria
See BACKLOG.md T-002 (1–3).
