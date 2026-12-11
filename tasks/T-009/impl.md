# T-009 — implementation
- `web-ui/src/features/screener/api.ts`: after a 202 launch, `runScreener` stores
  `{jobId, requestKey, launchedAt}` in localStorage; the next call with the same
  request within the 30-min polling budget polls that job instead of launching.
  A gone/failed job falls back to a new launch; the entry is cleared once the
  outcome is observed in the page.
- `api.test.ts`: 4 tests (resume, gone job relaunches, other request / expired entry
  ignored, entry kept during poll and cleared after).
- `copy_context().run` on every worker submit: `fundamentals/earnings_proximity.py`,
  `data/ticker_info.py`, `api/services/calendar_service.py` (3), `api/services/datasources_service.py`.
- `tests/test_thread_pool_request_context.py`: 2 tests (fail without the fix).
- `api/main.py`: `alembic.runtime.migration` logger at WARNING; `DatabaseSchemaError`
  at startup logs its (constant) message plus the migration hint.
