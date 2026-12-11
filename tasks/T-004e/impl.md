# T-004e — implementation
- `api/models/datasources.py`: `in_use: Optional[bool]`.
- `api/routers/datasources.py`: resolves `BrokerConfig.from_env().provider` once per inventory call (ValueError →
  no claim) and sets `in_use` on market_data descriptors.
- `web-ui/src/features/datasources/types.ts`: `inUse`; `SourceCard.tsx`: label; messages `roleInUse`,
  `roleAlternative`.
- `web-ui/src/features/portfolio/hooks.ts`: `useOrders`/`usePositions` accept `{ enabled }`;
  `MainLayout.tsx`: enabled only when the onboarding check can act.
- Tests: `tests/api/test_datasources_router.py` (+2), `SourceCard.test.tsx` (+1), `MainLayout.test.tsx` (+1).
