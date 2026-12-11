# T-007 — `total_with_market_data` counts nonexistent tickers (spec)
## Evidence
T-003 live run (2026-12-10): tickers AAPL, MSFT, SAP.DE + a bogus symbol → `total_with_market_data=4`, while the new
summary log (which checks for real closes) said `received=3 missing=1`. The provider returns an all-NaN column for
an unknown symbol; `_fetch_market_data` counted any column present in `Close`. The "could not be downloaded"
warning was also silent for that symbol. The UI shows this count as "evaluated" in the result quality summary.
## Scope
A ticker counts as having market data only if its `Close` column has at least one non-NaN value; the same set drives
the "could not be downloaded" warning. The summary log reuses the count (its own recount removed).
## Out of scope
Signals, ranking, candidates (an all-NaN ticker already produced no candidate).
## Acceptance criteria
1. Unit: all-NaN ticker not counted, named in the warning (`test_screener_service`).
2. Full pytest green.
3. Live: bogus ticker → count 3 of 4, warning names it, matches the summary log.
## Risk
**High** (screening result metadata / data correctness) — NEEDS HUMAN MERGE.
