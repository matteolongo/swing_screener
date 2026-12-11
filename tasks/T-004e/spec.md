# T-004e — Data Sources role labels and one request per endpoint (spec)

## Evidence (live, full page loads, 2026-12-11)
- Data Sources lists Yahoo Finance, Alpaca and Polygon all as "primary"; only one is the screener's provider
  (`SWING_SCREENER_PROVIDER`, default yfinance).
- Every screen load fetched `/api/portfolio/orders/local` and `/api/portfolio/positions` twice: once unfiltered by
  `MainLayout` (onboarding check: "does a new user have any orders or positions?") and once filtered by the page.
  The layout's check returns early unless onboarding status is `new`, yet always fetched.
- `/api/auth/session` twice at the same millisecond: React StrictMode double effect, development only.
  (`/api/portfolio/summary` was already 1× after #500.)

## Scope
- Inventory adds `in_use` for market-data sources (true for the configured provider, false for the others;
  null for other domains or an invalid provider setting). SourceCard shows "In use" / "Alternative · not
  selected" instead of the repeated "primary".
- `MainLayout` enables its two onboarding queries only when onboarding status is `new` and not on /onboarding.

## Acceptance criteria
1. Only the selected market-data provider is labelled in use (pytest + vitest + live).
2. With onboarding dismissed, the layout issues no orders/positions requests (vitest); live: each `/api/*`
   endpoint once per full load of Today (except the dev-only StrictMode `auth/session`).

## Risk
Low: diagnostic metadata and request gating; no market data, signals or results change.
