# T-004b — 404 page and one account currency (spec)

## Goal
- Unknown URLs show a 404 page instead of silently redirecting to `/today` (BACKLOG T-004 criterion 2).
- Account money amounts use the configured account currency on Trading book, the header Risk policy bar and
  Strategy (criterion 3). Live finding: Trading book `€5,000.00`, Risk bar and Strategy `$5,000.00`.

## Cause
`PortfolioRiskSummary` hard-coded `'EUR'`; `StrategyCapitalRiskSummary` (header + Strategy) used
`formatCurrency`'s default `'USD'`. The real setting is `risk.account_currency` in `GET /api/config` (default EUR).

## Scope
`useAccountCurrency()` hook (active config, falls back to the backend default EUR until loaded) used by both
summaries. `NotFound` page for `*` with the requested path and a link to Daily review.

## Out of scope
Per-instrument prices (Book entry/exit prices are in the quote currency and stay as they are).

## Acceptance criteria
1. Unknown URL renders "Page not found" with the path and a link to `/today` (vitest + live).
2. Header Risk bar, Strategy summary and Trading book summary format amounts in the configured currency
   (vitest with EUR default and a USD override; live).

## Risk
Low (display only).
