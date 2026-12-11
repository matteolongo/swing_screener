"""Data source diagnostics endpoints (read-only)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from api.dependencies import get_datasources_service
from api.models.datasources import (
    CircuitStateOut, DataSourcesInventoryOut, SourceDescriptorOut, ProbeResultOut,
    FallbackEventsOut, FallbackEventOut,
)
from api.services.datasources_service import DatasourcesService
from swing_screener.config import BrokerConfig
from swing_screener.data.circuit_breaker import find_breaker

router = APIRouter(tags=["datasources"])


def _descriptor_out(descriptor, last_probe, active_market_provider: str | None = None) -> SourceDescriptorOut:
    payload = descriptor.to_dict()
    if descriptor.domain == "market_data" and active_market_provider:
        payload["in_use"] = descriptor.id == active_market_provider
    payload["last_probe"] = ProbeResultOut(**last_probe.to_dict()) if last_probe else None
    breaker = find_breaker(descriptor.id)
    payload["circuit"] = CircuitStateOut(**breaker.snapshot()) if breaker else None
    return SourceDescriptorOut(**payload)


@router.get("", response_model=DataSourcesInventoryOut)
def get_inventory(service: DatasourcesService = Depends(get_datasources_service)) -> DataSourcesInventoryOut:
    try:
        active = BrokerConfig.from_env().provider
    except ValueError:  # invalid SWING_SCREENER_PROVIDER: show roles without an "in use" claim
        active = None
    sources = [_descriptor_out(d, p, active) for d, p in service.inventory_with_probes()]
    return DataSourcesInventoryOut(sources=sources)


@router.post("/probe", response_model=list[ProbeResultOut])
def probe_all(service: DatasourcesService = Depends(get_datasources_service)) -> list[ProbeResultOut]:
    return [ProbeResultOut(**r.to_dict()) for r in service.probe_all()]


@router.post("/{source_id}/probe", response_model=ProbeResultOut)
def probe_one(source_id: str, service: DatasourcesService = Depends(get_datasources_service)) -> ProbeResultOut:
    return ProbeResultOut(**service.probe_one(source_id).to_dict())


@router.get("/events", response_model=FallbackEventsOut)
def get_events(
    limit: int = Query(default=100, ge=1, le=200),
    service: DatasourcesService = Depends(get_datasources_service),
) -> FallbackEventsOut:
    return FallbackEventsOut(events=[FallbackEventOut(**e.to_dict()) for e in service.events(limit)])
