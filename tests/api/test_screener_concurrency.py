"""T-001: concurrent scans must not race on yfinance or run twice."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import threading
import time

import pandas as pd
import pytest
from fastapi.testclient import TestClient

import api.routers.screener as screener_router
import api.services.screener_service as screener_service_module
from api.dependencies import get_screener_history_repo, get_screener_service
from api.main import app
from api.models.screener import ScreenerRequest, ScreenerResponse
from api.services.run_jobs import ScreenerRunManager
from api.services.screener_service import ScreenerService
from api.services.single_flight import SingleFlight
import swing_screener.data.providers.yfinance_provider as yf_provider_module
from swing_screener.data.providers.yfinance_provider import YfinanceProvider


def _response(total: int = 7) -> ScreenerResponse:
    return ScreenerResponse(
        candidates=[], asof_date="2026-12-10", total_screened=total,
        data_freshness="final_close", warnings=[],
    )


def test_yfinance_downloads_never_overlap(monkeypatch, tmp_path):
    active = 0
    overlaps = 0
    guard = threading.Lock()

    def fake_download(*args, **kwargs):
        nonlocal active, overlaps
        with guard:
            active += 1
            overlaps += active > 1
        time.sleep(0.05)
        with guard:
            active -= 1
        return pd.DataFrame()

    monkeypatch.setattr(yf_provider_module.yf, "download", fake_download)
    provider = YfinanceProvider(cache_dir=str(tmp_path))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda _: provider._download_raw(["AAA"], "2026-01-01", None), range(4)))
    assert overlaps == 0


def test_single_flight_shares_result_and_exception():
    flight: SingleFlight[int] = SingleFlight()
    started, release = threading.Event(), threading.Event()
    calls = 0

    def slow() -> int:
        nonlocal calls
        calls += 1
        started.set()
        release.wait(5)
        return 42

    with ThreadPoolExecutor(max_workers=2) as pool:
        leader = pool.submit(flight.do, "k", slow)
        started.wait(5)
        follower = pool.submit(flight.do, "k", slow)
        time.sleep(0.05)
        release.set()
        assert leader.result(5) == (42, False)
        assert follower.result(5) == (42, True)
    assert calls == 1

    def boom() -> int:
        raise RuntimeError("provider down")

    with pytest.raises(RuntimeError):
        flight.do("k", boom)
    assert flight.do("k", lambda: 1) == (1, False)


class _FakeService:
    def __init__(self) -> None:
        self.calls = 0
        self.started = threading.Event()
        self.release = threading.Event()

    def run_key(self, request: ScreenerRequest) -> str:
        return request.model_dump_json()

    def run_screener(self, request: ScreenerRequest) -> ScreenerResponse:
        self.calls += 1
        self.started.set()
        self.release.wait(5)
        return _response()


class _History:
    def __init__(self) -> None:
        self.records = 0

    def record_run(self, *args) -> None:
        self.records += 1


def test_identical_sync_runs_execute_once(monkeypatch):
    monkeypatch.setenv("SCREENER_RUN_MODE", "sync")
    monkeypatch.setattr(screener_router, "_SYNC_RUNS", SingleFlight())
    service, history = _FakeService(), _History()
    app.dependency_overrides[get_screener_service] = lambda: service
    app.dependency_overrides[get_screener_history_repo] = lambda: history
    body = {"tickers": ["AAA"], "top": 1}
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(lambda: TestClient(app).post("/api/screener/run", json=body))
            service.started.wait(5)
            second = pool.submit(lambda: TestClient(app).post("/api/screener/run", json=body))
            time.sleep(0.3)
            service.release.set()
            responses = [first.result(10), second.result(10)]
    finally:
        app.dependency_overrides.pop(get_screener_service, None)
        app.dependency_overrides.pop(get_screener_history_repo, None)
    assert [r.status_code for r in responses] == [200, 200]
    assert responses[0].json() == responses[1].json()
    assert service.calls == 1


class _StrategyRepo:
    def get_active_strategy(self) -> dict:
        return {"id": "default"}


def test_identical_async_launch_joins_active_job(monkeypatch, tmp_path):
    manager = ScreenerRunManager(max_jobs=8, jobs_dir=tmp_path / "jobs")
    monkeypatch.setattr(screener_service_module, "get_screener_run_manager", lambda: manager)
    monkeypatch.setattr(screener_service_module, "_ACTIVE_ASYNC_RUNS", {})
    release = threading.Event()
    calls = 0

    def fake_run(self, request, *args, **kwargs):
        nonlocal calls
        calls += 1
        release.wait(5)
        return _response()

    monkeypatch.setattr(ScreenerService, "run_screener", fake_run)
    service = ScreenerService.__new__(ScreenerService)
    service._strategy_repo = _StrategyRepo()
    request = ScreenerRequest(tickers=["AAA"], top=1)

    first = service.start_run_async(request)
    second = service.start_run_async(request)
    assert second.job_id == first.job_id

    release.set()
    deadline = time.time() + 5
    while manager.get_job(first.job_id).status != "completed" and time.time() < deadline:
        time.sleep(0.01)
    assert manager.get_job(first.job_id).status == "completed"

    third = service.start_run_async(request)
    assert third.job_id != first.job_id
    deadline = time.time() + 5
    while manager.get_job(third.job_id).status != "completed" and time.time() < deadline:
        time.sleep(0.01)
    assert calls == 2
