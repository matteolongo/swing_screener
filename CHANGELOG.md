# Changelog

All notable changes to Swing Screener are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and releases follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Reopening Today resumes the scan job a previous page launched instead of starting a
  new one (T-009).
- Tag every API response with `X-Request-ID` and stamp log lines with it; the
  generic 500 body now includes `request_id`.
- Log committed order and position mutations on the `swing_screener.audit`
  logger, and log authentication, role, CSRF and rate-limit rejections.

### Fixed

- Worker threads (earnings, ticker info, calendar, data-source probes) keep the request
  id in their logs; `/health` no longer logs alembic INFO lines; a database not at
  head says to run `alembic upgrade head` (T-009).
- Log background screener, backtest and pool-enrichment job failures with
  their traceback instead of only storing the message on the job.
- Intelligence endpoints log unexpected failures and return a reference id
  instead of the raw exception text.
- `validation_failures_total` now counts request validation failures; the six
  `intelligence_*` fields that were never written are removed from `/metrics`
  and `/health`.
- `/` and `/api` report the application version instead of a stale `3.0.0`.
- In-process test migrations no longer disable existing loggers.
- A position with no resolvable price is labelled `price_source="entry"` and
  shows a "no price" badge instead of reading as flat; closed positions are
  `recorded`, and position metrics no longer call a fallback price `live`.
- Portfolio responses report `fx_rate_status`. A failed EURUSD fetch is no
  longer cached as 1.0, hides FX-adjusted R and shows a warning on the
  portfolio table.
- The daily review reports `section_errors` when pending orders, the watchlist
  or the strategy manage rules fail to load, and Today shows which parts were
  not checked instead of "No items for today".
- Intelligence "today" (analysis cache, chat, evidence cache) uses the US
  market date instead of the UTC date, so a post-close analysis no longer
  disappears at 00:00 UTC and gets regenerated.
- Requests served from the intelligence cache no longer write a truncated
  trace that hid the producing run; the persist step reports history and
  metrics write failures; the metrics log is written under a file lock.
- The analysis stepper no longer implies per-step progress mid-run, and the
  trace panel shows the cached analysis's own run instead of an older attempt.
- The Data Sources page shows why a probe is down and when it ran, and the
  fallback feed shows when each fallback happened. Probe results carry
  `checked_at`, and credential query parameters are redacted from probe
  errors.
- USD screening sessions skip regular NYSE holidays, so a holiday no longer
  becomes the as-of date with every candidate marked stale. A malformed
  `asof_date` is rejected with 422 instead of being treated as a final close.
- Default mixed-market scans mark candidates stale when their market has a newer
  completed session than the shared scan date, preventing outdated European bars
  from receiving entry approval tokens on US holidays. Date validation also
  rejects ISO week dates and other non-`YYYY-MM-DD` forms before screening starts.
- Background job records follow `SWING_SCREENER_DATA_DIR` instead of the
  process working directory.
- `api/README.md` no longer lists five fundamentals routes that do not exist
  and now documents five routes that do.
- Earnings proximity reports `status`; a failed lookup is shown as unknown
  instead of "no earnings" and is retried instead of cached for the day.

### Removed

- Remove browser-local persistence mode and the stateless endpoints that only
  it called: `POST /api/portfolio/state/commands`,
  `POST /api/portfolio/state/metrics` and `POST /api/daily-review/compute`.
  Portfolio, order, strategy and watchlist state are server-owned. The
  `VITE_PERSISTENCE_MODE` and `VITE_ENABLE_LOCAL_PERSISTENCE` build variables
  no longer have any effect.
- Drop unused `langchain-core`, `langchain-openai` and `langgraph`
  dependencies and the `llm` extra; `ta-lib` moves to the `dev` extra because
  only tests use it.
- Remove MCP configuration leftovers (`config/mcp.yaml` store), the unused
  `data_provider_roadmap` defaults block and the `web-app/` placeholder.
- Remove the one-time JSON→SQL portfolio import, the JSON→YAML config
  migration that ran at every startup, `scripts/migrate_json_to_sqlite.py`,
  `scripts/migrate_json_config_to_yaml.py`, the `positions_file`/`orders_file`
  config keys and the JSON state-file checks in `/health`. Alembic revision
  `20261112_0004` drops `legacy_imports`/`legacy_import_lock` and moves the
  portfolio write lock and `asof` dates to `portfolio_state`. A database that
  never completed the JSON import must finish it on an earlier release first.

