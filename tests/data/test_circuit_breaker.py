"""T-002: provider circuit breaker."""

from __future__ import annotations

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from swing_screener.data.circuit_breaker import CircuitBreaker, get_breaker
import swing_screener.data.providers.yfinance_provider as yf_provider_module
from swing_screener.data.providers.yfinance_provider import YfinanceProvider
from swing_screener.data.source_health import recent_events, reset_fallback_events


class FakeClock:
    def __init__(self) -> None:
        self.now = 1_000_000.0

    def __call__(self) -> float:
        return self.now


def test_breaker_opens_after_threshold_and_recovers_through_one_probe():
    clock = FakeClock()
    opened: list[str] = []
    breaker = CircuitBreaker("p", failure_threshold=3, cooldown_sec=60, clock=clock,
                             on_open=lambda b: opened.append(b.name))
    for _ in range(2):
        assert breaker.allow()
        breaker.record_failure("boom")
    assert breaker.state == "closed"
    breaker.record_failure("boom")
    assert breaker.state == "open" and opened == ["p"]
    assert not breaker.allow()
    assert breaker.snapshot()["open_until"] is not None

    clock.now += 59
    assert not breaker.allow()
    clock.now += 1
    assert breaker.state == "half_open"
    assert breaker.allow()          # the single probe
    assert not breaker.allow()      # everyone else waits for it
    breaker.record_failure("still down")
    assert breaker.state == "open" and opened == ["p", "p"]
    assert breaker.cooldown_sec == 120   # backoff after a failed probe

    clock.now += 60
    assert not breaker.allow()
    clock.now += 60
    assert breaker.allow()
    breaker.record_success()
    snap = breaker.snapshot()
    assert snap["state"] == "closed" and snap["consecutive_failures"] == 0
    assert snap["last_success_at"] is not None and snap["last_error"] == "still down"
    assert breaker.cooldown_sec == 60    # success resets the backoff


def test_backoff_is_capped():
    clock = FakeClock()
    breaker = CircuitBreaker("p", failure_threshold=1, cooldown_sec=60, max_cooldown_sec=200, clock=clock)
    breaker.record_failure()
    for expected in (120, 200, 200):
        clock.now += breaker.cooldown_sec
        assert breaker.allow()
        breaker.record_failure()
        assert breaker.cooldown_sec == expected


def test_success_resets_the_failure_streak_and_neutral_only_counts_when_probing():
    clock = FakeClock()
    breaker = CircuitBreaker("p", failure_threshold=2, cooldown_sec=10, clock=clock)
    breaker.record_failure()
    breaker.record_success()
    breaker.record_failure()
    breaker.record_neutral()
    assert breaker.state == "closed"
    breaker.record_failure()
    clock.now += 10
    assert breaker.allow()
    breaker.record_neutral()
    assert breaker.state == "open"


@pytest.mark.parametrize("outage", ["raise", "empty"])
def test_outage_stops_a_500_ticker_fetch_after_threshold_calls(monkeypatch, tmp_path, outage):
    calls = 0

    def fake_download(tickers, **kwargs):
        nonlocal calls
        calls += 1
        if outage == "raise":
            raise ConnectionError("Yahoo unreachable")
        return pd.DataFrame()

    monkeypatch.setattr(yf_provider_module.yf, "download", fake_download)
    reset_fallback_events()
    provider = YfinanceProvider(cache_dir=str(tmp_path))
    tickers = [f"T{i:03d}" for i in range(500)]
    with pytest.raises(RuntimeError, match="paused after repeated failures"):
        provider.fetch_ohlcv(tickers, "2026-01-01", "2026-12-10", use_cache=False)

    assert calls <= 3
    health = provider.get_source_health()
    assert health.status == "failed" and "circuit_open" in health.warnings
    assert any("circuit open" in event.reason for event in recent_events())

    calls_before = calls
    with pytest.raises(RuntimeError):
        provider.fetch_ohlcv(tickers[:10], "2026-01-01", "2026-12-10", use_cache=False)
    assert calls == calls_before   # open: no network call at all


def test_a_delisted_single_ticker_does_not_open_the_breaker(monkeypatch, tmp_path):
    monkeypatch.setattr(yf_provider_module.yf, "download", lambda tickers, **kw: pd.DataFrame())
    provider = YfinanceProvider(cache_dir=str(tmp_path))
    for _ in range(5):
        with pytest.raises(RuntimeError, match="Download empty"):
            provider.fetch_ohlcv(["GONE"], "2026-01-01", "2026-12-10", use_cache=False)
    assert provider.get_source_health().status == "ok"


def test_datasources_inventory_reports_open_circuit():
    from api.main import app

    breaker = get_breaker("yfinance", failure_threshold=1)
    breaker.record_failure("empty result for 100 tickers")
    res = TestClient(app).get("/api/datasources")
    assert res.status_code == 200
    yahoo = next(s for s in res.json()["sources"] if s["id"] == "yfinance")
    assert yahoo["circuit"]["state"] == "open"
    assert yahoo["circuit"]["last_error"] == "empty result for 100 tickers"
    assert yahoo["circuit"]["open_until"]
