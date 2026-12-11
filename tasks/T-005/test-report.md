# T-005 — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. Windows failures gone | PASS | full `pytest tests` on Windows 10: **1890 passed, 2 skipped, 0 failed** (before: 6 failed, incl. the 5 WinError cases) |
| 2. Retry unit tests | PASS | `tests/api/test_run_jobs_replace.py` 3 passed. Repro without retry: 135 of 199 plain replaces raise PermissionError with one reader thread |
| 3. Live | PASS | isolated data dir, uvicorn :8010, async scan (AAPL, MSFT, SAP.DE, ASML.AS) polled by 4 threads: 331 status reads, phases market_data → signals → candidates → enrich_rank seen, job `completed`, 0 "Failed to persist" lines in the server log |

The `test_io` cached-yaml flake seen earlier did not recur in this run.
