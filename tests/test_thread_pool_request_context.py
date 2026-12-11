"""Worker threads keep the request id of the request that started them."""
from __future__ import annotations

import datetime as dt
from unittest.mock import patch

import pytest

from api.request_context import _request_id, current_request_id


@pytest.fixture
def request_id():
    token = _request_id.set("req-under-test")
    try:
        yield "req-under-test"
    finally:
        _request_id.reset(token)


def test_earnings_lookup_workers_keep_request_id(request_id):
    from swing_screener.fundamentals.earnings_proximity import fetch_next_earnings_days

    seen: list[str | None] = []

    def _record(*_args, **_kwargs):
        seen.append(current_request_id())
        raise RuntimeError("offline")

    with patch("swing_screener.fundamentals.earnings_proximity.httpx.get", side_effect=_record):
        with patch("swing_screener.fundamentals.earnings_proximity.yf.Ticker", side_effect=RuntimeError("offline")):
            fetch_next_earnings_days(
                tickers=["AAPL", "MSFT", "NVDA"],
                finnhub_api_key="key",
                asof_date=dt.date.today(),
                max_workers=3,
            )

    assert seen and set(seen) == {request_id}


def test_ticker_info_workers_keep_request_id(request_id, tmp_path):
    from swing_screener.data import ticker_info

    seen: list[str | None] = []

    def _record(ticker):
        seen.append(current_request_id())
        return {"name": ticker, "sector": None, "currency": None}

    with patch.object(ticker_info, "get_ticker_info", side_effect=_record):
        result = ticker_info.get_multiple_ticker_info(
            ["AAPL", "MSFT"], cache_path=tmp_path / "info.json", max_workers=2
        )

    assert list(result) == ["AAPL", "MSFT"]
    assert set(seen) == {request_id}
