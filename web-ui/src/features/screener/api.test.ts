import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runScreener, toScreenerRequestPayload } from './api';
import { useScanActivity } from './scanActivity';

const launchResponse = {
  ok: true,
  status: 202,
  json: async () => ({ job_id: 'job-1', status: 'queued' }),
};

const statusResponse = (status: string, result: unknown = null, error: string | null = null, phase: string | null = null) => ({
  ok: true,
  status: 200,
  json: async () => ({ job_id: 'job-1', status, result, error, phase }),
  text: async () => JSON.stringify({ job_id: 'job-1', status, result, error, phase }),
});

const emptyResult = {
  candidates: [],
  asof_date: '2026-06-09',
  total_screened: 0,
  data_freshness: 'final_close',
  warnings: [],
};

describe('runScreener async polling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  const PENDING_KEY = 'swing-screener:pending-screener-run';
  const request = { universe: 'broad_market_stocks', top: 5 };
  const requestKey = JSON.stringify(toScreenerRequestPayload(request));
  const isLaunch = (url: string) => String(url).endsWith('/run?mode=async');

  it('follows the job launched before a reload instead of starting a new scan', async () => {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ jobId: 'job-1', requestKey, launchedAt: Date.now() }));
    const fetchMock = vi.fn(async (url: string) => {
      if (isLaunch(url)) return launchResponse;
      return statusResponse('completed', emptyResult);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await runScreener(request);

    expect(result.asofDate).toBe('2026-06-09');
    expect(fetchMock.mock.calls.some(([url]) => isLaunch(url))).toBe(false);
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('launches a new scan when the remembered job is gone', async () => {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ jobId: 'gone', requestKey, launchedAt: Date.now() }));
    const fetchMock = vi.fn(async (url: string) => {
      if (isLaunch(url)) return launchResponse;
      if (String(url).includes('/run/gone')) {
        return { ok: false, status: 404, json: async () => ({ detail: 'not found' }), text: async () => '{"detail":"not found"}' };
      }
      return statusResponse('completed', emptyResult);
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await runScreener(request);

    expect(result.asofDate).toBe('2026-06-09');
    expect(fetchMock.mock.calls.filter(([url]) => isLaunch(url))).toHaveLength(1);
  });

  it('ignores a remembered job for a different request or older than the polling budget', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (isLaunch(url)) return launchResponse;
      return statusResponse('completed', emptyResult);
    });
    vi.stubGlobal('fetch', fetchMock);

    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ jobId: 'other', requestKey: '{"universe":"x"}', launchedAt: Date.now() }));
    await runScreener(request);
    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ jobId: 'old', requestKey, launchedAt: Date.now() - 31 * 60 * 1000 }));
    await runScreener(request);

    expect(fetchMock.mock.calls.filter(([url]) => isLaunch(url))).toHaveLength(2);
    expect(fetchMock.mock.calls.some(([url]) => /\/run\/(other|old)/.test(String(url)))).toBe(false);
  });

  it('remembers the launched job until its outcome is observed', async () => {
    let seenDuringPoll: string | null = null;
    const fetchMock = vi.fn(async (url: string) => {
      if (isLaunch(url)) return launchResponse;
      seenDuringPoll = window.localStorage.getItem(PENDING_KEY);
      return statusResponse('completed', emptyResult);
    });
    vi.stubGlobal('fetch', fetchMock);

    await runScreener(request);

    expect(JSON.parse(seenDuringPoll ?? '{}')).toMatchObject({ jobId: 'job-1', requestKey });
    expect(window.localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('keeps polling past two minutes for long backend runs', async () => {
    const start = Date.now();
    const fourMinutes = 4 * 60 * 1000;
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith('/run?mode=async')) return launchResponse;
      return Date.now() - start >= fourMinutes
        ? statusResponse('completed', emptyResult)
        : statusResponse('running');
    });
    vi.stubGlobal('fetch', fetchMock);

    const resultPromise = runScreener({ universe: 'broad_market_stocks', top: 5 });
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    const result = await resultPromise;

    expect(result.asofDate).toBe('2026-06-09');
    expect(result.candidates).toEqual([]);
  });

  it('rejects once the overall polling budget is exhausted', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith('/run?mode=async')) return launchResponse;
      return statusResponse('running');
    });
    vi.stubGlobal('fetch', fetchMock);

    const resultPromise = runScreener({ universe: 'broad_market_stocks', top: 5 });
    const expectation = expect(resultPromise).rejects.toThrow(/timed out/i);
    await vi.advanceTimersByTimeAsync(31 * 60 * 1000);
    await expectation;
  });

  it('surfaces backend job errors', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith('/run?mode=async')) return launchResponse;
      return statusResponse('error', null, 'boom');
    });
    vi.stubGlobal('fetch', fetchMock);

    const resultPromise = runScreener({ universe: 'broad_market_stocks', top: 5 });
    const expectation = expect(resultPromise).rejects.toThrow('boom');
    await vi.advanceTimersByTimeAsync(1000);
    await expectation;
  });

  it('publishes the server phase while running and clears it at the end', async () => {
    let polls = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith('/run?mode=async')) return launchResponse;
      polls += 1;
      return polls < 2
        ? statusResponse('running', null, null, 'market_data')
        : statusResponse('completed', emptyResult);
    });
    vi.stubGlobal('fetch', fetchMock);

    const resultPromise = runScreener({ universe: 'broad_market_stocks', top: 5 });
    expect(useScanActivity.getState().activeRuns).toBe(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(useScanActivity.getState().phase).toBe('market_data');
    await vi.advanceTimersByTimeAsync(2000);
    await resultPromise;

    expect(useScanActivity.getState()).toMatchObject({ activeRuns: 0, phase: null, cancel: null });
  });

  it('cancel aborts polling and asks the server to stop the job', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).endsWith('/run?mode=async')) return launchResponse;
      return statusResponse('running');
    });
    vi.stubGlobal('fetch', fetchMock);

    const resultPromise = runScreener({ universe: 'broad_market_stocks', top: 5 });
    const expectation = expect(resultPromise).rejects.toThrow(/cancelled/i);
    await vi.advanceTimersByTimeAsync(10);
    useScanActivity.getState().cancel?.();
    await vi.advanceTimersByTimeAsync(2000);
    await expectation;

    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/screener/run/job-1/cancel'))).toBe(true);
    expect(useScanActivity.getState().activeRuns).toBe(0);
  });

  it('times out a synchronous request that never returns', async () => {
    vi.stubGlobal('fetch', vi.fn((_url, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));
    const request = runScreener({ tickers: ['AAPL'] });
    const expectation = expect(request).rejects.toThrow(/timed out/i);

    await vi.advanceTimersByTimeAsync(31 * 60 * 1000);

    await expectation;
  });
});
