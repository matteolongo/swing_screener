# T-004e — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. Role labels | PASS | pytest `test_inventory_marks_only_the_selected_market_data_provider_in_use`, `..._invalid_provider_setting`; vitest SourceCard; live: Yahoo Finance "In use", Alpaca and Polygon.io "Alternative · not selected"; fundamentals keep primary/fallback/enrichment |
| 2. One request per endpoint | PASS | vitest MainLayout gating; live full load of /today: before `orders/local` ×2, `positions` ×2; after each ×1 (`?status=pending`, `?status=open`). `auth/session` ×2 remains: StrictMode dev-only |

pytest datasources + breaker: 14 passed. vitest: 157 files, 1052 tests passed; `tsc --noEmit` clean.
