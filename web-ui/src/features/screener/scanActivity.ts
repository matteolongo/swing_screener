import { create } from 'zustand';

/** Backend phase names reported by a screener job, in run order. */
export const SCAN_PHASES = ['universe', 'market_data', 'signals', 'candidates', 'enrich_rank'] as const;

interface ScanActivityState {
  activeRuns: number;
  phase: string | null;
  cancel: (() => void) | null;
}

/** Screener runs in flight anywhere in the app (Today refresh, Screener page). */
export const useScanActivity = create<ScanActivityState>(() => ({
  activeRuns: 0,
  phase: null,
  cancel: null,
}));

export function beginScan(cancel: () => void): () => void {
  useScanActivity.setState((s) => ({ activeRuns: s.activeRuns + 1, phase: null, cancel }));
  return () =>
    useScanActivity.setState((s) => {
      const activeRuns = Math.max(s.activeRuns - 1, 0);
      return activeRuns === 0 ? { activeRuns, phase: null, cancel: null } : { activeRuns };
    });
}

export function reportScanPhase(phase: string | null | undefined): void {
  if (phase) useScanActivity.setState({ phase });
}
