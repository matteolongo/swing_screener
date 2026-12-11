import { API_ENDPOINTS } from '@/lib/api';
import { apiFetch } from '@/lib/apiFetch';
import { fetchJson } from '@/lib/fetchJson';
import { toTaxonomyFilterPayload } from '@/features/pool/types';
import { beginScan, reportScanPhase } from './scanActivity';
import {
  ScreenerRequest,
  ScreenerRunLaunchResponseAPI,
  ScreenerRunStatusResponseAPI,
  ScreenerResponse,
  ScreenerResponseAPI,
  TickerCandles,
  TickerCandlesAPIResponse,
  transformTickerCandles,
  transformScreenerResponse,
} from './types';

export async function fetchTickerCandles(ticker: string): Promise<TickerCandles> {
  const normalized = ticker.trim().toUpperCase();
  const raw = await fetchJson<TickerCandlesAPIResponse>(
    API_ENDPOINTS.marketDataCandles(normalized),
    { errorMessage: `Failed to fetch candles for ${ticker}` },
  );
  return transformTickerCandles(raw, normalized);
}

export function toScreenerRequestPayload(request: ScreenerRequest): Record<string, unknown> {
  const tf = request.taxonomyFilter;
  return {
    universe: request.universe,
    tickers: request.tickers,
    top: request.top,
    asof_date: request.asofDate,
    min_price: request.minPrice,
    max_price: request.maxPrice,
    currencies: request.currencies,
    exchange_mics: request.exchangeMics,
    include_otc: request.includeOtc,
    include_held: request.includeHeld,
    instrument_types: request.instrumentTypes,
    breakout_lookback: request.breakoutLookback,
    pullback_ma: request.pullbackMa,
    min_history: request.minHistory,
    require_weekly_uptrend: request.requireWeeklyUptrend,
    force_refresh: request.forceRefresh,
    preset: request.preset,
    taxonomy_filter: tf && toTaxonomyFilterPayload(tf),
  };
}

export async function runScreener(request: ScreenerRequest): Promise<ScreenerResponse> {
  const apiRequest = toScreenerRequestPayload(request);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), POLL_BUDGET_MS);
  let jobId: string | null = null;
  let cancelled = false;
  const endScan = beginScan(() => {
    cancelled = true;
    controller.abort();
    if (jobId) {
      void apiFetch(API_ENDPOINTS.screenerRunCancel(jobId), { method: 'POST' }).catch(() => undefined);
    }
  });

  try {
    // A reload or closed tab drops the in-page poll but not the server job:
    // follow the job this request already launched instead of rescanning.
    const requestKey = JSON.stringify(apiRequest);
    const resumedJobId = readPendingRun(requestKey);
    if (resumedJobId) {
      jobId = resumedJobId;
      try {
        return await pollScreenerRunResult(resumedJobId, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) throw error;
        clearPendingRun(resumedJobId);
        jobId = null;
      }
    }

    // Ask for a background job so the UI can show the real phase and cancel.
    const res = await apiFetch(`${API_ENDPOINTS.screenerRun}?mode=async`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(apiRequest),
      signal: controller.signal,
    });

    if (res.status === 202) {
      const launchPayload: ScreenerRunLaunchResponseAPI = await res.json();
      jobId = launchPayload.job_id;
      writePendingRun({ jobId, requestKey, launchedAt: Date.now() });
      return await pollScreenerRunResult(launchPayload.job_id, controller.signal);
    }

    if (!res.ok) {
      const error = await res.json();
      throw new Error(error.detail || 'Failed to run screener');
    }
    const apiResponse: ScreenerResponseAPI = await res.json();
    return transformScreenerResponse(apiResponse);
  } catch (error) {
    if (cancelled) throw new Error('Screener run cancelled.');
    if (controller.signal.aborted) throw new Error('Screener run timed out. Please try again.');
    throw error;
  } finally {
    // Reached only while the page is alive: the job's outcome was observed here.
    if (jobId) clearPendingRun(jobId);
    clearTimeout(timeout);
    endScan();
  }
}

const PENDING_RUN_KEY = 'swing-screener:pending-screener-run';

interface PendingRun {
  jobId: string;
  requestKey: string;
  launchedAt: number;
}

function readPendingRun(requestKey: string): string | null {
  try {
    const raw = window.localStorage.getItem(PENDING_RUN_KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw) as Partial<PendingRun>;
    if (typeof pending.jobId !== 'string' || pending.requestKey !== requestKey) return null;
    const launchedAt = Number(pending.launchedAt);
    if (!Number.isFinite(launchedAt) || Date.now() - launchedAt > POLL_BUDGET_MS) return null;
    return pending.jobId;
  } catch {
    return null;
  }
}

function writePendingRun(pending: PendingRun): void {
  try {
    window.localStorage.setItem(PENDING_RUN_KEY, JSON.stringify(pending));
  } catch {
    // Storage unavailable: the run still works, it just cannot be resumed.
  }
}

function clearPendingRun(jobId: string): void {
  try {
    const raw = window.localStorage.getItem(PENDING_RUN_KEY);
    if (raw && (JSON.parse(raw) as Partial<PendingRun>).jobId === jobId) {
      window.localStorage.removeItem(PENDING_RUN_KEY);
    }
  } catch {
    // Ignore: a stale entry expires after the polling budget.
  }
}

// Cold-cache runs on large universes can take well over two minutes, so the
// polling budget is generous; the delay backs off to keep request volume low.
const POLL_BUDGET_MS = 30 * 60 * 1000;
const POLL_INITIAL_DELAY_MS = 1000;
const POLL_MAX_DELAY_MS = 5000;

async function pollScreenerRunResult(jobId: string, signal: AbortSignal): Promise<ScreenerResponse> {
  const startedAt = Date.now();
  let delayMs = POLL_INITIAL_DELAY_MS;

  while (Date.now() - startedAt < POLL_BUDGET_MS) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const statusPayload = await fetchJson<ScreenerRunStatusResponseAPI>(
      API_ENDPOINTS.screenerRunStatus(jobId),
      { errorMessage: 'Failed to fetch screener run status', signal }
    );
    reportScanPhase(statusPayload.phase);
    if (statusPayload.status === 'completed' && statusPayload.result) {
      return transformScreenerResponse(statusPayload.result);
    }
    if (statusPayload.status === 'error' || statusPayload.status === 'cancelled') {
      throw new Error(statusPayload.error || 'Screener run failed');
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
    delayMs = Math.min(delayMs * 1.5, POLL_MAX_DELAY_MS);
  }

  throw new Error('Screener run timed out. Please try again.');
}
