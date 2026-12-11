# T-004a — implementation

- `api/services/run_jobs.py`: `RunJob.phase`; `JobCancelled`; `report_job_phase(phase=None)` uses a contextvar set
  by `_run_job` to record the phase (persisted, since screener job reads are disk-first) and raise `JobCancelled`
  when requested; `RunManager.cancel_job`; statuses gain `cancelled` (terminal, so the T-001 dedup starts a fresh
  run afterwards).
- `api/services/screener_service.py`: `_timed_phase` reports each phase; the chunked OHLCV fetch checks for
  cancellation per chunk; `JobCancelled` passes through `run_screener` (summary `outcome=cancelled`);
  `cancel_run`; status response carries `phase`.
- `api/routers/screener.py`: `mode` query parameter; cancel endpoint. `api/models/screener.py`: `cancelled`, `phase`.
- `web-ui/src/features/screener/scanActivity.ts` (new zustand store); `api.ts` registers each run, polls the
  phase, cancels (abort + cancel POST), and stops polling once aborted (a cancel before the launch response used
  to keep polling: found by the new test).
- `ScreenerInboxPanel.tsx` (running panel + Run disabled), `Universes.tsx`, `Today.tsx` (Cancel next to Refresh).

Production code: ≈ +184 / −29.
