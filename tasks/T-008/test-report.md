# T-008 — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. Failing test, isolated | PASS | `tests/settings/test_io.py` run 10× in separate processes: 10/10 "3 passed" (before: 3/3 failed) |
| 2. New tests | PASS | `test_cached_yaml_file_sees_rewrites_that_share_an_mtime`, `test_cached_yaml_file_serves_cache_when_unchanged` |
| 3. Red on old code; full suite | PASS | old `io.py`: 2 failed, 1 passed. Full pytest on Windows: **1892 passed, 2 skipped, 0 failed** |
| Live | PASS | uvicorn with isolated data and `SWING_SCREENER_CONFIG_DIR` = copy of `config/`: 30× (`PUT /api/config`, another process rewrites `user.yaml` immediately, `GET /api/config`). Stale reads: old code **11/30**, fix **0/30** |

Measurement: 200 back-to-back `dump_yaml_file` pairs → same `st_mtime_ns` 109/200; same `(mtime_ns, size, ino)` 0/200.
