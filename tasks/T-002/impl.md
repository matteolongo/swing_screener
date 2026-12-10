# T-002 — Implementation

## What changed
- `src/swing_screener/data/circuit_breaker.py` (new): `CircuitBreaker` (closed/open/half_open, threshold 3, exponential backoff 60 s → 15 min on failed probes,
  cool-down 60 s, one half-open probe, injectable clock, `on_open` hook, `snapshot()`), process registry
  `get_breaker` / `find_breaker` / `reset_breakers`.
- `yfinance_provider.py`:
  - `_download_batch` is the single gate: no request while open; exception or empty multi-ticker result =
    failure; non-empty = success; empty single-ticker = neutral, unless the whole bulk batch was already empty
    (`empty_is_failure=True` in the sequential fallback), or while half-open.
  - Sequential and retry loops stop when the breaker opens; the bulk→sequential and missing→retry paths are
    skipped while open.
  - Opening logs a warning and records a fallback event ("circuit open after 3 consecutive failures…").
  - `get_source_health()` → `failed`, `delay_policy=circuit_open`, warning `circuit_open`.
  - Empty-fetch error names the breaker and the retry time.
- `api/services/screener_service.py`: readable warning when market health carries `circuit_open`;
  stale-cache provenance no longer upgrades a `failed` status to `degraded`.
- `api/models/datasources.py`, `api/routers/datasources.py`: `circuit` block on each source with a breaker.
- UI: `features/datasources/types.ts` (type + transform), `SourceCard.tsx` (paused line with retry time, last
  error, last success), `messages.en.ts` (4 strings).
- `tests/conftest.py`: autouse fixture resets breakers between tests.

## How to run
```
PYTHONPATH="src;." .venv/Scripts/python.exe -m pytest -q tests/data/test_circuit_breaker.py
cd web-ui && CI=true npx vitest run && npx tsc --noEmit
```

## Note
Branched from `main` (T-001 not merged yet). Both PRs touch `yfinance_provider.py` in different methods;
expect a trivial or no conflict.
