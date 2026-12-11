"""Pydantic response models for the Data Sources diagnostics API (snake_case)."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel


class ProbeResultOut(BaseModel):
    id: str
    status: Literal["ok", "degraded", "down", "not_configured"]
    latency_ms: Optional[float] = None
    detail: Optional[str] = None
    sample: Optional[dict] = None
    error: Optional[str] = None
    checked_at: Optional[str] = None


class CircuitStateOut(BaseModel):
    state: Literal["closed", "open", "half_open"]
    consecutive_failures: int
    open_until: Optional[str] = None
    last_success_at: Optional[str] = None
    last_error: Optional[str] = None


class SourceDescriptorOut(BaseModel):
    id: str
    display_name: str
    domain: str
    role: Literal["primary", "fallback", "enrichment"]
    requires: Optional[str] = None
    configured: bool
    probeable: bool
    canary_market: Optional[str] = None
    note: Optional[str] = None
    last_probe: Optional[ProbeResultOut] = None
    circuit: Optional[CircuitStateOut] = None
    # market_data only: whether this is the provider the screener uses (SWING_SCREENER_PROVIDER).
    in_use: Optional[bool] = None


class DataSourcesInventoryOut(BaseModel):
    sources: list[SourceDescriptorOut]


class FallbackEventOut(BaseModel):
    ts: str
    domain: str
    from_provider: str
    reason: str
    fell_back_to: Optional[str] = None
    tickers: list[str] = []
    stale_asof: Optional[str] = None


class FallbackEventsOut(BaseModel):
    events: list[FallbackEventOut]
