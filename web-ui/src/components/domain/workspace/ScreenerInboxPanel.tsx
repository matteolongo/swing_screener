import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import Badge from '@/components/common/Badge';
import Button from '@/components/common/Button';
import Card from '@/components/common/Card';
import ScreenerForm from '@/components/domain/screener/ScreenerForm';
import ScreenerCandidatesTable from '@/components/domain/screener/ScreenerCandidatesTable';
import { useConfigDefaultsQuery } from '@/features/config/hooks';
import { useActiveStrategyQuery } from '@/features/strategy/hooks';
import { useRunScreenerMutation } from '@/features/screener/hooks';
import { SCAN_PHASES, useScanActivity } from '@/features/screener/scanActivity';
import { filterCandidates, filterOutAddOns, prioritizeCandidates, type DecisionActionFilter } from '@/features/screener/prioritization';
import type { TaxonomyFilterValues } from '@/features/pool/types';
import OpenPositionIntelligencePanel from '@/components/domain/positions/OpenPositionIntelligencePanel';
import { useScreenerStore } from '@/stores/screenerStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import type { WorkspaceAnalysisTab } from '@/components/domain/workspace/types';
import { t } from '@/i18n/t';
import { useLocalStorage } from '@/hooks';
import { formatDate } from '@/utils/formatters';
import SymbolRailRow from '@/components/domain/workspace/SymbolRailRow';
import {
  formatWorkflowNextStep,
  getWorkflowPresentation,
} from '@/components/domain/recommendation/workflowPresentation';

const TOP_N_MAX = 200;

type CurrencyFilter = 'all' | 'usd' | 'eur';
type ExchangeFilter = 'all' | 'us_primary' | 'europe_primary' | 'xams' | 'xetr' | 'xpar' | 'xmil' | 'xmad';
const DECISION_ACTION_FILTERS: DecisionActionFilter[] = [
  'all',
  'BUY_NOW',
  'BUY_ON_PULLBACK',
  'WAIT_FOR_BREAKOUT',
  'WATCH',
  'TACTICAL_ONLY',
  'AVOID',
  'MANAGE_ONLY',
];


export const currencyFilterToRequest = (value: CurrencyFilter): string[] | undefined => {
  if (value === 'usd') return ['USD'];
  if (value === 'eur') return ['EUR'];
  return undefined;
};

const exchangeFilterToRequest = (value: ExchangeFilter): string[] | undefined => {
  switch (value) {
    case 'us_primary':
      return ['XNYS', 'XNAS', 'ARCX'];
    case 'europe_primary':
      return ['XAMS', 'XETR', 'XPAR', 'XMIL', 'XMAD'];
    case 'xams':
      return ['XAMS'];
    case 'xetr':
      return ['XETR'];
    case 'xpar':
      return ['XPAR'];
    case 'xmil':
      return ['XMIL'];
    case 'xmad':
      return ['XMAD'];
    default:
      return undefined;
  }
};

const RUNNING_STEPS = [
  'screener.running.steps.preparingUniverse',
  'screener.running.steps.downloadingPrices',
  'screener.running.steps.scoringSetups',
  'screener.running.steps.applyingRisk',
  'screener.running.steps.buildingPlans',
] as const;

