# T-004d — implementation
- `web-ui/src/hooks/usePageShortcuts.ts` (new): document-level `/` and Esc, skipped while typing, with modifiers
  or with an open `aria-modal` dialog.
- `CandidateQueue.tsx`: row buttons get `data-queue-ticker`; container `onKeyDown` handles j/k/arrows from a row;
  `onSelectTicker(ticker, focusInspector?)` so keyboard moves keep focus in the queue; `/` focuses the search input.
- `Today.tsx`: Esc → `clearSelectedTicker` while a panel is open; keyboard hint (reuses the unused
  `todayPage.keyboard.hint` key, reworded).
- Tests: `usePageShortcuts.test.tsx` (new), `CandidateQueue.test.tsx` (+1), `Today.test.tsx` (+1 Esc).
