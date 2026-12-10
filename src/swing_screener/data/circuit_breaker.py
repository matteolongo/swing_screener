"""Per-provider circuit breaker: stop calling a provider that keeps failing."""

from __future__ import annotations

from datetime import datetime, timezone
import threading
import time
from typing import Callable, Literal

BreakerState = Literal["closed", "open", "half_open"]


class CircuitOpenError(RuntimeError):
    """Raised instead of calling a provider whose breaker is open."""


def _utc_iso(ts: float | None) -> str | None:
    if ts is None:
        return None
    return datetime.fromtimestamp(ts, timezone.utc).replace(microsecond=0).isoformat()


class CircuitBreaker:
    """closed → open after ``failure_threshold`` consecutive failures;
    open → half_open once ``cooldown_sec`` elapsed; half_open lets exactly one
    call through, whose outcome closes or re-opens the breaker. Each failed
    probe doubles the cool-down (up to ``max_cooldown_sec``); a success resets it."""

    def __init__(
        self,
        name: str,
        *,
        failure_threshold: int = 3,
        cooldown_sec: float = 60.0,
        max_cooldown_sec: float = 900.0,
        clock: Callable[[], float] = time.time,
        on_open: Callable[["CircuitBreaker"], None] | None = None,
    ) -> None:
        self.name = name
        self.failure_threshold = failure_threshold
        self.cooldown_sec = cooldown_sec
        self._base_cooldown_sec = cooldown_sec
        self.max_cooldown_sec = max_cooldown_sec
        self._clock = clock
        self._on_open = on_open
        self._lock = threading.Lock()
        self._state: BreakerState = "closed"
        self._failures = 0
        self._opened_at: float | None = None
        self._probe_in_flight = False
        self._last_success_at: float | None = None
        self._last_error: str | None = None

    def _refresh_locked(self) -> None:
        if (
            self._state == "open"
            and self._opened_at is not None
            and self._clock() - self._opened_at >= self.cooldown_sec
        ):
            self._state = "half_open"
            self._probe_in_flight = False

    @property
    def state(self) -> BreakerState:
        with self._lock:
            self._refresh_locked()
            return self._state

    def is_open(self) -> bool:
        return self.state == "open"

    def allow(self) -> bool:
        """True if a call may go out now (reserves the half-open probe)."""
        with self._lock:
            self._refresh_locked()
            if self._state == "closed":
                return True
            if self._state == "half_open" and not self._probe_in_flight:
                self._probe_in_flight = True
                return True
            return False

    def record_success(self) -> None:
        with self._lock:
            self._state = "closed"
            self._failures = 0
            self._opened_at = None
            self._probe_in_flight = False
            self._last_success_at = self._clock()
            self.cooldown_sec = self._base_cooldown_sec

    def record_failure(self, error: str | None = None) -> None:
        opened = False
        with self._lock:
            self._failures += 1
            self._last_error = error or self._last_error
            if self._state == "half_open":
                self.cooldown_sec = min(self.cooldown_sec * 2, self.max_cooldown_sec)
            if self._state == "half_open" or self._failures >= self.failure_threshold:
                opened = self._state != "open"
                self._state = "open"
                self._opened_at = self._clock()
                self._probe_in_flight = False
        if opened and self._on_open is not None:
            self._on_open(self)

    def record_neutral(self) -> None:
        """An inconclusive result: a failure only for the half-open probe."""
        if self.state == "half_open":
            self.record_failure("probe returned no data")

    def snapshot(self) -> dict:
        with self._lock:
            self._refresh_locked()
            open_until = (
                self._opened_at + self.cooldown_sec
                if self._state == "open" and self._opened_at is not None
                else None
            )
            return {
                "state": self._state,
                "consecutive_failures": self._failures,
                "open_until": _utc_iso(open_until),
                "last_success_at": _utc_iso(self._last_success_at),
                "last_error": self._last_error,
            }


_REGISTRY: dict[str, CircuitBreaker] = {}
_REGISTRY_LOCK = threading.Lock()


def get_breaker(name: str, **kwargs) -> CircuitBreaker:
    """Process-wide breaker for ``name`` (created on first use)."""
    with _REGISTRY_LOCK:
        breaker = _REGISTRY.get(name)
        if breaker is None:
            breaker = CircuitBreaker(name, **kwargs)
            _REGISTRY[name] = breaker
        return breaker


def find_breaker(name: str) -> CircuitBreaker | None:
    with _REGISTRY_LOCK:
        return _REGISTRY.get(name)


def reset_breakers() -> None:
    with _REGISTRY_LOCK:
        _REGISTRY.clear()
