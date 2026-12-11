from __future__ import annotations

from pathlib import Path

from swing_screener.settings.io import CachedYamlFile, dump_yaml_file


def test_cached_yaml_file_reloads_when_file_changes(tmp_path: Path):
    path = tmp_path / "settings.yaml"
    store = CachedYamlFile(path, default_factory=dict)

    first = {"alpha": 1}
    second = {"alpha": 2, "beta": {"enabled": True}}

    store.save(first)
    assert store.load() == first

    dump_yaml_file(path, second)

    assert store.load() == second
    assert list(tmp_path.glob("*.tmp-*")) == []


def test_cached_yaml_file_sees_rewrites_that_share_an_mtime(tmp_path: Path):
    """Rapid rewrites often keep the same st_mtime_ns on Windows; each must still be reloaded."""
    path = tmp_path / "settings.yaml"
    store = CachedYamlFile(path, default_factory=dict)
    for i in range(50):
        store.save({"alpha": i})
        dump_yaml_file(path, {"alpha": i, "external": True})
        assert store.load() == {"alpha": i, "external": True}


def test_cached_yaml_file_serves_cache_when_unchanged(tmp_path: Path, monkeypatch):
    path = tmp_path / "settings.yaml"
    store = CachedYamlFile(path, default_factory=dict)
    store.save({"alpha": 1})
    store.load()

    import swing_screener.settings.io as io_module

    def fail_read(_path):
        raise AssertionError("unchanged file must not be re-read")

    monkeypatch.setattr(io_module, "load_yaml_file", fail_read)
    assert store.load() == {"alpha": 1}

