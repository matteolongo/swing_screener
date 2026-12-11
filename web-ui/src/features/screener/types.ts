// Screener types

import { Recommendation, RecommendationAPI, transformRecommendation } from '@/types/recommendation';
import type { TaxonomyFilterValues } from '@/features/pool/types';
import { isSupportedCurrency, normalizeReportingCurrency } from '@/types/currency';

export type SameSymbolMode = 'NEW_ENTRY' | 'ADD_ON' | 'MANAGE_ONLY' | 'RE_ENTRY' | 'SCALE_BACK';

export interface SameSymbolCandidateContext {
  mode: SameSymbolMode;
  positionId?: string;
  currentPositionEntry?: number;
  currentPositionStop?: number;
  freshSetupStop?: number;
  executionStop?: number;
  pendingEntryExists: boolean;
  addOnCount: number;
  maxAddOns?: number;
  reason: string;
}

export interface PriceHistoryPoint {
  date: string;
  close: number;
  open?: number;
  high?: number;
  low?: number;
  volume?: number;
}

export interface CandlePattern {
  barIndex: number;
  date: string;
  name: string;
  direction: 'bullish' | 'bearish' | 'neutral';
  keyLevel: number;
  context: 'at_breakout' | 'at_pullback' | 'extended' | 'none';
  volumeRatio?: number;
  barPressure?: number;
  volumeConfirmed?: boolean;
}

export interface CandlePatternRaw {
  bar_index: number;
  date: string;
  name: string;
  direction: string;
  key_level: number;
  context: string;
  volume_ratio?: number | null;
  bar_pressure?: number | null;
  volume_confirmed?: boolean | null;
}

const CANDLE_PATTERN_DIRECTIONS = ['bullish', 'bearish', 'neutral'] as const satisfies readonly CandlePattern['direction'][];
const CANDLE_PATTERN_CONTEXTS = [
  'at_breakout',
  'at_pullback',
  'extended',
  'none',
] as const satisfies readonly CandlePattern['context'][];

function toCandlePatternDirection(value: string): CandlePattern['direction'] {
  const match = CANDLE_PATTERN_DIRECTIONS.find((direction) => direction === value);
  return match ?? 'neutral';
}

function toCandlePatternContext(value: string): CandlePattern['context'] {
  const match = CANDLE_PATTERN_CONTEXTS.find((context) => context === value);
  return match ?? 'none';
}

export function transformCandlePattern(raw: CandlePatternRaw): CandlePattern {
  return {
    barIndex: raw.bar_index,
    date: raw.date,
    name: raw.name,
    direction: toCandlePatternDirection(raw.direction),
    keyLevel: raw.key_level,
    context: toCandlePatternContext(raw.context),
    volumeRatio: raw.volume_ratio ?? undefined,
    barPressure: raw.bar_pressure ?? undefined,
    volumeConfirmed: raw.volume_confirmed ?? undefined,
  };
}

export interface TickerCandlesAPIResponse {
  ticker: string;
  provider?: string | null;
  interval?: string | null;
  data_as_of?: string | null;
  fetched_at?: string | null;
  price_history: PriceHistoryPoint[];
  patterns: CandlePatternRaw[];
}

export interface TickerCandles {
  ticker: string;
  provider?: string;
  interval?: string;
  dataAsOf?: string;
  fetchedAt?: string;
  priceHistory: PriceHistoryPoint[];
  patterns: CandlePattern[];
}

export class TickerCandlesIdentityError extends Error {
  constructor() {
    super('Ticker candles identity mismatch');
    this.name = 'TickerCandlesIdentityError';
  }
}

export function transformTickerCandles(
  raw: TickerCandlesAPIResponse,
  requestedTicker: string,
): TickerCandles {
  const ticker = raw.ticker.trim().toUpperCase();
  if (ticker !== requestedTicker.trim().toUpperCase()) {
    throw new TickerCandlesIdentityError();
  }
  return {
    ticker,
    provider: raw.provider ?? undefined,
    interval: raw.interval ?? undefined,
    dataAsOf: raw.data_as_of ?? undefined,
    fetchedAt: raw.fetched_at ?? undefined,
    priceHistory: raw.price_history,
    patterns: raw.patterns.map(transformCandlePattern),
  };
}

