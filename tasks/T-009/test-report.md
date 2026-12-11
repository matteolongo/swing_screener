# T-009 — test report (Windows 10, merged main + this branch)

| criterion | result | evidence |
|---|---|---|
| 1 resume after reload | PASS | vitest `api.test.ts` 4 new tests; live: scan `17d22675…` finished 17:14:25 with no page open, reopen at 17:14:32 → one `GET /api/screener/run/17d22675…`, no POST, Today shows "Request completed 05:14 PM" |
| 2 request id in workers | PASS | `tests/test_thread_pool_request_context.py` 2 passed (2 failed with the source change stashed) |
| 3 quiet /health | PASS | live log: 1 line per `/health`, 0 `alembic` lines |
| 4 migration hint | PASS (code review) | message is the constant `DatabaseSchemaError` text + hint |

Suites on merged main before this change: pytest 1884 passed (`-m "not integration"`,
`--basetemp` in a writable folder), vitest 1052 passed, `tsc` and eslint clean.
Also verified live on merged main: reload during a scan joins the active job;
"Test all" during a scan → 0 `dictionary changed size` errors; scan summary
`499 requested, 494 received, 5 missing`.
