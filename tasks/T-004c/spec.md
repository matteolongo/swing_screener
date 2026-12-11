# T-004c — Compact banner, uniform widths, shell while loading (spec)

## Evidence (live walkthrough 2026-12-10)
- The top banner (`WorkspaceIntro`) takes ~20% of the height on every page (measured 154 px of 800 at 1280×800).
- Page widths vary: Today/Book/Data Sources/Universes 1440 px, Strategy 1024 px, Calendar 896 px; centered, so the
  content's left edge moves between pages.
- Lazy routes replace the whole app (sidebar and header) with a blank "Loading page..." (Suspense outside the shell).

## Scope
- `WorkspaceIntro`: smaller padding and title (22–24 px, one weight less), description one line on desktop.
- Strategy and Calendar use the same 1440 px container as the other pages.
- Suspense moves inside `MainLayout` around `<Outlet/>`, with a page-shaped skeleton (DESIGN.md: skeletons, not
  blank pages); `motion-safe` pulse only.

## Acceptance criteria
1. Lazy routes render inside the app shell while loading (vitest: navigation visible + skeleton status).
2. Banner height at 1280×800 drops from 154 px to ≈100 px (live measurement).
3. Today, Book, Calendar, Strategy, Data Sources share the same content left edge at 1280 px (live measurement).

## Risk
Low (layout only).