export type DecisionAction =
  | 'BUY_NOW'
  | 'BUY_ON_PULLBACK'
  | 'WAIT_FOR_BREAKOUT'
  | 'WATCH'
  | 'TACTICAL_ONLY'
  | 'AVOID'
  | 'MANAGE_ONLY';

export type DecisionConviction = 'high' | 'medium' | 'low';
export type DecisionSignalLabel = 'strong' | 'neutral' | 'weak';
export type DecisionValuationLabel = 'cheap' | 'fair' | 'expensive' | 'unknown';
export type DecisionCatalystLabel = 'active' | 'neutral' | 'weak' | 'unknown';
export type FairValueMethod = 'earnings_multiple' | 'sales_multiple' | 'book_multiple' | 'not_available';
export type DecisionEntryCondition =
  | 'buy_now'
  | 'pullback_to_price'
  | 'breakout_above_price'
  | 'wait_for_confirmation'
  | 'no_entry'
  | 'manage_position';

export interface DecisionTradePlan {
  entry?: number;
  stop?: number;
  target?: number;
  rr?: number;
  entryCondition?: DecisionEntryCondition;
  triggerPrice?: number;
  triggerNote?: string;
}

export interface DecisionValuationContext {
  method: FairValueMethod;
  summary?: string;
  trailingPe?: number;
  priceToSales?: number;
  bookValuePerShare?: number;
  priceToBook?: number;
  bookToPrice?: number;
  fairValueLow?: number;
  fairValueBase?: number;
  fairValueHigh?: number;
  premiumDiscountPct?: number;
}

export interface DecisionDrivers {
  positives: string[];
  negatives: string[];
  warnings: string[];
  tradeState?: string[];
  staleFundamentals?: boolean;
}

export interface ExplanationContract {
  summaryLine: string;
  whyItQualified: string[];
  whyNow: string[];
  mainRisks: string[];
  whatInvalidatesIt: string[];
  nextBestAction: string;
  confidenceNotes: string[];
}

export interface DecisionSummary {
  symbol: string;
  action: DecisionAction;
  conviction: DecisionConviction;
  technicalLabel: DecisionSignalLabel;
  fundamentalsLabel: DecisionSignalLabel;
  valuationLabel: DecisionValuationLabel;
  catalystLabel: DecisionCatalystLabel;
  whyNow: string;
  whatToDo: string;
  mainRisk: string;
  tradePlan: DecisionTradePlan;
  valuationContext: DecisionValuationContext;
  drivers: DecisionDrivers;
  explanation?: ExplanationContract;
}

export interface DataSourceHealth {
  provider: string;
  status: 'ok' | 'degraded' | 'failed' | 'unknown';
  qualityScore: number;
  delayPolicy?: string;
  warnings: string[];
}

export interface CandidateDataSourceSummary {
  marketData?: DataSourceHealth;
  fundamentals?: DataSourceHealth;
  calendar?: DataSourceHealth;
  intelligence?: DataSourceHealth;
}

export type ExecutionEligibilityReason =
  | 'skip_guidance'
  | 'workflow_not_actionable'
  | 'approval_missing'
  | 'data_not_current'
  | 'plan_incomplete'
  | 'plan_invalid'
  | 'held_symbol_not_add_on';

export type ExecutionEligibility =
  | { allowed: true; mode: 'ready' | 'pending_pullback'; reason: null }
  | {
      allowed: false;
      mode: null;
      reason: ExecutionEligibilityReason;
    };

export interface CanonicalOrderDraft {
  orderType: 'BUY_LIMIT' | 'BUY_STOP';
  entry: number;
  stop: number;
  target: number;
  shares: number;
  rr: number;
  quoteCurrency: string;
  approvalToken: string;
}

