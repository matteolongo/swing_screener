# T-004b — implementation
- `web-ui/src/features/config/api.ts`: `fetchConfig()` (`GET /api/config`).
- `web-ui/src/features/config/hooks.ts`: `useAccountCurrency()` (query key `config`, 5-min stale time).
- `StrategyCapitalRiskSummary.tsx`, `PortfolioRiskSummary.tsx`: format with the account currency.
- `web-ui/src/pages/NotFound.tsx` (new) + `App.tsx` `*` route; `notFound.*` messages.
- Tests: `NotFound.test.tsx` (new); `StrategyCapitalRiskSummary.test.tsx` now renders with providers, expects the
  configured currency (EUR default) and has a USD-override case; `PortfolioRiskSummary.test.tsx` checks `€1,050.00`.