export function ScreenerRunningPanel() {
  const phase = useScanActivity((state) => state.phase);
  const cancel = useScanActivity((state) => state.cancel);
  // Only the step the server reports is marked; nothing advances on a timer.
  const current = phase ? SCAN_PHASES.indexOf(phase as (typeof SCAN_PHASES)[number]) : -1;
  return (
    <div role="status" className="rounded-lg border border-primary/40 bg-primary/10 p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-primary">
          <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin flex-shrink-0" />
          {t('screener.running.waiting')}
        </div>
        {cancel ? (
          <Button variant="secondary" size="sm" onClick={cancel}>
            {t('screener.running.cancel')}
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        {current >= 0
          ? t('screener.running.stepOf', { current: current + 1, total: RUNNING_STEPS.length })
          : t('screener.running.description')}
      </p>
      <ul className="space-y-1 text-sm text-muted">
        {RUNNING_STEPS.map((stepKey, index) => (
          <li
            key={stepKey}
            aria-current={index === current ? 'step' : undefined}
            className={index === current ? 'font-medium text-primary' : undefined}
          >
            {index < current ? <Check aria-hidden="true" className="inline w-3 h-3 mr-1" /> : null}
            {t(stepKey)}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ScreenerInboxPanelProps {
  compact?: boolean;
}

export default function ScreenerInboxPanel({ compact = false }: ScreenerInboxPanelProps) {
  const {
    lastResult,
    todayRun,
    lastRunContext,
    recordScreenerRun,
    setTodayRunFromLastRun,
  } = useScreenerStore();
  const selectedTicker = useWorkspaceStore((state) => state.selectedTicker);
  const selection = useWorkspaceStore((state) => state.selection);
  const analysisTab = useWorkspaceStore((state) => state.analysisTab);
  const setWorkspaceSelection = useWorkspaceStore((state) => state.setWorkspaceSelection);
  const setAnalysisTab = useWorkspaceStore((state) => state.setAnalysisTab);
  const runScreenerTrigger = useWorkspaceStore((state) => state.runScreenerTrigger);
  const activeStrategyQuery = useActiveStrategyQuery();
  const configDefaultsQuery = useConfigDefaultsQuery();
  const activeStrategy = activeStrategyQuery.data;
  const strategySignals = activeStrategy?.signals;
  const defaultIndicators = configDefaultsQuery.data?.indicators;

  const riskConfig = activeStrategy?.risk ?? configDefaultsQuery.data?.risk;

  const [taxonomyFilter, setTaxonomyFilter] = useLocalStorage<TaxonomyFilterValues>(
    'screener.taxonomyFilter',
    {},
    (value: unknown) => (value && typeof value === 'object' ? (value as TaxonomyFilterValues) : {})
  );
  const [presetId, setPresetId] = useLocalStorage<string | null>(
    'screener.presetId',
    'broad_market',
    (value: unknown) => (typeof value === 'string' ? value : null)
  );
  const [topN, setTopN] = useLocalStorage('screener.topN', 20, (val: unknown) => {
    const parsed = typeof val === 'number' ? val : parseInt(String(val), 10);
    if (Number.isNaN(parsed)) return 20;
    return Math.min(Math.max(parsed, 1), TOP_N_MAX);
  });
  const [minPrice, setMinPrice] = useLocalStorage('screener.minPrice', 5);
  const [maxPrice, setMaxPrice] = useLocalStorage('screener.maxPrice', 500);
  const [currencyFilter, setCurrencyFilter] = useLocalStorage<CurrencyFilter>(
    'screener.currencyFilter',
    'all',
    (val: unknown) => {
      if (val === 'usd' || val === 'eur' || val === 'all') return val;
      return 'all';
    }
  );
  const [exchangeFilter, setExchangeFilter] = useLocalStorage<ExchangeFilter>(
    'screener.exchangeFilter',
    'all',
    (val: unknown) => {
      if (val === 'all' || val === 'us_primary' || val === 'europe_primary' || val === 'xams' || val === 'xetr' || val === 'xpar' || val === 'xmil' || val === 'xmad') {
        return val;
      }
      return 'all';
    }
  );
  const [includeOtc, setIncludeOtc] = useLocalStorage('screener.includeOtc', false);
  const [recommendedOnly, setRecommendedOnly] = useLocalStorage('screener.recommendedOnly', false);
  const [requireWeeklyUptrend, setRequireWeeklyUptrend] = useLocalStorage('screener.requireWeeklyUptrend', false);
  const [actionFilter, setActionFilter] = useLocalStorage<DecisionActionFilter>(
    'screener.actionFilter',
    'all',
    (val: unknown) => {
      if (typeof val === 'string' && DECISION_ACTION_FILTERS.includes(val as DecisionActionFilter)) {
        return val as DecisionActionFilter;
      }
      return 'all';
    }
  );
  const [isFormCollapsed, setIsFormCollapsed] = useLocalStorage('screener-form-collapsed', true);
  const [forceRefresh, setForceRefresh] = useState(false);
  const [useForToday, setUseForToday] = useLocalStorage('screener.useForToday', true);

  const scanActive = useScanActivity((state) => state.activeRuns > 0);
  const screenerMutation = useRunScreenerMutation((data, request) => {
    recordScreenerRun(
      data,
      {
        request,
        displayFilters: { recommendedOnly, actionFilter },
      },
      useForToday,
    );
    if (data.candidates.length > 0) {
      const run = useForToday
        ? useScreenerStore.getState().todayRun
        : useScreenerStore.getState().lastRunContext;
      const source = useForToday ? 'today_run' : 'last_run';
      setWorkspaceSelection({
        ticker: data.candidates[0].ticker,
        source,
        runId: run?.completedAt,
        candidate: data.candidates[0],
        rowId: `${source}:${run?.completedAt ?? data.asofDate}:${data.candidates[0].ticker}`,
      });
    }
    setIsFormCollapsed(true);
    setForceRefresh(false);
  });

  const handleRunScreener = useCallback(() => {
    const request = {
      taxonomyFilter,
      preset: presetId ?? undefined,
      top: topN,
      minPrice,
      maxPrice,
      currencies: currencyFilterToRequest(currencyFilter),
      exchangeMics: exchangeFilterToRequest(exchangeFilter),
      includeOtc,
      requireWeeklyUptrend: requireWeeklyUptrend || undefined,
      breakoutLookback: strategySignals?.breakoutLookback ?? defaultIndicators?.breakoutLookback ?? 50,
      pullbackMa: strategySignals?.pullbackMa ?? defaultIndicators?.pullbackMa ?? 20,
      minHistory: strategySignals?.minHistory ?? defaultIndicators?.minHistory ?? 260,
      forceRefresh: forceRefresh || undefined,
    };
    screenerMutation.mutate(request);
  }, [
    defaultIndicators?.breakoutLookback,
    defaultIndicators?.minHistory,
    defaultIndicators?.pullbackMa,
    screenerMutation.mutate,
    taxonomyFilter,
    presetId,
    topN,
    minPrice,
    maxPrice,
    currencyFilter,
    exchangeFilter,
    includeOtc,
    requireWeeklyUptrend,
    forceRefresh,
    strategySignals?.breakoutLookback,
    strategySignals?.pullbackMa,
    strategySignals?.minHistory,
  ]);

  const result = screenerMutation.data ?? lastResult;
  const allCandidates = result ? prioritizeCandidates(result.candidates) : [];
  const filteredCandidates = filterCandidates(allCandidates, { recommendedOnly, actionFilter });
  const displayCandidates = filterOutAddOns(filteredCandidates);
  const isLastRunTodaySource = Boolean(
    todayRun &&
      lastRunContext &&
      todayRun.completedAt === lastRunContext.completedAt,
  );

  useEffect(() => {
    if (!displayCandidates.length || !selectedTicker) {
      return;
    }
    // Only selections owned by this screener run may be reselected here.
    // Position, watchlist, and ad-hoc selections belong to other surfaces;
    // replacing them with the first candidate hijacks the workspace.
    if (selection?.source !== 'today_run' && selection?.source !== 'last_run') {
      return;
    }
    const stillPresent = displayCandidates.some((candidate) => candidate.ticker.toUpperCase() === selectedTicker.toUpperCase());
    if (!stillPresent) {
      const source = isLastRunTodaySource ? 'today_run' : 'last_run';
      const runId = isLastRunTodaySource ? todayRun?.completedAt : lastRunContext?.completedAt;
      setWorkspaceSelection({
        ticker: displayCandidates[0].ticker,
        source,
        runId,
        candidate: displayCandidates[0],
        rowId: `${source}:${runId ?? result?.asofDate}:${displayCandidates[0].ticker}`,
      });
    }
  }, [displayCandidates, selectedTicker, selection?.source, setWorkspaceSelection, isLastRunTodaySource, todayRun?.completedAt, lastRunContext?.completedAt, result?.asofDate]);

  const handleRunScreenerRef = useRef(handleRunScreener);
  useEffect(() => {
    handleRunScreenerRef.current = handleRunScreener;
  });

  useEffect(() => {
    if (runScreenerTrigger > 0) {
      handleRunScreenerRef.current();
    }
  }, [runScreenerTrigger]);

  const handleSelectCandidate = useCallback(
    (ticker: string, tab: WorkspaceAnalysisTab) => {
      const candidate = displayCandidates.find((item) => item.ticker.toUpperCase() === ticker.toUpperCase());
      if (!candidate) return;
      const source = isLastRunTodaySource ? 'today_run' : 'last_run';
      const runId = isLastRunTodaySource ? todayRun?.completedAt : lastRunContext?.completedAt;
      setWorkspaceSelection({
        ticker,
        source,
        runId,
        candidate,
        rowId: `${source}:${runId ?? result?.asofDate}:${ticker}`,
      });
      setAnalysisTab(tab);
    },
    [displayCandidates, isLastRunTodaySource, lastRunContext?.completedAt, result?.asofDate, setAnalysisTab, setWorkspaceSelection, todayRun?.completedAt]
  );

  const compactRail = compact ? (
      <div
        className="h-full space-y-1 overflow-y-auto p-2"
        data-testid="symbol-rail-list"
      >
        {displayCandidates.map((candidate) => {
          const presentation = getWorkflowPresentation(candidate.recommendation);
          return (
            <SymbolRailRow
              key={candidate.ticker}
              ticker={candidate.ticker}
              status={t(presentation.labelKey)}
              context={candidate.recommendation?.nextStep
                ? formatWorkflowNextStep(candidate.recommendation.nextStep)
                : null}
              selected={selectedTicker?.toUpperCase() === candidate.ticker.toUpperCase()}
              onSelect={(ticker) => handleSelectCandidate(ticker, 'overview')}
            />
          );
        })}
        {displayCandidates.length === 0 ? (
          <p className="px-2 py-4 text-center text-sm text-muted">
            {t('workspacePage.symbolRail.noSymbols')}
          </p>
        ) : null}
      </div>
  ) : null;

  if (!riskConfig) {
    const configFailed = configDefaultsQuery.isError && !activeStrategy?.risk;
    return (
      <>
        {compactRail}
        <div
          className="h-full min-h-0"
          hidden={compact}
          aria-hidden={compact || undefined}
          {...(compact ? { inert: '' } : {})}
        >
          <Card variant="bordered" className="p-4 md:p-5">
            <div className={`text-sm ${configFailed ? 'text-danger' : 'text-muted'}`}>
              {configFailed ? t('common.errors.generic') : t('common.table.loading')}
            </div>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      {compactRail}
      <div
        className="h-full min-h-0"
        hidden={compact}
        aria-hidden={compact || undefined}
        {...(compact ? { inert: '' } : {})}
      >
        <Card variant="bordered" className="p-3 md:p-4 flex min-h-0 flex-col gap-3 xl:h-full xl:overflow-y-auto">
      <ScreenerForm
        taxonomyFilter={taxonomyFilter}
        setTaxonomyFilter={setTaxonomyFilter}
        presetId={presetId}
        setPresetId={setPresetId}
        topN={topN}
        setTopN={setTopN}
        minPrice={minPrice}
        setMinPrice={setMinPrice}
        maxPrice={maxPrice}
        setMaxPrice={setMaxPrice}
        currencyFilter={currencyFilter}
        setCurrencyFilter={setCurrencyFilter}
        exchangeFilter={exchangeFilter}
        setExchangeFilter={setExchangeFilter}
        includeOtc={includeOtc}
        setIncludeOtc={setIncludeOtc}
        recommendedOnly={recommendedOnly}
        setRecommendedOnly={setRecommendedOnly}
        requireWeeklyUptrend={requireWeeklyUptrend}
        setRequireWeeklyUptrend={setRequireWeeklyUptrend}
        actionFilter={actionFilter}
        setActionFilter={setActionFilter}
        isLoading={screenerMutation.isPending || scanActive}
        onRun={handleRunScreener}
        isCollapsed={isFormCollapsed}
        onToggleCollapsed={() => setIsFormCollapsed(!isFormCollapsed)}
        forceRefresh={forceRefresh}
        setForceRefresh={setForceRefresh}
        useForToday={useForToday}
        setUseForToday={setUseForToday}
      />

      {(screenerMutation.isPending || scanActive) && <ScreenerRunningPanel />}

      {screenerMutation.isError ? (
        <div className="p-3 bg-danger/10 border border-danger/40 rounded-lg">
          <p className="text-xs md:text-sm text-danger">
            {t('screener.error.prefix')}:{' '}
            {screenerMutation.error instanceof Error
              ? screenerMutation.error.message
              : t('screener.error.unknown')}
          </p>
        </div>
      ) : null}

      {!screenerMutation.isPending && !result && !screenerMutation.isError ? (
        <div className="p-3 bg-primary/10 border border-primary/40 rounded-lg flex items-start">
          <AlertCircle className="w-5 h-5 text-primary mr-2 flex-shrink-0 mt-0.5" />
          <div className="text-xs md:text-sm text-primary">
            <strong>{t('screener.info.noteTitle')}</strong> {t('screener.info.noteBody')}
          </div>
        </div>
      ) : null}

      <div className="px-3 pt-3">
        <OpenPositionIntelligencePanel
          onTickerSelect={(ticker) => setWorkspaceSelection({ ticker, source: 'today_position', rowId: `position:${ticker}` })}
        />
      </div>

      {result ? (
        <div className="rounded-lg border border-border bg-surface p-3 flex flex-col gap-3">
          <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1 text-xs md:text-sm text-muted">
              <div>
                {t('workspacePage.panels.screener.resultSummary', {
                  shown: displayCandidates.length,
                  total: allCandidates.length,
                  screened: result.totalScreened,
                })}
              </div>
              <div className="text-[11px] md:text-xs">
                {t('workspacePage.panels.screener.priorityExplanation')}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>
                {t('workspacePage.panels.screener.asOf', {
                  date: formatDate(result.asofDate),
                })}
              </span>
              <Badge variant={result.dataFreshness === 'intraday' ? 'warning' : 'success'}>
                {result.dataFreshness === 'intraday'
                  ? t('workspacePage.panels.screener.freshness.intraday')
                  : t('workspacePage.panels.screener.freshness.finalClose')}
              </Badge>
            </div>
          </div>
          {!isLastRunTodaySource && lastRunContext ? (
            <div className="flex items-center justify-between gap-3 rounded border border-primary/40 bg-primary/10 px-3 py-2 text-xs text-primary">
              <span>{t('screener.summary.notTodaySource')}</span>
              <button
                type="button"
                onClick={setTodayRunFromLastRun}
                className="shrink-0 font-medium underline underline-offset-2 hover:text-foreground"
              >
                {t('screener.summary.useForToday')}
              </button>
            </div>
          ) : null}
          {result.sameSymbolSuppressedCount || result.sameSymbolAddOnCount ? (
            <div className="flex flex-wrap gap-2 text-xs">
              {result.sameSymbolSuppressedCount ? (
                <div className="rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-warning">
                  {t('screener.summary.sameSymbolSuppressed', {
                    count: result.sameSymbolSuppressedCount,
                    suffix: result.sameSymbolSuppressedCount === 1 ? '' : 's',
                  })}
                </div>
              ) : null}
              {result.sameSymbolAddOnCount ? (
                <div className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-primary">
                  {t('screener.summary.sameSymbolAddOns', {
                    count: result.sameSymbolAddOnCount,
                    suffix: result.sameSymbolAddOnCount === 1 ? '' : 's',
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
          {result.warnings && result.warnings.length > 0 ? (
            <div className="flex flex-col gap-1">
              {result.warnings.map((warning, i) => (
                <div
                  key={i}
                  className="rounded border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs text-warning"
                >
                  {warning}
                </div>
              ))}
            </div>
          ) : null}
          <div className="overflow-x-auto rounded-md border border-border">
            <ScreenerCandidatesTable
              candidates={displayCandidates}
              selectedTicker={selectedTicker}
              onSymbolClick={(ticker) => handleSelectCandidate(ticker, 'overview')}
              onRowClick={(candidate) => handleSelectCandidate(candidate.ticker, analysisTab === 'order' ? 'order' : 'overview')}
              onCreateOrder={(candidate) => handleSelectCandidate(candidate.ticker, 'order')}
              onRecommendationDetails={(candidate) => handleSelectCandidate(candidate.ticker, 'overview')}
            />
          </div>
        </div>
      ) : null}
        </Card>
      </div>
    </>
  );
}