export interface ScreenerCandidate {
  ticker: string;
  approvalToken?: string;
  executionEligibility?: ExecutionEligibility;
  canonicalOrderDraft?: CanonicalOrderDraft;
  currency: string;
  exchangeMic?: string;
  instrumentType?: 'equity' | 'etf' | string;
  isOtc?: boolean;
  name?: string;
  sector?: string;
  lastBar?: string;
  dataStatus?: 'current' | 'stale' | 'intraday' | 'unknown';
  dataAsOf?: string;
  degradedReasons?: string[];
  close: number;
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  atr: number;
  momentum6m: number;
  momentum12m: number;
  relStrength: number;
  sectorRs?: number;
  score: number;
  confidence: number;
  rank: number;
  technicalRank?: number;
  confidenceRank?: number;
  priorityRank?: number;
  fundamentalsCoverageStatus?: string;
  fundamentalsFreshnessStatus?: string;
  fundamentalsAsOf?: string;
  intelligenceAsOf?: string;
  fundamentalsSummary?: string;
  signal?: string;
  entry?: number;
  stop?: number;
  target?: number;
  rr?: number;
  shares?: number;
  quoteCurrency?: string;
  accountCurrency?: string;
  entryQuote?: number;
  stopQuote?: number;
  targetQuote?: number;
  riskPerShareQuote?: number;
  positionSizeQuote?: number;
  riskQuote?: number;
  positionSizeAccount?: number;
  riskAccount?: number;
  /** @deprecated Use positionSizeQuote or positionSizeAccount. */
  positionSizeUsd?: number;
  /** @deprecated Use riskQuote or riskAccount. */
  riskUsd?: number;
  riskPct?: number;
  recommendation?: Recommendation;
  priceHistory?: PriceHistoryPoint[];
  benchmarkPriceHistory?: PriceHistoryPoint[];
  patterns?: CandlePattern[];
  patternStop?: number | null;
  patternStopReason?: string | null;
  symbolChangePct?: number;
  benchmarkOutperformancePct?: number;
  suggestedOrderType?: string;
  suggestedOrderPrice?: number;
  executionNote?: string;
  sameSymbol?: SameSymbolCandidateContext;
  decisionSummary?: DecisionSummary;
  rawTechnicalRank?: number;
  combinedPriorityScore?: number;
  sma20Slope?: number;
  sma50Slope?: number;
  consolidationTightness?: number;
  closeLocationInRange?: number;
  aboveBreakoutExtension?: number;
  breakoutVolumeConfirmation?: boolean;
  volumeRatio?: number;
  avgDailyVolumeEur?: number;
  dist52wHighPct?: number | null;
  near52wHigh?: boolean | null;
  weeklyTrend?: 'up' | 'down' | 'neutral';
  daysToEarnings?: number | null;
  sectorRotationContext?: Record<string, unknown> | null;
  dataSourceSummary?: CandidateDataSourceSummary;
}

export interface DecisionTradePlanAPI {
  entry?: number;
  stop?: number;
  target?: number;
  rr?: number;
  entry_condition?: DecisionEntryCondition;
  trigger_price?: number | null;
  trigger_note?: string | null;
}

export interface DecisionValuationContextAPI {
  method: FairValueMethod;
  summary?: string | null;
  trailing_pe?: number | null;
  price_to_sales?: number | null;
  book_value_per_share?: number | null;
  price_to_book?: number | null;
  book_to_price?: number | null;
  fair_value_low?: number | null;
  fair_value_base?: number | null;
  fair_value_high?: number | null;
  premium_discount_pct?: number | null;
}

export interface DecisionDriversAPI {
  positives?: string[];
  negatives?: string[];
  warnings?: string[];
  trade_state?: string[];
  stale_fundamentals?: boolean;
}

export interface ExplanationContractAPI {
  summary_line: string;
  why_it_qualified: string[];
  why_now: string[];
  main_risks: string[];
  what_invalidates_it: string[];
  next_best_action: string;
  confidence_notes: string[];
}

