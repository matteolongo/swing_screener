# DESIGN.md — UX/UI direction for the swing-trading screener

Every agent touching UI reads this first. The bar: work a top-tier product designer
would ship without apology. When in doubt, remove rather than add.

## North star
A trader opens the app and, within 5 seconds, knows which few setups deserve attention
today and why. Everything on screen either serves that or gets out of the way.

## Principles
1. **One primary job per screen.** Results list, setup detail, watchlist. If a screen
   does two jobs, split it or demote one.
2. **Data first, chrome last.** Numbers and charts get the space; borders, panels,
   labels and decoration are the minimum needed to read them.
3. **Progressive disclosure.** Show the 4–6 columns that decide; the rest is one
   click away (detail view, expandable row, column picker).
4. **Every number explains itself.** Unit, timeframe and as-of time are always visible
   or one hover away. No bare "1.8" — "R:R 1.8".
5. **Honest state.** Loading, stale, partial and failed data look different from fresh
   data. Never show old prices as if current. Show source + last update time.
6. **Say why.** Each result shows the rule(s) it matched ("Breakout above 20d high,
   volume 2.1× avg"), not just that it matched.
7. **Fast feels trustworthy.** Interactions respond in < 100 ms; sorting and filtering
   never reload the page; long scans show progress and stay cancellable.
8. **Keyboard-first for power users.** j/k to move, Enter to open, / to search,
   Esc to close. Mouse works everywhere too.
9. **Calm defaults.** Sensible preset filters out of the box; no setup screen before
   the first useful result.

## Information architecture
- **Results** (home): ranked list of today's setups, presets as tabs or a single
  picker (e.g. Breakouts, Pullbacks, Mean reversion), last-scan time, one Rescan action.
- **Setup detail**: price chart with entry, stop and target drawn on it; matched rules;
  key levels; R:R; liquidity (avg volume, spread); earnings date warning; add to watchlist.
- **Watchlist**: what you're tracking, status since added (triggered / invalidated / waiting).
- **Settings**: data source, universe, risk defaults. Nothing else lives here.

## Visual system
- **Grid:** 8 pt spacing scale (4, 8, 16, 24, 32, 48). No arbitrary values.
- **Type:** one family, max 4 sizes (e.g. 12 / 14 / 16 / 22), two weights.
  **Tabular (monospaced) numerals** in every table and price.
- **Color carries meaning only:** green/red for direction, amber for warnings,
  one accent for the primary action. Never color as decoration. Never color alone —
  pair with sign, arrow or label (color-blind safe).
- **Contrast:** WCAG AA minimum (4.5:1 text). Works in light and dark mode.
- **Density:** comfortable default, compact option for big screens.
- **Motion:** only to show cause and effect (row expands, panel slides), ≤ 200 ms,
  respects reduced-motion.

## Component rules
- **Tables:** sticky header; numbers right-aligned, text left; sortable columns with a
  visible sort indicator; row hover reveals row actions; no zebra + borders together.
- **Charts:** minimal gridlines, no 3D, no gradients; levels labeled on the chart, not in
  a legend; timeframe switch next to the chart.
- **Empty states:** say what happened and the next action ("No breakouts today —
  try Pullbacks or widen the volume filter").
- **Errors:** what failed, what still works, what to do. No stack traces in the UI.
- **Loading:** skeletons shaped like the content, not spinners over blank pages.
- **Copy:** plain words, sentence case, no unexplained jargon (tooltip on first use).

## How agents do UX work
- A UX task states: the user problem, evidence (screenshot, step count, confusing
  label), and a measurable success criterion (fewer clicks, fewer steps, time to
  answer, an element removed).
- **One screen per task.** No full redesigns in one pass.
- Engineer attaches before/after screenshots (`tasks/<id>/before.png`, `after.png`) when the
  station has a browser or screenshot tool; otherwise describes the change precisely.
- Tester checks: 1280 px and 1920 px widths, light and dark mode, keyboard-only path,
  empty / loading / error states of the changed screen.
- Reviewer rejects (`VERDICT: revise`) any UI change that breaks a principle above
  without saying why in review.md.

## Quality checklist (Reviewer, for any UI change)
- [ ] The screen's primary job is clearer than before, not just different
- [ ] Nothing added that could have been left out
- [ ] Numbers have units, timeframe, as-of time
- [ ] Stale / loading / error states are distinct
- [ ] Spacing on the 8 pt scale; ≤ 4 type sizes; tabular numerals
- [ ] Color never the only signal; AA contrast in both modes
- [ ] Keyboard path works
- [ ] Copy is plain, sentence case, no unexplained jargon

## Anti-patterns (never)
Dashboards of equal-weight cards · color-coded everything · modal on top of modal ·
settings needed before first use · tooltips hiding essential info · "Advanced" tabs as
a dumping ground · decorative icons next to every label · animated numbers.
