import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import SourceCard from './SourceCard';
import FallbackFeed from './FallbackFeed';
import { t } from '@/i18n/t';
import { formatDateTime } from '@/utils/formatters';
import type { DataSource } from '@/features/datasources/types';

const base: DataSource = {
  id: 'polygon',
  displayName: 'Polygon',
  domain: 'market_data',
  role: 'fallback',
  configured: true,
  probeable: true,
};

describe('SourceCard', () => {
  it('labels the selected market-data provider "In use" and the others as alternatives', () => {
    const { rerender } = render(<SourceCard source={{ ...base, role: 'primary', inUse: true }} onTest={() => {}} testing={false} />);
    expect(screen.getByText(t('datasources.roleInUse'))).toBeInTheDocument();

    rerender(<SourceCard source={{ ...base, role: 'primary', inUse: false }} onTest={() => {}} testing={false} />);
    expect(screen.getByText(t('datasources.roleAlternative'))).toBeInTheDocument();
    expect(screen.queryByText('primary')).not.toBeInTheDocument();
  });

  it('shows why a probe is down and when it ran', () => {
    render(
      <SourceCard
        source={{
          ...base,
          lastProbe: { id: 'polygon', status: 'down', error: 'HTTP 403 forbidden', checkedAt: '2026-11-12T21:05:00+00:00' },
        }}
        onTest={() => {}}
        testing={false}
      />,
    );

    expect(screen.getByText(t('datasources.status.down'), { exact: false })).toBeInTheDocument();
    expect(screen.getByText(t('datasources.probeError', { message: 'HTTP 403 forbidden' }))).toBeInTheDocument();
    expect(
      screen.getByText(t('datasources.checkedAt', { time: formatDateTime('2026-11-12T21:05:00+00:00') })),
    ).toBeInTheDocument();
  });

  it('shows an open circuit as paused with retry time, last error and last success', () => {
    render(
      <SourceCard
        source={{
          ...base,
          circuit: {
            state: 'open', openUntil: '2026-12-10T22:01:00+00:00',
            lastSuccessAt: '2026-12-10T21:50:00+00:00', lastError: 'empty result for 100 tickers',
          },
        }}
        onTest={() => {}}
        testing={false}
      />,
    );

    expect(screen.getByText(t('datasources.circuitOpen', { time: formatDateTime('2026-12-10T22:01:00+00:00') }))).toBeInTheDocument();
    expect(screen.getByText(t('datasources.probeError', { message: 'empty result for 100 tickers' }))).toBeInTheDocument();
    expect(screen.getByText(t('datasources.lastSuccess', { time: formatDateTime('2026-12-10T21:50:00+00:00') }))).toBeInTheDocument();
  });

  it('says nothing about a closed circuit', () => {
    render(<SourceCard source={{ ...base, circuit: { state: 'closed' } }} onTest={() => {}} testing={false} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('omits the error line for a healthy probe', () => {
    render(<SourceCard source={{ ...base, lastProbe: { id: 'polygon', status: 'ok' } }} onTest={() => {}} testing={false} />);

    const errorPrefix = t('datasources.probeError', { message: '' }).trim();
    expect(screen.queryByText((content) => content.startsWith(errorPrefix))).not.toBeInTheDocument();
  });
});

describe('FallbackFeed', () => {
  it('shows when each fallback happened', () => {
    const ts = '2026-11-12T20:00:00+00:00';
    render(<FallbackFeed events={[{ ts, domain: 'market_data', fromProvider: 'yfinance', reason: 'stale_cache', tickers: [] }]} />);

    expect(screen.getByText(formatDateTime(ts))).toHaveAttribute('dateTime', ts);
  });
});