export interface DecisionSummaryAPI {
  symbol: string;
  action: DecisionAction;
  conviction: DecisionConviction;
  technical_label: DecisionSignalLabel;
  fundamentals_label: DecisionSignalLabel;
  valuation_label: DecisionValuationLabel;
  catalyst_label: DecisionCatalystLabel;
  why_now: string;
  what_to_do: string;
  main_risk: string;
  trade_plan: DecisionTradePlanAPI;
  valuation_context: DecisionValuationContextAPI;
  drivers: DecisionDriversAPI;
  explanation?: ExplanationContractAPI | null;
}

// API response format (snake_case)
export interface ScreenerCandidateAPI {
  ticker: string;
  approval_token?: string | null;
  execution_eligibility?: {
    allowed: boolean;
    mode?: 'ready' | 'pending_pullback' | null;
    reason?: ExecutionEligibilityReason | null;
  } | null;
  canonical_order_draft?: {
    order_type: 'BUY_LIMIT' | 'BUY_STOP';
    entry: number;
    stop: number;
    target: number;
    shares: number;
    rr: number;
    quote_currency: string;
    approval_token?: string | null;
  } | null;
  currency?: string;
  exchange_mic?: string;
  instrument_type?: string;
  is_otc?: boolean;
  name?: string;
  sector?: string;
  last_bar?: string;
  data_status?: 'current' | 'stale' | 'intraday' | 'unknown';
  data_asof?: string | null;
  degraded_reasons?: string[];
  close: number;
  sma_20: number | null;
  sma_50: number | null;
  sma_200: number | null;
  atr: number;
  momentum_6m: number;
  momentum_12m: number;
  rel_strength: number;
  sector_rs?: number | null;
  score: number;
  confidence: number;
  rank: number;
  technical_rank?: number;
  confidence_rank?: number;
  priority_rank?: number;
  fundamentals_coverage_status?: string;
  fundamentals_freshness_status?: string;
  fundamentals_asof?: string;
  intelligence_asof?: string;
  fundamentals_summary?: string;
  signal?: string;
  entry?: number;
  stop?: number;
  target?: number;
  rr?: number;
  shares?: number;
  quote_currency?: string;
  account_currency?: string;
  entry_quote?: number | null;
  stop_quote?: number | null;
  target_quote?: number | null;
  risk_per_share_quote?: number | null;
  position_size_quote?: number | null;
  risk_quote?: number | null;
  position_size_account?: number | null;
  risk_account?: number | null;
  /** @deprecated Use explicit quote/account fields. */
  position_size_usd?: number;
  /** @deprecated Use explicit quote/account fields. */
  risk_usd?: number;
  risk_pct?: number;
  recommendation?: RecommendationAPI;
  price_history?: PriceHistoryPoint[];
  benchmark_price_history?: PriceHistoryPoint[];
  patterns?: CandlePatternRaw[];
  pattern_stop?: number | null;
  pattern_stop_reason?: string | null;
  symbol_change_pct?: number;
  benchmark_outperformance_pct?: number;
  suggested_order_type?: string;
  suggested_order_price?: number;
  execution_note?: string;
  same_symbol?: {
    mode: SameSymbolMode;
    position_id?: string | null;
    current_position_entry?: number | null;
    current_position_stop?: number | null;
    fresh_setup_stop?: number | null;
    execution_stop?: number | null;
    pending_entry_exists?: boolean;
    add_on_count?: number;
    max_add_ons?: number;
    reason?: string;
  };
  decision_summary?: DecisionSummaryAPI;
  raw_technical_rank?: number;
  combined_priority_score?: number;
  sma20_slope?: number | null;
  sma50_slope?: number | null;
  consolidation_tightness?: number | null;
  close_location_in_range?: number | null;
  above_breakout_extension?: number | null;
  breakout_volume_confirmation?: boolean | null;
  volume_ratio?: number;
  avg_daily_volume_eur?: number;
  dist_52w_high_pct?: number | null;
  near_52w_high?: boolean | null;
  weekly_trend?: 'up' | 'down' | 'neutral' | null;
  days_to_earnings?: number | null;
  sector_rotation_context?: Record<string, unknown> | null;
  data_source_summary?: Record<string, unknown> | null;
  dataSourceSummary?: Record<string, unknown> | null;
}

