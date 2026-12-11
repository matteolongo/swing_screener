# T-003 — implementation

## Changes
- `api/main.py`: after `basicConfig`, clear the handlers of `uvicorn`, `uvicorn.error`, `uvicorn.access` and let
  them propagate to the root handler (which has `LOG_FORMAT` and `RequestIdLogFilter`). uvicorn configures its
  loggers before importing the app, so this runs after its dictConfig in both `uvicorn api.main:app` and
  `uvicorn.run(...)` (also with reload, where the worker configures logging then imports the app).
- `api/services/run_jobs.py`: `_add_and_run` starts the job thread with `partial(copy_context().run, target)`, so the
  request id (contextvar) is visible in the job. `partial` keeps the `Thread(target=, kwargs=, daemon=)` call shape
  that the test stubs in `tests/api/test_screener_run_manager.py` rely on.
- `api/services/screener_service.py`: `_timed_phase` context manager (INFO line per phase: universe, market_data,
  signals, candidates, enrich_rank) and `_log_run_summary`, called from a `finally` in `run_screener`.
  `received` counts requested tickers (benchmark excluded) with at least one non-NaN close.

Production code: +75 / −9 lines.

## Tests
- `tests/api/test_logging_context.py` (new): uvicorn loggers route to root and a formatted access record has
  timestamp + `[req=<id>]`; a background job sees the launching request id and the caller's context is untouched.
- `tests/test_screener_service.py`: the pipeline test asserts the 5 phase lines and the summary
  (`tickers_requested=4 received=2 missing=2`, with one all-NaN column); new test for `outcome=failed` on empty data.

## Run
```
PYTHONPATH="src;." .venv/Scripts/python.exe -m pytest tests/api/test_logging_context.py tests/test_screener_service.py
```