- Move `alpaca-py` to an optional `alpaca` extra (also in `dev`). Deployments
  with `SWING_SCREENER_PROVIDER=alpaca` must install `.[alpaca]`; without it
  the Data Sources probe reports Alpaca as not installed.
- Drop `react-hook-form`, `@hookform/resolvers` and `zod` from the web UI. The
  order review form, their only user, validates with a plain function and keeps
  the same field errors.

### Fixed

- Run portfolio and universe endpoints in the thread pool instead of on the
  event loop, so a slow market-data or DeGiro call no longer blocks every other
  request on a single-worker deployment.
- Measure portfolio summary heat against the active strategy's account size
  and mode, the same account that order approval checks. Before, the summary
  used app config unless it still held the default value.
- Group Swiss (`.SW`) tickers as `CH` in portfolio summary concentration
  instead of `US`, using the same country map as order approval.
- Convert open and closed positions quoted outside EUR/USD (SEK, GBP, CHF and
  others) with their persisted FX rate in the portfolio summary instead of
  adding raw quote-currency amounts to account totals.
- Stop the fundamentals snapshot endpoint from failing with a 500 when a
  provider returns a NaN or infinite metric (seen on `SAN.MC`). Non-finite
  metrics now count as missing, so the affected pillar reads `unavailable`;
  snapshots cached with NaN are cleaned on read; and validation-error
  responses no longer echo raw inputs that JSON cannot encode.
- Use the US market date (America/New_York) wherever the app needs "today":
  order and ledger dates, days open, stop and snapshot freshness, review
  dates, calendar windows and provider lookbacks. A post-close review after
  UTC midnight no longer lands on the next calendar day. Timestamps that used
  `utcnow()` or a naive `now()` are now explicit UTC with the same format.
- Stop calling API routes the backend no longer serves. Symbol Overview no
  longer requests `/api/catalysts/*` and reports catalysts as an unavailable
  dependency on every symbol. Pending orders no longer show a permanently
  disabled "Fill via DeGiro" action backed by removed DeGiro status,
  order-history and fill routes. A backend test now fails when a web UI API
  path has no matching route.
- Make the market-data badge open scan details with stale symbol/benchmark
  dates, an explanation of the requested session, and a refresh action.
- Finish Daily review scans reliably across navigation, initialize older saved
  runs, and apply the scan deadline to synchronous requests.
- Connect fundamentals and manual draft actions in symbol research. Preserve
  the parent dialog when closing nested research dialogs.
- Show Calendar source failures and retry controls, include current review
  candidates, and sanitize provider error logging.
- Label saved screener data and quote-only probes accurately, clarify the next
  scan destination, and format volume-zone prices and labels consistently.

- Keep keyboard focus on the active portfolio row, show rejected stop updates
  and incomplete reviews, and retain portfolio selections when a scan changes.
- Separate scan progress from portfolio refresh and share one review request
  between holdings and watchlist attention.
- Show price history failures with a retry, retain cached provider history,
  display prices with unknown currencies, and keep Book filters usable on
  narrow screens and during loads.

### Changed

- Rebuild the web workspace around Daily review. Surface scan quality and
  portfolio risk first, separate portfolio attention from ranked candidates,
  and open symbol research in layers from the next decision to the underlying
  market data and evidence.

### Added

- Manual entry drafts save a proposed entry, stop, target, quantity, currency
  and notes while candidate warnings remain visible. Fresh signed review can
  promote the same draft; unapproved drafts cannot be submitted or filled.

### Fixed

- Restore Alpaca market-data requests with `alpaca-py` 0.45 by using the
  SDK's timeframe unit for multi-minute bars.
- Narrow layouts use an accessible navigation drawer, wrap capital/risk values
  and Book tabs, and keep wide tables scrolling within their panels.

- Today exposes partial scan coverage and provider/symbol warnings, separates
  candle dates from request completion, and labels cached results during failed
  refreshes. Loading, empty scans and empty filters have distinct recovery copy.
- Market-regime performance uses canonical shares-weighted R across all exit
  legs. Scratches and unknown-risk trades follow Journal semantics; unavailable
  benchmark data no longer appears as a successful empty result.