export interface ScreenerRequest {
  /** @deprecated use taxonomyFilter; resolves to index-membership filter. */
  universe?: string;
  tickers?: string[];
  top?: number;
  asofDate?: string;
  minPrice?: number;
  maxPrice?: number;
  currencies?: string[];
  exchangeMics?: string[];
  includeOtc?: boolean;
  includeHeld?: boolean;
  instrumentTypes?: Array<'equity' | 'etf'>;
  breakoutLookback?: number;
  pullbackMa?: number;
  minHistory?: number;
  requireWeeklyUptrend?: boolean;
  forceRefresh?: boolean;
  taxonomyFilter?: TaxonomyFilterValues;
  preset?: string;
}

export interface ScreenerResponse {
  candidates: ScreenerCandidate[];
  asofDate: string;
  totalScreened: number;
  totalWithMarketData?: number;
  totalRankedCandidates?: number;
  totalReturnedCandidates?: number;
  benchmarkTicker?: string;
  benchmarkChangePct?: number;
  benchmarkLastBar?: string;
  dataFreshness: 'final_close' | 'intraday' | 'degraded' | 'stale' | 'missing' | 'unknown';
  warnings?: string[];
  sameSymbolSuppressedCount?: number;
  sameSymbolAddOnCount?: number;
}

// API response format (snake_case)
export interface ScreenerResponseAPI {
  candidates: ScreenerCandidateAPI[];
  asof_date: string;
  total_screened: number;
  total_with_market_data?: number;
  total_ranked_candidates?: number;
  total_returned_candidates?: number;
  benchmark_ticker?: string;
  benchmark_change_pct?: number;
  benchmark_last_bar?: string;
  data_freshness?: 'final_close' | 'intraday' | 'degraded' | 'stale' | 'missing';
  warnings?: string[];
  same_symbol_suppressed_count?: number;
  same_symbol_add_on_count?: number;
}

