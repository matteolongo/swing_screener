# T-004d — Keyboard shortcuts on Today (spec)

## Evidence
DESIGN.md principle 8 (j/k move, / search, Esc close). Live walkthrough 2026-12-10: only `ActionMenu` and
`ModalShell` handle keys; the Today action list already has j/k for its focused rows; the candidate queue (the
main results list) has none, and there is no `/` or Esc on the page.

## Scope (Today, the results screen)
- Candidate queue: j/k (and arrows) from a focused row move focus and selection to the neighbouring row, without
  pulling focus into the detail panel (same pattern as the action list, so j pressed elsewhere does nothing —
  an existing test requires that).
- `/` focuses the candidate search box; Esc closes the detail panel.
- Both ignored while typing (Esc keeps clearing the search box), with modifiers, and while a modal is open.
- Visible hint on desktop: "Keyboard: j/k move · / search · Esc closes details".

## Out of scope
Scan & universes table and Trading book tables (follow-up if wanted; they use other row components).

## Acceptance criteria
1. j/k from a focused queue row move selection and focus; j from outside a row does nothing (vitest).
2. `/` focuses the search box; typing j there types (vitest).
3. Esc closes the detail panel (vitest, Today).
4. Live check of 1–3.

## Risk
Low.
