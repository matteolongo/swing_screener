export type ProbeStatus = 'ok' | 'degraded' | 'down' | 'not_configured';
export type SourceRole = 'primary' | 'fallback' | 'enrichment';

export interface ProbeResultAPI {
  id: string;
  status: ProbeStatus;
  latency_ms: number | null;
  detail: string | null;
  sample: Record<string, unknown> | null;
  error: string | null;
  checked_at?: string | null;
}

export type CircuitState = 'closed' | 'open' | 'half_open';

export interface CircuitStateAPI {
  state: CircuitState;
  consecutive_failures: number;
  open_until: string | null;
  last_success_at: string | null;
  last_error: string | null;
}

export interface DataSourceAPI {
  id: string;
  display_name: string;
  domain: string;
  role: SourceRole;
  requires: string | null;
  configured: boolean;
  probeable: boolean;
  canary_market: string | null;
  note: string | null;
  last_probe: ProbeResultAPI | null;
  circuit?: CircuitStateAPI | null;
  in_use?: boolean | null;
}

export interface DataSourcesInventoryAPI {
  sources: DataSourceAPI[];
}

export interface FallbackEventAPI {
  ts: string;
  domain: string;
  from_provider: string;
  reason: string;
  fell_back_to: string | null;
  tickers: string[];
  stale_asof: string | null;
}

export interface FallbackEventsAPI {
  events: FallbackEventAPI[];
}

export interface ProbeResult {
  id: string;
  status: ProbeStatus;
  latencyMs?: number;
  detail?: string;
  sample?: Record<string, unknown>;
  error?: string;
  /** When the probe ran (server time). Probe results live in API process memory. */
  checkedAt?: string;
}

export interface DataSource {
  id: string;
  displayName: string;
  domain: string;
  role: SourceRole;
  requires?: string;
  configured: boolean;
  probeable: boolean;
  canaryMarket?: string;
  note?: string;
  lastProbe?: ProbeResult;
  /** Runtime circuit breaker; absent for sources without one. */
  circuit?: {
    state: CircuitState;
    openUntil?: string;
    lastSuccessAt?: string;
    lastError?: string;
  };
  /** market_data only: true for the provider the screener uses, false for alternatives. */
  inUse?: boolean;
}

export interface FallbackEvent {
  ts: string;
  domain: string;
  fromProvider: string;
  reason: string;
  fellBackTo?: string;
  tickers: string[];
  staleAsof?: string;
}

export function transformProbeResult(api: ProbeResultAPI): ProbeResult {
  return {
    id: api.id,
    status: api.status,
    latencyMs: api.latency_ms ?? undefined,
    detail: api.detail ?? undefined,
    sample: api.sample ?? undefined,
    error: api.error ?? undefined,
    checkedAt: api.checked_at ?? undefined,
  };
}

export function transformDataSource(api: DataSourceAPI): DataSource {
  return {
    id: api.id,
    displayName: api.display_name,
    domain: api.domain,
    role: api.role,
    requires: api.requires ?? undefined,
    configured: api.configured,
    probeable: api.probeable,
    canaryMarket: api.canary_market ?? undefined,
    note: api.note ?? undefined,
    lastProbe: api.last_probe ? transformProbeResult(api.last_probe) : undefined,
    circuit: api.circuit
      ? {
        state: api.circuit.state,
        openUntil: api.circuit.open_until ?? undefined,
        lastSuccessAt: api.circuit.last_success_at ?? undefined,
        lastError: api.circuit.last_error ?? undefined,
      }
      : undefined,
    inUse: api.in_use ?? undefined,
  };
}

export function transformFallbackEvent(api: FallbackEventAPI): FallbackEvent {
  return {
    ts: api.ts,
    domain: api.domain,
    fromProvider: api.from_provider,
    reason: api.reason,
    fellBackTo: api.fell_back_to ?? undefined,
    tickers: api.tickers ?? [],
    staleAsof: api.stale_asof ?? undefined,
  };
}
