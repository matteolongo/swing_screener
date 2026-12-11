# T-003 — Structured logging (spec)

## Goal
Make backend logs usable to follow one request or one scan end to end.

## Scope
1. uvicorn access/server logs use the app format: timestamp, level, logger, `req=<id>`.
2. The request id reaches log lines emitted inside async job threads (`run_jobs.py`, `contextvars.copy_context()`).
3. A screener run logs each phase with its duration and one INFO summary: tickers requested, received, missing,
   total duration, provider, source status and warnings (`circuit_open` appears here once T-002/#503 is merged),
   per-phase timings. The summary is logged on success and on failure (`outcome=ok|no_results|failed`).
4. No secrets: existing `httpx`/`yfinance` logger levels are unchanged.

## Out of scope
- BACKLOG criterion 4 (one request per endpoint per screen in the UI): frontend work, moved to T-004e (stacked later).
- The response counter `total_with_market_data` counts all-NaN columns as "with market data" (seen live with a
  bogus ticker). Not changed here; the log summary counts only tickers with at least one real close. Follow-up.

## Acceptance criteria
1. Access log lines include timestamp and `req=<id>` (test on logger config + formatter; live excerpt).
2. One line per phase with duration and a final summary with requested/received/missing and duration (caplog).
3. Lines logged inside an async job carry the launching request id (test; live excerpt).
4. Failed runs still log a summary with `outcome=failed` (caplog).

## Risk
Low: logging only, no change to responses, signals or data. PR opened without auto-merge; the user decides.

## Dependencies
Independent of #502/#503: touches `run_screener` and `_add_and_run`, which those PRs do not edit
(#502 edits `start_run_async`/`run_key` in the same file — textual merge expected to be clean).