- Amsterdam universe membership tests now use the snapshot review date;
  runtime freshness rejection remains covered at its age-limit boundary.
- Book Details and reopened position forms now use the current position version.
  Stale edits fail without ledger changes, preserve typed input and require an
  explicit review of updated shares/stop before resubmission.
- Position exits now reconcile their linked local stop and target records in
  the same transaction: scale-outs resize full-position protection, final exits
  cancel remaining local protection, and a filled exit remains historical.
  Broker changes remain manual.
- Book Orders now exposes linked local stop/target records and their history.
  Successful position changes identify affected protection and the manual broker
  adjustment or cancellation still required.
- Today keeps refresh and Ready/All filters visible with a symbol open, removes
  the inactive panel overlap and keeps the no-setup toggle beside the search.
- Today now reruns its saved scan settings on entry/reload and explicit refresh,
  updating the queue, counts and selected scan candidate together. Refresh
  completion and errors are visible even when the daily market date is unchanged.
- Book exposes cancellation for unfilled orders and a cancelled-history filter,
  so an order can be marked as not filled without losing its record.
- Frontend review workflows now preserve local trading state and selected
  snapshots, show failed actions, support keyboard and modal-focus operation,
  and use correct ISO review weeks and active-locale calendar dates.
- Candidate review now exposes a forced data-refresh action, preserves original
  scan overrides, and keeps the selected chart, benchmark, and order draft in
  sync without replacing saved runs. Failed refreshes preserve the prior review.
- Held-position target R:R now uses the original 1R after a stop move.
- Screener waiting feedback no longer marks stages complete on a timer.
- Journal trade details now expand with a native keyboard button that announces
  its expanded state and keeps focus while toggling.
- Book row actions now open outside the table's clipped overflow, with named
  keyboard controls, popup dismissal and focus return. Screener and shared table
  rows preserve Enter/Space activation of their nested action buttons.
- Dialog keyboard focus now reaches native disclosures and skips controls inside
  closed or hidden content, while preserving Escape and opening-control focus.

- Cockpit order-review buttons open the signed-draft ticket, unpinned screener
  results remain available in Universes, and newer daily prices mark cached AI
  analysis outdated.

- Entry fills now create the position's linked stop order and stop updates
  replace it, so the order ledger and the position stay on the same stop in
  both local and persisted portfolios; broker execution stays manual.
- Weekend stop updates accept the latest completed session candle: a weekend
  command measures observation age back to Friday end-of-day, and backfilled
  local observations are stamped at the candle's session close instead of
  midnight.
- Older-window cache backfills no longer recertify head freshness: a download
  that does not reach the cached head preserves the file's modification time.
- Non-positive execution stops block only their sizing candidate instead of
  aborting the batch.
- Screener auto-reselect no longer hijacks held, watchlist, or ad-hoc
  workspace selections that are absent from the candidate list.
- Closed trades without a computable R stay visible in the journal with an
  unavailable R while performance aggregates still exclude them.
- Invalid executable geometry now blocks only the affected sizing candidate;
  recorded partial-close R remains stable after add-ons change blended entry.
- Strategy changes clear stale workspace drafts, portfolio symbol analysis passes
  computed candidates into order review, and tag-filtered journal metrics preserve
  missing values instead of falling back to portfolio-wide values.
- Browser-owned sell-order fills now close or reduce their linked position instead
  of entering the add-on path, and local stop updates obtain a timestamped candle
  observation before applying canonical validation.
- Final-close screens keep enforcing the selected session's post-close cache
  boundary when they run after midnight.
- Stateless daily-review stop evaluation now consumes the frozen position
  snapshot instead of the caller's raw input, so normalization or mutation of
  the request payload cannot change evaluation after the snapshot is created.

## [3.1.0] - 2026-09-15

### Added

- Workspace selections now preserve row, source, run, and candidate identity across
  Today, Last Run, watchlist, and portfolio navigation; ad-hoc symbol analysis no
  longer rewrites reporting runs.

- Canonical portfolio analytics now serve persisted and browser-supplied
  snapshots with initial-risk R performance, scratch treatment, streaks,
  partial-close-aware self-sufficient journal rows/aggregates, localized
  insight codes, backend metric display statuses, and configured heat/sample
  thresholds.

