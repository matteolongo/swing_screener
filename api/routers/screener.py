"""Screener router - Run screener."""
from __future__ import annotations

import logging
import os
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)

from api.models.screener import (
    ScreenerRequest,
    ScreenerResponse,
    ScreenerRunLaunchResponse,
    ScreenerRunStatusResponse,
)
from api.dependencies import get_screener_service, get_screener_history_repo
from api.services.screener_service import ScreenerService
from api.repositories.screener_history_repo import ScreenerHistoryRepository
from api.services.single_flight import SingleFlight

router = APIRouter()

# Identical sync runs in flight at once (e.g. a page reload during a scan)
# share one execution instead of racing on the market-data provider.
_SYNC_RUNS: SingleFlight[ScreenerResponse] = SingleFlight()


def _resolve_screener_run_mode() -> str:
    """
    Resolve screener execution mode.

    Defaults to async on dyno platforms to avoid Heroku H12 request timeouts.
    """
    configured = str(os.getenv("SCREENER_RUN_MODE", "")).strip().lower()
    if configured in {"sync", "async"}:
        return configured
    return "async" if os.getenv("DYNO") else "sync"


def _record_history(history_repo: ScreenerHistoryRepository, result: ScreenerResponse) -> None:
    try:
        tickers = [c.ticker for c in result.candidates]
        if tickers:
            history_repo.record_run(result.asof_date, tickers)
    except Exception:
        logger.warning("Failed to record screener history for run dated %r; ignoring", result.asof_date, exc_info=True)


@router.post(
    "/run",
    response_model=ScreenerResponse,
    responses={202: {"model": ScreenerRunLaunchResponse}},
)
def run_screener(
    request: ScreenerRequest,
    service: ScreenerService = Depends(get_screener_service),
    history_repo: ScreenerHistoryRepository = Depends(get_screener_history_repo),
    mode: Optional[Literal["sync", "async"]] = Query(None),
):
    """Run screener sync (in the threadpool) or launch async job depending on mode.

    ``mode=async`` lets the UI ask for a job so it can show progress and cancel.
    """
    if (mode or _resolve_screener_run_mode()) == "async":
        launch = service.start_run_async(
            request,
            on_complete=lambda result: _record_history(history_repo, result),
        )
        return JSONResponse(status_code=202, content=launch.model_dump())

    def _run() -> ScreenerResponse:
        result = service.run_screener(request)
        _record_history(history_repo, result)
        return result

    result, joined = _SYNC_RUNS.do(service.run_key(request), _run)
    if joined:
        logger.info("Screener run joined an identical run already in progress")
    return result


@router.get("/run/{job_id}", response_model=ScreenerRunStatusResponse)
def get_run_status(
    job_id: str,
    service: ScreenerService = Depends(get_screener_service),
):
    """Get background screener run status."""
    return service.get_run_status(job_id)


@router.post("/run/{job_id}/cancel", response_model=ScreenerRunStatusResponse)
def cancel_run(
    job_id: str,
    service: ScreenerService = Depends(get_screener_service),
):
    """Stop an active screener run at its next phase or chunk boundary."""
    return service.cancel_run(job_id)
