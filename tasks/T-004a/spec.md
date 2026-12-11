# T-004a — Honest scan state (spec)

## Goal
While a scan runs, the UI shows the step the server is actually on, lets the user cancel it, and no screen
offers a second "Run" (BACKLOG T-004 criterion 1; live finding: "progress is not available yet", Run enabled
on Scan & universes while the Today refresh was running).

## Scope
- Backend: screener jobs expose `phase` (the T-003 phases) and can be cancelled
  (`POST /api/screener/run/{job_id}/cancel`, status `cancelled`). Cancellation is cooperative: the job stops at the
  next phase or 100-ticker download chunk. `POST /api/screener/run?mode=async` lets the UI ask for a job even
  when the server default is sync.
- Frontend: one app-wide scan-activity store. Every `runScreener` call registers itself, publishes the reported
  phase, and exposes `cancel`. The running panel marks only the server-reported step ("Step n of 5, as reported
  by the server"), never advancing on a timer. Run buttons (Today, Scan & universes, screener inbox) are disabled
  while any scan is active; Today and the running panel show "Cancel scan".

## Out of scope
Multi-worker cancellation (the cancel flag is in-process, like the job store's memory). A per-ticker progress bar.

## Acceptance criteria
1. Run Screener is disabled while any scan is active (vitest).
2. The panel highlights only the server-reported step; Cancel calls the cancel action (vitest).
3. Cancel stops polling and POSTs the cancel endpoint (vitest); the backend job ends `cancelled` without
   running later phases (pytest).
4. Live: phase visible during a real scan; cancel ends the job.

## Risk
Low: no change to screening results, signals or data. Adds an endpoint and an optional query parameter.
