# T-005 — implementation
- `api/services/run_jobs.py`: `_replace_with_retry(src, dst, attempts=20, delay=0.01)`; `_write_job_to_disk` uses it.
- `tests/api/test_run_jobs_replace.py` (new, 3 tests).
- `tests/test_file_lock.py`: the slow writer writes through the `portalocker.Lock` handle.
