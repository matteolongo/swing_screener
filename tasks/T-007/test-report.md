# T-007 — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. Unit | PASS | `test_screener_service.py`: `total_with_market_data == 2` with an all-NaN EMPTY column; warning names EMPTY and MISS; summary `received=2 missing=2` unchanged. Screener suites: 125 passed |
| 2. Full pytest | PASS* | 1889 passed, 2 skipped, 1 failed: `tests/settings/test_io.py::test_cached_yaml_file_reloads_when_file_changes`, unrelated and pre-existing (no stack branch touches `settings/io.py`; mtime-only cache on Windows) → logged as T-008 |
| 3. Live | PASS | isolated data dir; async scan AAPL, MSFT, SAP.DE, ZZZQXNOTREAL: `total_screened=4`, `total_with_market_data=3` (T-003 run before the fix: 4), warning "1 ticker could not be downloaded … ZZZQXNOTREAL", log summary `received=3 missing=1` |
