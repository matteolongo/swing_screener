"""Share one execution among identical calls that overlap in time."""

from __future__ import annotations

from concurrent.futures import Future
import threading
from typing import Callable, Generic, TypeVar

T = TypeVar("T")


class SingleFlight(Generic[T]):
    """The first caller for a key runs ``fn``; callers arriving while it runs
    wait for and receive the same result (or exception)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._calls: dict[str, Future[T]] = {}

    def do(self, key: str, fn: Callable[[], T]) -> tuple[T, bool]:
        """Return ``(result, joined)``; ``joined`` is True for followers."""
        with self._lock:
            future = self._calls.get(key)
            joined = future is not None
            if future is None:
                future = Future()
                self._calls[key] = future
        if joined:
            return future.result(), True
        try:
            result = fn()
        except BaseException as exc:
            future.set_exception(exc)
            raise
        else:
            future.set_result(result)
            return result, False
        finally:
            with self._lock:
                self._calls.pop(key, None)
