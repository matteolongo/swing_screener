# T-007 — implementation
- `api/services/screener_service.py`: `present` = tickers with any non-NaN close; `_log_run_summary` uses
  `ctx.market_data_ticker_count` directly.
- `tests/test_screener_service.py`: expects 2 (was 3 with a comment documenting the bug) and the warning naming
  EMPTY and MISS.
