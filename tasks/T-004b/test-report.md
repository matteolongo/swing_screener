# T-004b — test report
| Criterion | Result | Evidence |
|---|---|---|
| 1. 404 page | PASS | `NotFound.test.tsx`; live `/screener-old-link` → "Page not found · There is no page at /screener-old-link… · Go to Daily review" (link `/today`), shell and sidebar still visible |
| 2. One account currency | PASS | `StrategyCapitalRiskSummary.test.tsx` (EUR + USD override), `PortfolioRiskSummary.test.tsx`; live (config EUR): header "Risk / trade €15.00", "Max position €1,000.00"; Strategy "€1,000.00 / €15.00"; Book "Equity €1,000.00 / Total Risk €0.00"; no `$` on Strategy |

vitest: 155 files, 1045 tests passed; `tsc --noEmit` clean.
