import threading
from pathlib import Path

import pytest

from api.services import run_jobs


def test_replace_retries_while_destination_is_briefly_busy(monkeypatch, tmp_path):
    src, dst = tmp_path / "job.tmp", tmp_path / "job.json"
    src.write_text("new", encoding="utf-8")
    dst.write_text("old", encoding="utf-8")
    real_replace = Path.replace
    calls = {"n": 0}

    def flaky_replace(self, target):
        calls["n"] += 1
        if calls["n"] < 3:
            raise PermissionError(5, "Access is denied")
        return real_replace(self, target)

    monkeypatch.setattr(Path, "replace", flaky_replace)
    run_jobs._replace_with_retry(src, dst, delay=0)

    assert calls["n"] == 3
    assert dst.read_text(encoding="utf-8") == "new"


def test_replace_gives_up_after_the_last_attempt(monkeypatch, tmp_path):
    def always_denied(self, target):
        raise PermissionError(5, "Access is denied")

    monkeypatch.setattr(Path, "replace", always_denied)
    with pytest.raises(PermissionError):
        run_jobs._replace_with_retry(tmp_path / "a", tmp_path / "b", attempts=3, delay=0)


def test_job_file_survives_a_concurrent_reader(tmp_path):
    """Real file handles: a reader polling the job file must not make the write get lost."""
    target = tmp_path / "job.json"
    target.write_text("0", encoding="utf-8")
    stop = threading.Event()

    def reader():
        while not stop.is_set():
            try:
                target.read_text(encoding="utf-8")
            except OSError:
                pass

    thread = threading.Thread(target=reader, daemon=True)
    thread.start()
    try:
        for i in range(1, 200):
            tmp = tmp_path / "job.tmp"
            tmp.write_text(str(i), encoding="utf-8")
            run_jobs._replace_with_retry(tmp, target)
    finally:
        stop.set()
        thread.join()
    assert target.read_text(encoding="utf-8") == "199"