export interface ScreenerRunLaunchResponseAPI {
  job_id: string;
  status: 'queued' | 'running' | 'completed' | 'error' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export interface ScreenerRunStatusResponseAPI {
  job_id: string;
  status: 'queued' | 'running' | 'completed' | 'error' | 'cancelled';
  result?: ScreenerResponseAPI;
  error?: string;
  phase?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UniverseSummary {
  id: string;
  description: string;
  kind: string;
  benchmark: string;
  source: string;
  source_asof: string;
  last_reviewed_at: string;
  stale_after_days: number;
  member_count: number;
  currencies: string[];
  exchange_mics: string[];
  source_adapter: string;
  source_documents: UniverseSourceDocument[];
  refreshable: boolean;
  days_since_review: number | null;
  freshness_status: 'fresh' | 'review_due' | 'stale' | 'unknown';
  is_stale: boolean;
}

export interface UniversesResponse {
  universes: UniverseSummary[];
}

export interface UniverseSourceDocument {
  label: string;
  url: string;
}

function transformDecisionSummary(apiSummary: DecisionSummaryAPI): DecisionSummary {
  return {
    symbol: apiSummary.symbol,
    action: apiSummary.action,
    conviction: apiSummary.conviction,
    technicalLabel: apiSummary.technical_label,
    fundamentalsLabel: apiSummary.fundamentals_label,
    valuationLabel: apiSummary.valuation_label,
    catalystLabel: apiSummary.catalyst_label,
    whyNow: apiSummary.why_now,
    whatToDo: apiSummary.what_to_do,
    mainRisk: apiSummary.main_risk,
    tradePlan: {
      entry: apiSummary.trade_plan?.entry ?? undefined,
      stop: apiSummary.trade_plan?.stop ?? undefined,
      target: apiSummary.trade_plan?.target ?? undefined,
      rr: apiSummary.trade_plan?.rr ?? undefined,
      entryCondition: apiSummary.trade_plan?.entry_condition ?? undefined,
      triggerPrice: apiSummary.trade_plan?.trigger_price ?? undefined,
      triggerNote: apiSummary.trade_plan?.trigger_note ?? undefined,
    },
    valuationContext: {
      method: apiSummary.valuation_context?.method ?? 'not_available',
      summary: apiSummary.valuation_context?.summary ?? undefined,
      trailingPe: apiSummary.valuation_context?.trailing_pe ?? undefined,
      priceToSales: apiSummary.valuation_context?.price_to_sales ?? undefined,
      bookValuePerShare: apiSummary.valuation_context?.book_value_per_share ?? undefined,
      priceToBook: apiSummary.valuation_context?.price_to_book ?? undefined,
      bookToPrice: apiSummary.valuation_context?.book_to_price ?? undefined,
      fairValueLow: apiSummary.valuation_context?.fair_value_low ?? undefined,
      fairValueBase: apiSummary.valuation_context?.fair_value_base ?? undefined,
      fairValueHigh: apiSummary.valuation_context?.fair_value_high ?? undefined,
      premiumDiscountPct: apiSummary.valuation_context?.premium_discount_pct ?? undefined,
    },
    drivers: {
      positives: apiSummary.drivers?.positives ?? [],
      negatives: apiSummary.drivers?.negatives ?? [],
      warnings: apiSummary.drivers?.warnings ?? [],
      tradeState: apiSummary.drivers?.trade_state ?? [],
      staleFundamentals: apiSummary.drivers?.stale_fundamentals,
    },
    explanation: apiSummary.explanation
      ? {
          summaryLine: apiSummary.explanation.summary_line,
          whyItQualified: apiSummary.explanation.why_it_qualified,
          whyNow: apiSummary.explanation.why_now,
          mainRisks: apiSummary.explanation.main_risks,
          whatInvalidatesIt: apiSummary.explanation.what_invalidates_it,
          nextBestAction: apiSummary.explanation.next_best_action,
          confidenceNotes: apiSummary.explanation.confidence_notes,
        }
      : undefined,
  };
}

const sourceStatuses: DataSourceHealth['status'][] = ['ok', 'degraded', 'failed', 'unknown'];

function transformDataSourceHealth(value: unknown): DataSourceHealth | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const payload = value as Record<string, unknown>;
  const rawStatus = String(payload.status ?? 'unknown');

  return {
    provider: String(payload.provider ?? ''),
    status: sourceStatuses.includes(rawStatus as DataSourceHealth['status'])
      ? rawStatus as DataSourceHealth['status']
      : 'unknown',
    qualityScore: Number(payload.quality_score ?? payload.qualityScore ?? 0.5),
    delayPolicy: payload.delay_policy || payload.delayPolicy
      ? String(payload.delay_policy ?? payload.delayPolicy)
      : undefined,
    warnings: Array.isArray(payload.warnings) ? payload.warnings.map(String) : [],
  };
}

function transformDataSourceSummary(value: unknown): CandidateDataSourceSummary {
  if (!value || typeof value !== 'object') {
    return {};
  }

  const payload = value as Record<string, unknown>;

  return {
    marketData: transformDataSourceHealth(payload.market_data ?? payload.marketData),
    fundamentals: transformDataSourceHealth(payload.fundamentals),
    calendar: transformDataSourceHealth(payload.calendar),
    intelligence: transformDataSourceHealth(payload.intelligence),
  };
}

const EXECUTION_ELIGIBILITY_REASONS = new Set<ExecutionEligibilityReason>([
  'skip_guidance',
  'workflow_not_actionable',
  'approval_missing',
  'data_not_current',
  'plan_incomplete',
  'plan_invalid',
  'held_symbol_not_add_on',
]);

function transformExecutionEligibility(
  raw: ScreenerCandidateAPI['execution_eligibility'],
): ExecutionEligibility | undefined {
  if (!raw) return undefined;
  if (raw.allowed && (raw.mode === 'ready' || raw.mode === 'pending_pullback') && raw.reason == null) {
    return { allowed: true, mode: raw.mode, reason: null };
  }
  if (!raw.allowed && raw.mode == null && raw.reason && EXECUTION_ELIGIBILITY_REASONS.has(raw.reason)) {
    return { allowed: false, mode: null, reason: raw.reason };
  }
  return undefined;
}

function isCanonicalOrderDraft(draft: CanonicalOrderDraft | undefined): draft is CanonicalOrderDraft {
  return Boolean(
    draft
      && (draft.orderType === 'BUY_LIMIT' || draft.orderType === 'BUY_STOP')
      && isSupportedCurrency(draft.quoteCurrency)
      && typeof draft.approvalToken === 'string' && draft.approvalToken.trim()
      && [draft.entry, draft.stop, draft.target, draft.rr].every((value) => Number.isFinite(value) && value > 0)
      && Number.isInteger(draft.shares) && draft.shares > 0
      && draft.stop < draft.entry && draft.entry < draft.target,
  );
}

function transformCanonicalOrderDraft(raw: ScreenerCandidateAPI['canonical_order_draft']): CanonicalOrderDraft | undefined {
  if (!raw || typeof raw.approval_token !== 'string') return undefined;
  const draft: CanonicalOrderDraft = {
    orderType: raw.order_type,
    entry: raw.entry,
    stop: raw.stop,
    target: raw.target,
    shares: raw.shares,
    rr: raw.rr,
    quoteCurrency: raw.quote_currency,
    approvalToken: raw.approval_token,
  };
  return isCanonicalOrderDraft(draft) ? draft : undefined;
}

export function getCanonicalOrderDraft(
  candidate?: Pick<ScreenerCandidate, 'executionEligibility' | 'canonicalOrderDraft'> | null,
): CanonicalOrderDraft | undefined {
  return candidate?.executionEligibility?.allowed && isCanonicalOrderDraft(candidate.canonicalOrderDraft)
    ? candidate.canonicalOrderDraft
    : undefined;
}

// Transform API response to UI format
export function transformScreenerResponse(apiResponse: ScreenerResponseAPI): ScreenerResponse {
  return {
    candidates: apiResponse.candidates.map(c => ({
      ticker: c.ticker,
      approvalToken: c.approval_token ?? undefined,
      executionEligibility: transformExecutionEligibility(c.execution_eligibility),
      canonicalOrderDraft: transformCanonicalOrderDraft(c.canonical_order_draft),
      currency: normalizeReportingCurrency(c.currency),
      exchangeMic: c.exchange_mic,
      instrumentType: c.instrument_type,
      isOtc: c.is_otc ?? undefined,
      name: c.name,
      sector: c.sector,
      lastBar: c.last_bar,
      dataStatus: c.data_status ?? 'unknown',
      dataAsOf: c.data_asof ?? undefined,
      degradedReasons: c.degraded_reasons ?? [],
      close: c.close,
      sma20: c.sma_20,
      sma50: c.sma_50,
      sma200: c.sma_200,
      atr: c.atr,
      momentum6m: c.momentum_6m,
      momentum12m: c.momentum_12m,
      relStrength: c.rel_strength,
      sectorRs: c.sector_rs ?? undefined,
      score: c.score,
      confidence: c.confidence,
      rank: c.rank,
      technicalRank: c.technical_rank ?? c.rank,
      confidenceRank: c.confidence_rank ?? undefined,
      priorityRank: c.priority_rank ?? undefined,
      fundamentalsCoverageStatus: c.fundamentals_coverage_status,
      fundamentalsFreshnessStatus: c.fundamentals_freshness_status,
      fundamentalsAsOf: c.fundamentals_asof,
      intelligenceAsOf: c.intelligence_asof,
      fundamentalsSummary: c.fundamentals_summary,
      signal: c.signal,
      entry: c.entry,
      stop: c.stop,
      target: c.target,
      rr: c.rr,
      shares: c.shares,
      quoteCurrency: normalizeReportingCurrency(c.quote_currency ?? c.currency),
      accountCurrency: normalizeReportingCurrency(c.account_currency),
      entryQuote: c.entry_quote ?? undefined,
      stopQuote: c.stop_quote ?? undefined,
      targetQuote: c.target_quote ?? undefined,
      riskPerShareQuote: c.risk_per_share_quote ?? undefined,
      positionSizeQuote: c.position_size_quote ?? undefined,
      riskQuote: c.risk_quote ?? undefined,
      positionSizeAccount: c.position_size_account ?? undefined,
      riskAccount: c.risk_account ?? undefined,
      positionSizeUsd: c.position_size_usd,
      riskUsd: c.risk_usd,
      riskPct: c.risk_pct,
      recommendation: c.recommendation ? transformRecommendation(c.recommendation) : undefined,
      priceHistory: c.price_history ?? [],
      benchmarkPriceHistory: c.benchmark_price_history ?? [],
      patterns: (c.patterns ?? []).map(transformCandlePattern),
      patternStop: c.pattern_stop ?? null,
      patternStopReason: c.pattern_stop_reason ?? null,
      symbolChangePct: c.symbol_change_pct,
      benchmarkOutperformancePct: c.benchmark_outperformance_pct,
      suggestedOrderType: c.suggested_order_type,
      suggestedOrderPrice: c.suggested_order_price,
      executionNote: c.execution_note,
      sameSymbol: c.same_symbol
        ? {
            mode: c.same_symbol.mode,
            positionId: c.same_symbol.position_id ?? undefined,
            currentPositionEntry: c.same_symbol.current_position_entry ?? undefined,
            currentPositionStop: c.same_symbol.current_position_stop ?? undefined,
            freshSetupStop: c.same_symbol.fresh_setup_stop ?? undefined,
            executionStop: c.same_symbol.execution_stop ?? undefined,
            pendingEntryExists: c.same_symbol.pending_entry_exists ?? false,
            addOnCount: c.same_symbol.add_on_count ?? 0,
            maxAddOns: c.same_symbol.max_add_ons ?? undefined,
            reason: c.same_symbol.reason ?? '',
          }
        : undefined,
      decisionSummary: c.decision_summary ? transformDecisionSummary(c.decision_summary) : undefined,
      rawTechnicalRank: c.raw_technical_rank ?? undefined,
      combinedPriorityScore: c.combined_priority_score ?? undefined,
      sma20Slope: c.sma20_slope ?? undefined,
      sma50Slope: c.sma50_slope ?? undefined,
      consolidationTightness: c.consolidation_tightness ?? undefined,
      closeLocationInRange: c.close_location_in_range ?? undefined,
      aboveBreakoutExtension: c.above_breakout_extension ?? undefined,
      breakoutVolumeConfirmation: c.breakout_volume_confirmation ?? undefined,
      volumeRatio: c.volume_ratio ?? undefined,
      avgDailyVolumeEur: c.avg_daily_volume_eur ?? undefined,
      dist52wHighPct: c.dist_52w_high_pct ?? null,
      near52wHigh: c.near_52w_high ?? null,
      weeklyTrend: c.weekly_trend ?? undefined,
      daysToEarnings: c.days_to_earnings ?? null,
      sectorRotationContext: c.sector_rotation_context ?? null,
      dataSourceSummary: transformDataSourceSummary(c.data_source_summary ?? c.dataSourceSummary),
    })),
    asofDate: apiResponse.asof_date,
    totalScreened: apiResponse.total_screened,
    totalWithMarketData: apiResponse.total_with_market_data,
    totalRankedCandidates: apiResponse.total_ranked_candidates,
    totalReturnedCandidates: apiResponse.total_returned_candidates,
    benchmarkTicker: apiResponse.benchmark_ticker,
    benchmarkChangePct: apiResponse.benchmark_change_pct,
    benchmarkLastBar: apiResponse.benchmark_last_bar,
    dataFreshness: apiResponse.data_freshness ?? 'unknown',
    warnings: apiResponse.warnings ?? [],
    sameSymbolSuppressedCount: apiResponse.same_symbol_suppressed_count ?? 0,
    sameSymbolAddOnCount: apiResponse.same_symbol_add_on_count ?? 0,
  };
}
