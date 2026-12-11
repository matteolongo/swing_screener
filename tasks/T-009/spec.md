# T-009 — Integration fixes after merging T-001..T-008

- type: bug · risk: low (no signal, provider or user-data change)

## Goal
Exercise merged `main` end to end (full backend and frontend suites, live app with
isolated data) and fix what only shows up once T-001..T-008 run together.

## Evidence (integrated run, 2026-12-11)
1. A scan that finishes while no page polls it is lost: reopening Today launched a
   new 500-ticker scan (log: job `3ba40ca8…` completed 17:07:26, new
   `POST /api/screener/run` 17:07:35).
2. `earnings_proximity` logged `Finnhub earnings lookup unauthorized` with `req=-`:
   `ThreadPoolExecutor` workers do not inherit the request-id contextvar.
3. Every `/health` logged two `alembic.runtime.migration` INFO lines.
4. Starting on a fresh database logged only `exception=DatabaseSchemaError`, with
   no hint to run migrations.

## Acceptance criteria
1. Reopening Today after an unobserved completion issues no new `POST /api/screener/run`
   and shows that job's result (vitest + live).
2. Worker threads in earnings, ticker info, calendar and data-source probes log the
   request id of the request that started them (pytest).
3. `/health` logs one access line, no alembic lines.
4. A schema-not-at-head start logs the reason and `Run \`alembic upgrade head\``.

## Out of scope
Scan speed (market_data 125-143 s, signals 40 s for 500 tickers); symbol pool cap
of 500 (UNIVERSE-COVERAGE, high risk).