- Browser-owned portfolios can apply canonical order and position lifecycle
  commands through a stateless API, with signed backend approval, isolated
  snapshot updates, and optimistic revisions.
  Commands carry explicit business timestamps, fill identity, and stop-price
  observations so retries return stable state while signed approval expiry
  remains enforced against server time.

- Screener candidates now expose a discriminated backend-owned execution
  eligibility result and, only when allowed, a canonical order draft carrying
  the validated prices, shares, R:R, quote currency, and approval identity.

- The Today page now expands a selected symbol into a decision-first workspace
  with a context-preserving symbol rail, full-screen and mobile layouts,
  canonical fundamentals, explicit evidence and intelligence actions, and
  per-source provenance, freshness, progress, degraded-input, and failure
  reporting.

### Changed

- Today reporting rows now expose semantic sibling actions and list-scoped,
  stable keyboard navigation; remaining reporting labels are localized and
  obsolete selection/view-model state has been removed.

- Reporting boundaries now preserve every registered quote currency, explicit
  unknown currency, candidate provenance and setup-quality inputs, candle
  pressure, and per-position Daily Review evaluation failures. Portfolio
  analytics and strategy safety remain backend-owned in both persistence modes.

- Local-mode Daily Review now enriches and filters the browser watchlist using
  its supplied strategy, so near-trigger rows reflect local watch/unwatch changes.

- Order review now consumes the backend execution capability and canonical draft
  directly, so blocked, incomplete, or `SKIP` candidates cannot receive a
  browser-fabricated order ticket.

- Local browser portfolios now use the stateless trading API for lifecycle
  commands and canonical position/summary metrics. Failed or conflicting
  commands preserve browser state; successful responses are stored atomically,
  with retry receipts and cross-tab command locking. Local stop updates require
  an explicit current price observation.

- Daily Review candidate plan keys are now nullable end to end, preserving
  unavailable entry, stop, share, and R:R values as explicit `null` instead of
  executable-looking zeroes.

- Report configuration now has one canonical builder, and deterministic
  confidence weights plus named signal contributions are validated and loaded
  from YAML instead of source literals.

- Reporting, selection, sizing, and execution APIs now resolve omitted configs
  at call time and share one request-scoped execution config through reporting.

- Sector concentration warnings now deduplicate tickers, use every unique
  candidate as the denominator, include exact-threshold matches, and sort all
  qualifying named sectors deterministically.

- Screener monetary fields now distinguish quote- and account-currency amounts;
  ambiguous USD aliases are deprecated and return `null` for non-USD quotes.

- Position sizing now rejects non-finite or non-positive scalar inputs and uses
  the same cent-normalized entry and stop for share count, position value, and
  reported R-risk.

- Entry signals now use explicit inclusive history windows: breakouts compare
  the current close with exactly the prior lookback, and pullback moving
  averages include exactly their configured number of closes.

- OHLCV frames are now validated and normalized once at public ingestion
  boundaries, with deterministic ascending dates, last-row duplicate-date
  handling, and explicit errors for malformed columns or missing closes.

- Screener candidates now preserve technical, confidence-prefilter, and final
  priority ranks as separate fields with deterministic ticker tie-breakers;
  legacy `rank` remains the technical-rank alias.

- Daily-review computation is now read-only; snapshot persistence uses an
  explicit atomic `POST /api/daily-review/snapshots` command, while stateless
  review screens suppress evaluation-cache and review-queue writes.

- Stateless daily reviews now use the request's position and order snapshot
  throughout pending-order and same-symbol screening instead of mixing it with
  persisted server state.

- Daily reviews now report per-position evaluation failures in a typed,
  sanitized `evaluation_errors` collection and count instead of misclassifying
  them as successful hold actions.

- Screener recommendations now fail closed when a symbol already has a pending
  entry order or when the order ledger cannot be read, and blocked candidates
  no longer receive entry approval tokens.

- Trade-plan output now keeps a stable nullable schema for populated, blocked,
  and empty results, preserving machine-readable planning block reasons.

- Screener sizing now takes account currency from application configuration and
  resolves direct or inverse FX pairs explicitly; missing conversion blocks an
  actionable cross-currency plan.

