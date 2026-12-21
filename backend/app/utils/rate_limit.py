"""Simple in-memory sliding-window rate limiting for expensive endpoints."""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from app.config import get_settings
from app.utils.errors import AppError


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: int = 60) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            events = self._events[key]
            while events and events[0] < cutoff:
                events.popleft()
            if len(events) >= self.limit:
                return False
            events.append(now)
            return True

    def is_blocked(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            events = self._events[key]
            while events and events[0] < cutoff:
                events.popleft()
            return len(events) >= self.limit

    def record(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            events = self._events[key]
            while events and events[0] < cutoff:
                events.popleft()
            events.append(now)

    def reset_key(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._events.clear()


_limiter = SlidingWindowLimiter(max(1, get_settings().website_rate_limit_per_minute))
_auth_settings = get_settings()
_auth_limiter = SlidingWindowLimiter(max(1, _auth_settings.auth_rate_limit_per_minute))
_login_failure_limiter = SlidingWindowLimiter(
    max(1, _auth_settings.login_failure_limit),
    _auth_settings.login_failure_window_minutes * 60,
)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


def rate_limit(request: Request) -> None:
    client = _client_ip(request)
    if not _limiter.allow(client):
        raise AppError(
            "RATE_LIMITED",
            "You are sending requests too quickly. Please wait a minute and try again.",
            429,
        )


def auth_rate_limit(request: Request) -> None:
    """Coarse per-IP limit applied to every authentication endpoint."""
    if not _auth_limiter.allow(f"auth:{_client_ip(request)}"):
        raise AppError(
            "RATE_LIMITED",
            "Too many authentication attempts. Please wait a minute and try again.",
            429,
        )


def _login_failure_key(request: Request, identifier: str) -> str:
    return f"login:{_client_ip(request)}:{identifier.strip().lower()}"


def assert_login_not_limited(request: Request, identifier: str) -> None:
    if _login_failure_limiter.is_blocked(_login_failure_key(request, identifier)):
        raise AppError(
            "RATE_LIMITED",
            "Too many sign-in attempts. Please wait a few minutes and try again.",
            429,
        )


def record_login_failure(request: Request, identifier: str) -> None:
    _login_failure_limiter.record(_login_failure_key(request, identifier))


def clear_login_failures(request: Request, identifier: str) -> None:
    _login_failure_limiter.reset_key(_login_failure_key(request, identifier))


def reset_auth_limits() -> None:
    _auth_limiter.reset()
    _login_failure_limiter.reset()
