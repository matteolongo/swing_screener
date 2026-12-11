"""Screener models."""

from __future__ import annotations

import datetime as dt
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from api.models.recommendation import Recommendation
from swing_screener.data.currencies import (
    get_currency_definition,
    supported_currency_codes,
)
from swing_screener.data.symbol_pool import TaxonomyFilterSpec
from swing_screener.fundamentals.models import FundamentalSnapshot
from swing_screener.recommendation.models import DecisionSummary


class PriceHistoryPoint(BaseModel):
    date: str
    close: float
    open: float | None = None
    high: float | None = None
    low: float | None = None
    volume: float | None = None


class CandlePatternOut(BaseModel):
    bar_index: int
    date: str
    name: str
    direction: str
    key_level: float
    context: str
    volume_ratio: Optional[float] = None
    bar_pressure: Optional[float] = None
    volume_confirmed: Optional[bool] = None


SameSymbolMode = Literal["NEW_ENTRY", "ADD_ON", "MANAGE_ONLY", "RE_ENTRY", "SCALE_BACK"]

ExecutionEligibilityMode = Literal["ready", "pending_pullback"]
ExecutionEligibilityReason = Literal[
    "skip_guidance",
    "workflow_not_actionable",
    "approval_missing",
    "data_not_current",
    "plan_incomplete",
    "plan_invalid",
    "held_symbol_not_add_on",
]


class ExecutionEligibilityOut(BaseModel):
    allowed: bool
    mode: ExecutionEligibilityMode | None = None
    reason: ExecutionEligibilityReason | None = None

    @model_validator(mode="after")
    def validate_discriminator(self) -> "ExecutionEligibilityOut":
        if self.allowed and (self.mode is None or self.reason is not None):
            raise ValueError("allowed eligibility requires mode and forbids reason")
        if not self.allowed and (self.reason is None or self.mode is not None):
            raise ValueError("blocked eligibility requires reason and forbids mode")
        return self


class CanonicalOrderDraftOut(BaseModel):
    order_type: Literal["BUY_LIMIT", "BUY_STOP"]
    entry: float
    stop: float
    target: float
    shares: int
    rr: float
    quote_currency: str
    approval_token: str | None = None


class SameSymbolCandidateContext(BaseModel):
    mode: SameSymbolMode
    position_id: Optional[str] = None
    current_position_entry: Optional[float] = None
    current_position_stop: Optional[float] = None
    fresh_setup_stop: Optional[float] = None
    execution_stop: Optional[float] = None
    pending_entry_exists: bool = False
    add_on_count: int = 0
    max_add_ons: Optional[int] = None
    reason: str = ""


