"""SSRF-safe URL validation.

The website analyzer must never be able to reach loopback, link-local,
private-network or cloud-metadata addresses.  Every URL (including every
redirect and browser sub-request) is resolved and checked before use.
"""

from __future__ import annotations

import ipaddress
import socket
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit, urlunsplit

from app.utils.errors import AppError

_RESOLVER = ThreadPoolExecutor(max_workers=4, thread_name_prefix="url-resolver")
_ALLOWED_PORTS = {None, 80, 443}
_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "instance-data",
}


def is_public_ip(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value.split("%", 1)[0])
    except ValueError:
        return False
    return bool(
        ip.is_global
        and not ip.is_private
        and not ip.is_loopback
        and not ip.is_link_local
        and not ip.is_multicast
        and not ip.is_reserved
        and not ip.is_unspecified
    )


def _resolve_host(host: str, port: int) -> list[str]:
    try:
        future = _RESOLVER.submit(
            socket.getaddrinfo, host, port, 0, socket.SOCK_STREAM
        )
        infos = future.result(timeout=6)
    except (socket.gaierror, OSError, TimeoutError):
        return []
    addresses: list[str] = []
    for info in infos:
        address = str(info[4][0])
        if address not in addresses:
            addresses.append(address)
    return addresses


def validate_public_url(raw_url: str) -> str:
    """Validate and normalize a user-supplied URL.

    Raises AppError with a friendly code/message when the URL is invalid or
    points at a non-public network.
    """

    raw_url = (raw_url or "").strip()
    if not raw_url:
        raise AppError("INVALID_URL", "Please enter a website URL.", 422)
    if len(raw_url) > 2048:
        raise AppError("INVALID_URL", "That URL is too long.", 422)

    if "://" not in raw_url:
        raw_url = f"https://{raw_url}"

    try:
        parsed = urlsplit(raw_url)
    except ValueError as exc:
        raise AppError("INVALID_URL", "Please enter a valid website URL.", 422) from exc

    if parsed.scheme.lower() not in {"http", "https"}:
        raise AppError("INVALID_URL", "Only http:// and https:// websites are supported.", 422)
    if not parsed.hostname:
        raise AppError("INVALID_URL", "Please enter a valid website URL.", 422)
    if parsed.username or parsed.password:
        raise AppError("INVALID_URL", "URLs containing login credentials are not allowed.", 422)

    host = parsed.hostname.rstrip(".").lower()
    if host in _BLOCKED_HOSTNAMES or host.endswith((".local", ".internal", ".home.arpa", ".localhost")):
        raise AppError("UNSAFE_URL", "That hostname is not allowed.", 422)

    try:
        port = parsed.port
    except ValueError as exc:
        raise AppError("INVALID_URL", "Please enter a valid website URL.", 422) from exc
    if port not in _ALLOWED_PORTS:
        raise AppError("INVALID_URL", "Only standard web ports (80 and 443) are supported.", 422)

    ip_literal: str | None = None
    try:
        ip_literal = str(ipaddress.ip_address(host))
    except ValueError:
        if "." not in host:
            raise AppError(
                "INVALID_URL",
                "Please enter a public website URL such as https://example.com.",
                422,
            )

    if ip_literal:
        if not is_public_ip(ip_literal):
            raise AppError(
                "UNSAFE_URL",
                "That URL points to a private or reserved network address.",
                422,
            )
    else:
        addresses = _resolve_host(host, port or (443 if parsed.scheme == "https" else 80))
        if not addresses:
            raise AppError(
                "WEBSITE_UNREACHABLE",
                "We could not reach that website. Check the address and try again.",
                502,
            )
        if not all(is_public_ip(address) for address in addresses):
            raise AppError(
                "UNSAFE_URL",
                "That URL points to a private or reserved network address.",
                422,
            )

    path = parsed.path or "/"
    # Remove fragments: they are never sent to the server.
    normalized = urlunsplit(
        (parsed.scheme.lower(), parsed.netloc.lower(), path, parsed.query, "")
    )
    return normalized


def is_public_hostname(host: str) -> bool:
    """Best-effort safety check used for browser sub-requests."""
    host = (host or "").strip().rstrip(".").lower()
    if not host or host in _BLOCKED_HOSTNAMES:
        return False
    if host.endswith((".local", ".internal", ".home.arpa", ".localhost")):
        return False
    try:
        return is_public_ip(str(ipaddress.ip_address(host)))
    except ValueError:
        pass
    addresses = _resolve_host(host, 443)
    return bool(addresses) and all(is_public_ip(address) for address in addresses)
