# T-004c — implementation
- `web-ui/src/components/layout/WorkspaceIntro.tsx`: `px-4 py-3 sm:px-6`, `rounded-xl`, title `text-2xl font-semibold`,
  description `text-sm max-w-2xl`, items centered.
- `web-ui/src/pages/Calendar.tsx`, `Strategy.tsx`: container `max-w-[1440px]`.
- `web-ui/src/components/layout/MainLayout.tsx`: `PageSkeleton` + `<Suspense>` around `<Outlet/>`.
- `web-ui/src/App.tsx`: the outer Suspense with "Loading page..." removed (all lazy pages are under MainLayout).
- `common.loadingPage` message. Test: `MainLayout.test.tsx` (new).