class ScreenerCandidate(BaseModel):
    ticker: str
    approval_token: Optional[str] = None
    currency: str = "UNKNOWN"
    exchange_mic: Optional[str] = None
    instrument_type: Optional[str] = None
    is_otc: Optional[bool] = None
    name: Optional[str] = None
    sector: Optional[str] = None
    last_bar: Optional[str] = None
    data_status: Literal["current", "stale", "intraday", "unknown"] = "unknown"
    data_asof: Optional[str] = None
    degraded_reasons: list[str] = Field(default_factory=list)
    close: float
    sma_20: Optional[float] = None
    sma_50: Optional[float] = None
    sma_200: Optional[float] = None
    atr: float
    momentum_6m: float
    momentum_12m: float
    rel_strength: float
    sector_rs: Optional[float] = None
    score: float
    confidence: float
    rank: int
    technical_rank: Optional[int] = None
    confidence_rank: Optional[int] = None
    priority_rank: Optional[int] = None
    fundamentals_coverage_status: Optional[str] = None
    fundamentals_freshness_status: Optional[str] = None
    fundamentals_summary: Optional[str] = None
    fundamentals_asof: Optional[str] = None
    intelligence_asof: Optional[str] = None
    data_source_summary: dict[str, Any] = Field(default_factory=dict)
    # Plan + recommendation fields (education-first)
    signal: Optional[str] = None
    entry: Optional[float] = None
    stop: Optional[float] = None
    target: Optional[float] = None
    rr: Optional[float] = None
    shares: Optional[int] = None
    quote_currency: str = Field(
        default="UNKNOWN",
        description="Currency of entry/stop/target/share-derived money fields",
    )
    account_currency: str = Field(
        default="UNKNOWN",
        description="Configured account base currency",
    )
    entry_quote: Optional[float] = None
    stop_quote: Optional[float] = None
    target_quote: Optional[float] = None
    risk_per_share_quote: Optional[float] = None
    position_size_quote: Optional[float] = None
    risk_quote: Optional[float] = None
    position_size_account: Optional[float] = None
    risk_account: Optional[float] = None
    position_size_usd: Optional[float] = Field(
        default=None,
        deprecated=True,
        description="Deprecated USD-only alias; use position_size_quote or position_size_account",
    )
    risk_usd: Optional[float] = Field(
        default=None,
        deprecated=True,
        description="Deprecated USD-only alias; use risk_quote or risk_account",
    )
    risk_pct: Optional[float] = None
    recommendation: Optional[Recommendation] = None
    price_history: list[PriceHistoryPoint] = Field(default_factory=list)
    benchmark_price_history: list[PriceHistoryPoint] = Field(default_factory=list)
    suggested_order_type: Optional[str] = None
    suggested_order_price: Optional[float] = None
    execution_note: Optional[str] = None
    same_symbol: Optional[SameSymbolCandidateContext] = None
    execution_eligibility: ExecutionEligibilityOut | None = None
    canonical_order_draft: CanonicalOrderDraftOut | None = None
    decision_summary: Optional[DecisionSummary] = None
    fundamentals_snapshot: Optional[FundamentalSnapshot] = Field(
        default=None, exclude=True
    )
    raw_technical_rank: Optional[int] = None
    combined_priority_score: Optional[float] = None
    sma20_slope: Optional[float] = None
    sma50_slope: Optional[float] = None
    consolidation_tightness: Optional[float] = None
    close_location_in_range: Optional[float] = None
    above_breakout_extension: Optional[float] = None
    breakout_volume_confirmation: Optional[bool] = None
    dist_52w_high_pct: Optional[float] = None
    near_52w_high: Optional[bool] = None
    weekly_trend: Optional[Literal["up", "down", "neutral"]] = None
    volume_ratio: Optional[float] = None
    avg_daily_volume_eur: Optional[float] = None
    symbol_change_pct: Optional[float] = None
    benchmark_outperformance_pct: Optional[float] = None
    days_to_earnings: Optional[int] = None
    sector_rotation_context: Optional[dict] = None
    patterns: list[CandlePatternOut] = Field(default_factory=list)
    pattern_stop: float | None = None
    pattern_stop_reason: str | None = None

    @field_validator("currency", "quote_currency", "account_currency")
    @classmethod
    def validate_currency(cls, value: str) -> str:
        normalized = str(value).strip().upper()
        return (
            normalized
            if normalized == "UNKNOWN"
            else get_currency_definition(normalized).code
        )


class TaxonomyFilter(BaseModel):
    region: Optional[list[str]] = None
    market_cap_tier: Optional[list[str]] = None
    sector: Optional[list[str]] = None
    index_memberships: Optional[list[str]] = None
    # Coarse equity/etf (always populated from the instrument master); the Type
    # chip writes this. instrument_type_detail (etf_sector, …) is enrichment-
    # dependent and used only for granular ETF refinement.
    instrument_type: Optional[list[str]] = None
    instrument_type_detail: Optional[list[str]] = None
    provider: Optional[list[str]] = None
    currency: Optional[list[str]] = None
    exchange_mics: Optional[list[str]] = None
    liquidity_tier: Optional[list[str]] = None

    def to_spec(self) -> TaxonomyFilterSpec:
        def _t(v: Optional[list[str]]) -> Optional[tuple[str, ...]]:
            return tuple(v) if v else None

        return TaxonomyFilterSpec(
            region=_t(self.region),
            market_cap_tier=_t(self.market_cap_tier),
            sector=_t(self.sector),
            index_memberships=_t(self.index_memberships),
            instrument_type=_t(self.instrument_type),
            instrument_type_detail=_t(self.instrument_type_detail),
            provider=_t(self.provider),
            currency=_t(self.currency),
            exchange_mics=_t(self.exchange_mics),
            liquidity_tier=_t(self.liquidity_tier),
        )