- Supported currency codes and their market-session boundaries now come from a
  single registry shared by ticker inference, screening windows, and API validation.

- The symbol workspace header now exposes symbol context, screener close status,
  aggregate source health, and a non-intelligence bulk refresh; candle-provider
  failures are retryable errors rather than empty successful histories.

- Portfolio position/order workspace freshness is now derived by the API from
  persisted ledger dates and the YAML-backed staleness policy, rather than from
  browser cache timing.

- Expanded Today, Last Run, and Watchlist views now render a compact symbol rail
  from their existing mounted data owner, preserving tab and filter state when
  the full panel is restored.

- Symbol analysis now follows an answer, evidence, trust, and detail hierarchy
  across Overview, Fundamentals, News & Intelligence, actions, and Volume
  Zones while preserving the existing Backtest workflow.

### Fixed

- Today now composes independently loaded positions, pinned opportunities, backend-filtered watchlist near-trigger rows, and portfolio review rows without hiding available work behind a failed refresh; order lifecycle transitions invalidate the cached Daily Review.

- `SKIP` execution guidance now always produces a non-actionable recommendation
  with no approval token or order draft, while token-gated pending `BUY_LIMIT`
  pullbacks retain their explicit `pending_pullback` review exception.

- Current-date final-close screens now reject market-data caches written before
  the latest active-market close and retain stale fallback provenance.
- Evaluation-cache hits now require matching candle, market-phase, strategy,
  sector-input, and schema provenance; legacy unversioned entries miss safely.
- Trade-thesis enrichment now preserves independently sourced structural and
  manual targets instead of replacing them with the desired R-multiple target.
  The thesis only receives a validated RR from such a target; missing, invalid,
  or unvalidated targets no longer borrow the advisory `desired_target` RR.
- Waiting pullbacks with a pending `BUY_LIMIT` approval token can now enter
  manual order review without being labeled `ready`; `ready` remains reserved
  for an observed entry-trigger pass.
- The symbol workspace now distinguishes normal absence of today's analysis or
  saved evidence from provider failures, preserves cached-evidence freshness
  from the server, and explains when a newly fetched fundamentals snapshot
  contains an older reporting period.
- Screener candidates now use one gate-derived workflow status and concrete next
  action across Last Run, Today, Universe discovery, symbol details, and order
  review. Discovery rows retain their exact recommendation, malformed workflow
  pairs fail closed, and same-symbol add-ons recheck minimum R:R against the
  current live stop before remaining eligible for review.
- Applied universe refreshes now persist review metadata when index membership is
  unchanged, preventing verified snapshots from expiring immediately afterward.
- Volume Zones now preserves available candle or analysis content during partial
  failures, rejects mismatched response and parameter identities, reports each
  source's provenance without conflating candle and fetch times, and offers
  source-specific retries.
- Workspace refresh and intelligence activity now keeps a bounded request-ID
  history, records late selection callbacks as discarded, and announces each
  new failure once while retaining status history for review.
- Evidence refreshes now use UTC cache dates and atomic writes, preserve usable
  cached items through provider failures, and reject future-dated cache entries
  as stale.

## [3.0.0] - 2026-07-21

### Added

- Deterministic intelligence decision gates and a pinned `Today` screener source.
- Provider-neutral OIDC authentication, signed sessions, role enforcement, CSRF
  protection, rate-limit policies, and an authenticated web bootstrap.
- Server-authoritative order approval that recomputes risk, currency, FX,
  strategy, fee, cash, exposure, and portfolio constraints.
- SQLAlchemy-backed transactional orders and positions, Alembic migrations,
  idempotent request handling, and one-time legacy JSON import.

### Changed

- Position mutations retain idempotency keys across frontend retries.
- The legacy importer serializes concurrent startups and converts signed broker
  fee debits to canonical positive fee amounts without modifying source JSON.
- `postgres://` and `postgresql://` database URLs normalize to the psycopg
  SQLAlchemy dialect, and readiness checks cover database and frozen legacy
  state.

### Fixed

- Local Docker startup imports historical signed DeGiro exit fees safely.
- API, OpenAPI, Python package, and web package metadata consistently report
  `3.0.0`.

### Security

- Production authentication and configuration fail closed when signing, cookie,
  CORS, proxy, or authorization requirements are unsafe.
