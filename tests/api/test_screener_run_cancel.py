from __future__ import annotations

import threading

from fastapi.testclient import TestClient

import api.services.screener_service as screener_service
from api.main import app
from api.models.screener import ScreenerResponse
from api.services.run_jobs import ScreenerRunManager, report_job_phase


def _response() -> ScreenerResponse:
    return ScreenerResponse(candidates=[], asof_date="2026-02-26", total_screened=0, data_freshness="final_close", warnings=[])


def test_job_reports_phase_and_stops_at_next_checkpoint_when_cancelled(tmp_path):
    in_download = threading.Event()
    release = threading.Event()
    reached_signals: list[bool] = []

    def run_fn():
        report_job_phase("market_data")
        in_download.set()
        release.wait(5)
        report_job_phase("signals")
        reached_signals.append(True)
        return _response()

    manager = ScreenerRunManager(jobs_dir=tmp_path)
    job_id = manager.start_job(run_fn=run_fn)
    assert in_download.wait(5)
    assert manager.get_job(job_id).phase == "market_data"

    assert manager.cancel_job(job_id) is True
    release.set()
    for _ in range(100):
        job = manager.get_job(job_id)
        if job.status == "cancelled":
            break
        threading.Event().wait(0.05)

    assert job.status == "cancelled"
    assert job.error == "Cancelled by user."
    assert reached_signals == []
    assert manager.cancel_job(job_id) is False  # already terminal


def test_report_job_phase_is_a_no_op_outside_a_job():
    report_job_phase("signals")


def test_ui_can_request_async_mode_and_cancel_endpoint_returns_status(monkeypatch):
    monkeypatch.delenv("SCREENER_RUN_MODE", raising=False)
    monkeypatch.delenv("DYNO", raising=False)
    gate = threading.Event()

    def fake_run(self, request, strategy_override=None, run_policy=None):
        gate.wait(5)
        report_job_phase("signals")
        return _response()

    monkeypatch.setattr(screener_service.ScreenerService, "run_screener", fake_run)
    client = TestClient(app)

    launch = client.post("/api/screener/run?mode=async", json={"tickers": ["CANCELME"], "top": 1})
    assert launch.status_code == 202
    job_id = launch.json()["job_id"]

    cancel = client.post(f"/api/screener/run/{job_id}/cancel")
    assert cancel.status_code == 200
    gate.set()
    status = None
    for _ in range(100):
        status = client.get(f"/api/screener/run/{job_id}").json()
        if status["status"] in {"cancelled", "completed", "error"}:
            break
        threading.Event().wait(0.05)
    assert status["status"] == "cancelled"
    assert client.post("/api/screener/run/missing-job/cancel").status_code == 404
