import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { screen, act, within, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '@/test/utils';
import { t } from '@/i18n/t';

import ScreenerInboxPanel, { currencyFilterToRequest, ScreenerRunningPanel } from './ScreenerInboxPanel';
import { useScreenerStore } from '@/stores/screenerStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { useScanActivity } from '@/features/screener/scanActivity';

describe('currencyFilterToRequest', () => {
  it('does not force currencies when the filter is all', () => {
    expect(currencyFilterToRequest('all')).toBeUndefined();
  });

  it('maps explicit filters to request currencies', () => {
    expect(currencyFilterToRequest('usd')).toEqual(['USD']);
    expect(currencyFilterToRequest('eur')).toEqual(['EUR']);
  });
});

describe('ScreenerRunningPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the first step text on initial render', () => {
    renderWithProviders(<ScreenerRunningPanel />);
    expect(screen.getByText(t('screener.running.steps.preparingUniverse'))).toBeInTheDocument();
  });

  it('shows all five step labels', () => {
    renderWithProviders(<ScreenerRunningPanel />);
    expect(screen.getByText(t('screener.running.steps.preparingUniverse'))).toBeInTheDocument();
    expect(screen.getByText(t('screener.running.steps.downloadingPrices'))).toBeInTheDocument();
    expect(screen.getByText(t('screener.running.steps.scoringSetups'))).toBeInTheDocument();
    expect(screen.getByText(t('screener.running.steps.applyingRisk'))).toBeInTheDocument();
    expect(screen.getByText(t('screener.running.steps.buildingPlans'))).toBeInTheDocument();
  });

  it('advances to the second step after 1500ms', () => {
    renderWithProviders(<ScreenerRunningPanel />);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText(t('screener.running.steps.downloadingPrices'))).toBeInTheDocument();
  });

  it('does not claim that elapsed time completed backend stages', () => {
    renderWithProviders(<ScreenerRunningPanel />);
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText(t('screener.running.steps.buildingPlans'))).toBeInTheDocument();
    for (const step of ['preparingUniverse', 'downloadingPrices', 'scoringSetups', 'applyingRisk', 'buildingPlans'] as const) {
      expect(screen.getByText(t(`screener.running.steps.${step}`))).not.toHaveClass('line-through');
    }
  });
});

describe('ScreenerRunningPanel with server progress', () => {
  afterEach(() => {
    useScanActivity.setState({ activeRuns: 0, phase: null, cancel: null });
  });

  it('marks only the step the server reports and cancels on click', () => {
    const cancel = vi.fn();
    useScanActivity.setState({ activeRuns: 1, phase: 'signals', cancel });
    renderWithProviders(<ScreenerRunningPanel />);

    expect(screen.getByText(t('screener.running.steps.scoringSetups')).closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(t('screener.running.steps.applyingRisk')).closest('li')).not.toHaveAttribute('aria-current');
    expect(screen.getByText(t('screener.running.stepOf', { current: 3, total: 5 }))).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: t('screener.running.cancel') }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('disables Run while another scan (e.g. the Today refresh) is active', async () => {
    useScanActivity.setState({ activeRuns: 1, phase: null, cancel: vi.fn() });
    renderWithProviders(<ScreenerInboxPanel />);

    expect(await screen.findByRole('button', { name: t('screener.controls.running') })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(t('screener.running.waiting'));
  });
});

describe('ScreenerInboxPanel', () => {
  beforeEach(() => {
    useWorkspaceStore.getState().clearSelectedTicker();
    useScreenerStore.setState({ lastResult: null });
  });

  afterEach(() => {
    useWorkspaceStore.getState().clearSelectedTicker();
    useScreenerStore.setState({ lastResult: null });
  });

  it('defaults to the collapsed beginner run summary instead of the full advanced filter form', async () => {
    renderWithProviders(<ScreenerInboxPanel />);

    expect(await screen.findByRole('button', { name: 'Advanced filters' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: t('screener.controls.actionFilter') })).not.toBeInTheDocument();
  });

  it('renders result rows without the form when compact', async () => {
    useWorkspaceStore.setState({ selectedTicker: 'NVDA' });
    useScreenerStore.setState({
      lastResult: {
        asofDate: '2026-07-29',
        totalScreened: 1,
        dataFreshness: 'final_close',
        candidates: [{
          ticker: 'NVDA',
          close: 120,
          recommendation: {
            workflowStatus: 'ready',
            nextStep: { code: 'review_order' },
          },
          decisionSummary: { action: 'BUY_NOW' },
        }],
      } as never,
    });

    const { rerender } = renderWithProviders(<ScreenerInboxPanel compact />);

    const rail = await screen.findByTestId('symbol-rail-list');
    expect(within(rail).getByText(t('recommendation.workflow.status.ready'))).toBeInTheDocument();
    expect(within(rail).getByText(t('recommendation.workflow.nextStep.review_order'))).toBeInTheDocument();
    expect(within(rail).queryByText('BUY_NOW')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /NVDA/i })).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByRole('button', { name: 'Advanced filters' })).not.toBeInTheDocument();

    const mountedFormToggle = await screen.findByRole('button', {
      name: 'Advanced filters',
      hidden: true,
    });
    expect(mountedFormToggle.closest('[hidden]')).toHaveClass('h-full', 'min-h-0');
    rerender(<ScreenerInboxPanel compact={false} />);
    expect(screen.getByRole('button', { name: 'Advanced filters' })).toBe(mountedFormToggle);
  });

  it('keeps a today_position selection absent from screener candidates', async () => {
    useWorkspaceStore.getState().setWorkspaceSelection({
      ticker: 'VALE',
      source: 'today_position',
      rowId: 'position:VALE',
    });
    useScreenerStore.setState({
      lastResult: {
        asofDate: '2026-07-29',
        totalScreened: 1,
        dataFreshness: 'final_close',
        candidates: [{
          ticker: 'AAPL',
          close: 200,
          recommendation: {
            workflowStatus: 'ready',
            nextStep: { code: 'review_order' },
          },
          decisionSummary: { action: 'BUY_NOW' },
        }],
      } as never,
    });

    renderWithProviders(<ScreenerInboxPanel />);

    await screen.findByText(/AAPL/i);
    expect(useWorkspaceStore.getState().selection?.ticker).toBe('VALE');
    expect(useWorkspaceStore.getState().selection?.source).toBe('today_position');
  });
});
