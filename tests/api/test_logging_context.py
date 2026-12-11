from __future__ import annotations

import logging
import threading

from api.request_context import RequestIdLogFilter, _request_id, current_request_id
from api.services.run_jobs import ScreenerRunManager


def test_uvicorn_loggers_share_the_root_format_with_request_id():
    import api.main as main

    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        assert logging.getLogger(name).handlers == []
        assert logging.getLogger(name).propagate is True

    record = logging.LogRecord(
        "uvicorn.access", logging.INFO, __file__, 1,
        '%s - "%s %s HTTP/%s" %d', ("127.0.0.1:5000", "GET", "/api/health", "1.1", 200), None,
    )
    token = _request_id.set("abc123")
    try:
        RequestIdLogFilter().filter(record)
    finally:
        _request_id.reset(token)
    line = logging.Formatter(main.LOG_FORMAT).format(record)

    assert '[uvicorn.access] [req=abc123] 127.0.0.1:5000 - "GET /api/health HTTP/1.1" 200' in line
    assert line[:4].isdigit()  # starts with the asctime timestamp


def test_background_job_keeps_the_launching_request_id(tmp_path):
    seen: list[str | None] = []
    ran = threading.Event()

    def run_fn():
        seen.append(current_request_id())
        ran.set()
        raise RuntimeError("stop before writing a result")

    manager = ScreenerRunManager(jobs_dir=tmp_path)
    token = _request_id.set("req-from-http")
    try:
        manager.start_job(run_fn=run_fn)
    finally:
        _request_id.reset(token)

    assert ran.wait(5)
    assert seen == ["req-from-http"]
    assert current_request_id() is None
