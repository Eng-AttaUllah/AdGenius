"""Small text / colour helpers shared across services."""

from __future__ import annotations

import re
from typing import Iterable

_WHITESPACE = re.compile(r"\s+")
_HEX = re.compile(r"^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$")


def clean_text(value: str | None) -> str:
    if not value:
        return ""
    return _WHITESPACE.sub(" ", value).strip()


def truncate(value: str, limit: int) -> str:
    value = value.strip()
    if len(value) <= limit:
        return value
    return value[: max(0, limit - 1)].rstrip() + "…"


def unique_strings(values: Iterable[str], limit: int = 30) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        cleaned = clean_text(str(value))
        if not cleaned:
            continue
        key = cleaned.casefold()
        if key in seen:
            continue
        seen.add(key)
        result.append(cleaned)
        if len(result) >= limit:
            break
    return result


def normalize_hex_color(value: str | None) -> str | None:
    """Return a #RRGGBB colour or None when the value is not a hex colour."""
    if not value:
        return None
    match = _HEX.match(value.strip())
    if not match:
        return None
    hex_value = match.group(1).upper()
    if len(hex_value) == 3:
        hex_value = "".join(ch * 2 for ch in hex_value)
    return f"#{hex_value}"


def normalize_colors(values: Iterable[str]) -> list[str]:
    result: list[str] = []
    for value in values:
        normalized = normalize_hex_color(value)
        if normalized and normalized not in result:
            result.append(normalized)
    return result[:6]


def title_from_url(url: str) -> str:
    from urllib.parse import urlsplit

    host = urlsplit(url).hostname or url
    host = host.removeprefix("www.")
    name = host.split(".")[0].replace("-", " ").replace("_", " ").strip()
    return name.title() if name else "New project"


def slugify(value: str, fallback: str = "ad") -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:60] or fallback
