from fastapi.testclient import TestClient

from api.main import app

client = TestClient(app)


def test_get_inventory():
    resp = client.get("/api/datasources")
    assert resp.status_code == 200
    body = resp.json()
    ids = {s["id"] for s in body["sources"]}
    assert "yfinance" in ids
    assert any(s["domain"] == "intelligence" for s in body["sources"])


def test_inventory_marks_only_the_selected_market_data_provider_in_use(monkeypatch):
    monkeypatch.setenv("SWING_SCREENER_PROVIDER", "yfinance")
    sources = client.get("/api/datasources").json()["sources"]

    market = {s["id"]: s["in_use"] for s in sources if s["domain"] == "market_data"}
    assert market["yfinance"] is True
    assert all(in_use is False for source_id, in_use in market.items() if source_id != "yfinance")
    assert all(s["in_use"] is None for s in sources if s["domain"] != "market_data")


def test_inventory_survives_an_invalid_provider_setting(monkeypatch):
    monkeypatch.setenv("SWING_SCREENER_PROVIDER", "not-a-provider")
    resp = client.get("/api/datasources")

    assert resp.status_code == 200
    assert all(s["in_use"] is None for s in resp.json()["sources"])


def test_get_events_empty_or_list():
    resp = client.get("/api/datasources/events")
    assert resp.status_code == 200
    assert "events" in resp.json()


def test_probe_unknown_id():
    resp = client.post("/api/datasources/nope/probe")
    assert resp.status_code == 200
    assert resp.json()["status"] == "not_configured"
