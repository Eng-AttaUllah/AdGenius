"""Unit tests for URL safety and rate limiting."""

from __future__ import annotations

import pytest

from app.utils.errors import AppError
from app.utils.rate_limit import SlidingWindowLimiter
from app.utils.url_safety import is_public_ip, validate_public_url


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost/",
        "http://127.0.0.1/",
        "http://[::1]/",
        "http://10.0.0.5/",
        "http://192.168.1.20/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://172.16.0.1/",
        "http://0.0.0.0/",
        "http://metadata.google.internal/",
        "http://printer.local/",
        "file:///etc/passwd",
        "ftp://example.com/file",
        "http://user:pass@example.com/",
        "http://example.com:8080/",
        "javascript:alert(1)",
    ],
)
def test_unsafe_and_invalid_urls_are_rejected(url):
    with pytest.raises(AppError) as excinfo:
        validate_public_url(url)
    assert excinfo.value.code in {"INVALID_URL", "UNSAFE_URL"}


def test_public_ip_literal_is_normalized_without_dns():
    assert validate_public_url("http://93.184.216.34") == "http://93.184.216.34/"
    assert validate_public_url("https://1.1.1.1/path?x=1#frag") == "https://1.1.1.1/path?x=1"


def test_empty_url_rejected():
    with pytest.raises(AppError) as excinfo:
        validate_public_url("   ")
    assert excinfo.value.code == "INVALID_URL"


def test_is_public_ip():
    assert is_public_ip("8.8.8.8")
    assert is_public_ip("2606:4700:4700::1111")
    assert not is_public_ip("127.0.0.1")
    assert not is_public_ip("10.1.2.3")
    assert not is_public_ip("169.254.169.254")
    assert not is_public_ip("::1")
    assert not is_public_ip("fc00::1")


def test_sliding_window_limiter():
    limiter = SlidingWindowLimiter(limit=2, window_seconds=60)
    assert limiter.allow("a")
    assert limiter.allow("a")
    assert not limiter.allow("a")
    assert limiter.allow("b")
    limiter.reset()
    assert limiter.allow("a")