class ScreenerRequest(BaseModel):
    universe: Optional[str] = Field(
        default=None,
        description=(
            "DEPRECATED alias: resolves to taxonomy_filter.index_memberships=[universe]. "
            "Removed in a later release."
        ),
    )
    tickers: Optional[list[str]] = Field(
        default=None, description="Explicit ticker list"
    )
    top: Optional[int] = Field(
        default=20, ge=1, le=200, description="Max candidates to return"
    )
    strategy_id: Optional[str] = Field(
        default=None, description="Strategy id to use (defaults to active)"
    )
    asof_date: Optional[str] = Field(
        default=None, description="Date for screening (YYYY-MM-DD)"
    )
    min_price: Optional[float] = Field(
        default=5.0, ge=0, description="Minimum stock price"
    )
    max_price: Optional[float] = Field(
        default=500.0, gt=0, description="Maximum stock price"
    )
    currencies: Optional[list[str]] = Field(
        default=None,
        description="Allowed currencies (e.g., ['USD'], ['EUR'], ['USD','EUR'])",
    )
    exchange_mics: Optional[list[str]] = Field(
        default=None,
        description="Allowed exchange MICs (e.g., ['XAMS'], ['XNYS','XNAS'])",
    )
    include_otc: Optional[bool] = Field(
        default=None,
        description="Whether to include OTC listings (XOTC). Defaults to true.",
    )
    include_held: Optional[bool] = Field(
        default=False,
        description=(
            "Keep manage-only candidates for symbols with an open position instead "
            "of suppressing them. Used to compute live analysis for a held position."
        ),
    )
    instrument_types: Optional[list[str]] = Field(
        default=None,
        description="Allowed instrument types (e.g., ['equity'], ['etf'])",
    )
    breakout_lookback: Optional[int] = Field(
        default=None, gt=0, description="Breakout lookback window"
    )
    pullback_ma: Optional[int] = Field(
        default=None, gt=0, description="Pullback MA window"
    )
    min_history: Optional[int] = Field(
        default=None, gt=0, description="Minimum bars required for signals"
    )
    require_weekly_uptrend: Optional[bool] = Field(
        default=None,
        description="Require weekly uptrend (close > sma20 > sma50 on weekly bars)",
    )
    force_refresh: bool = Field(
        default=False,
        description="Bypass the per-symbol eval cache and recompute all symbols",
    )
    taxonomy_filter: Optional[TaxonomyFilter] = Field(
        default=None,
        description="Taxonomy pre-filter applied to the unified symbol pool.",
    )
    preset: Optional[str] = Field(
        default=None,
        description="Named taxonomy preset id (config/taxonomy_presets.yaml).",
    )

    @field_validator("asof_date")
    @classmethod
    def validate_asof_date(cls, value: Optional[str]) -> Optional[str]:
        if value is None or not str(value).strip():
            return None
        text = str(value).strip()
        try:
            parsed = dt.date.fromisoformat(text)
        except ValueError as exc:
            raise ValueError(
                "asof_date must be a calendar date in YYYY-MM-DD format"
            ) from exc
        if parsed.isoformat() != text:
            raise ValueError("asof_date must be a calendar date in YYYY-MM-DD format")
        return text

    @field_validator("currencies")
    @classmethod
    def validate_currencies(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        cleaned = [str(v).strip().upper() for v in values if str(v).strip()]
        if not cleaned:
            return ["USD", "EUR"]
        supported = frozenset(supported_currency_codes())
        invalid = [v for v in cleaned if v not in supported]
        if invalid:
            raise ValueError(f"Unsupported currency codes: {', '.join(invalid)}")
        return list(dict.fromkeys(cleaned))

    @field_validator("exchange_mics")
    @classmethod
    def validate_exchange_mics(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        cleaned = [str(v).strip().upper() for v in values if str(v).strip()]
        return list(dict.fromkeys(cleaned)) or None

    @field_validator("instrument_types")
    @classmethod
    def validate_instrument_types(
        cls, values: Optional[list[str]]
    ) -> Optional[list[str]]:
        if values is None:
            return None
        cleaned = [str(v).strip().lower() for v in values if str(v).strip()]
        invalid = [v for v in cleaned if v not in {"equity", "etf"}]
        if invalid:
            raise ValueError(f"Unsupported instrument types: {', '.join(invalid)}")
        return list(dict.fromkeys(cleaned)) or None


class ScreenerResponse(BaseModel):
    candidates: list[ScreenerCandidate]
    asof_date: str
    total_screened: int = Field(
        description=(
            "Resolved candidate ticker count after request/taxonomy filters, "
            "excluding benchmark and sector context symbols."
        )
    )
    total_with_market_data: int = Field(
        default=0,
        ge=0,
        description="Candidate tickers with downloaded close data.",
    )
    total_ranked_candidates: int = Field(
        default=0,
        ge=0,
        description=(
            "Candidate rows produced by the technical ranking stage before "
            "same-symbol, earnings, combined-priority, and final top-N trimming."
        ),
    )
    total_returned_candidates: int = Field(
        default=0,
        ge=0,
        description="Final candidate rows returned in this response.",
    )
    benchmark_ticker: Optional[str] = None
    benchmark_change_pct: Optional[float] = None
    benchmark_last_bar: Optional[str] = None
    data_freshness: str = "final_close"
    warnings: list[str] = Field(default_factory=list)
    same_symbol_suppressed_count: int = 0
    same_symbol_add_on_count: int = 0


class ScreenerRunLaunchResponse(BaseModel):
    job_id: str
    status: Literal["queued", "running", "completed", "error", "cancelled"]
    created_at: str
    updated_at: str


class ScreenerRunStatusResponse(BaseModel):
    job_id: str
    status: Literal["queued", "running", "completed", "error", "cancelled"]
    result: Optional[ScreenerResponse] = None
    error: Optional[str] = None
    created_at: str
    updated_at: str
    phase: Optional[str] = None
