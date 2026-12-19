"""Colour helpers for advertisement templates."""

from __future__ import annotations

from app.utils.text import normalize_hex_color


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    normalized = normalize_hex_color(value) or "#0B1F3A"
    value = normalized.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(*(max(0, min(255, int(component))) for component in rgb))


def mix(color_a: str, color_b: str, amount: float) -> str:
    """Mix two colours. amount=0 returns a, amount=1 returns b."""
    a = hex_to_rgb(color_a)
    b = hex_to_rgb(color_b)
    amount = max(0.0, min(1.0, amount))
    return rgb_to_hex(tuple(round(a[i] + (b[i] - a[i]) * amount) for i in range(3)))  # type: ignore[arg-type]


def lighten(color: str, amount: float) -> str:
    return mix(color, "#FFFFFF", amount)


def darken(color: str, amount: float) -> str:
    return mix(color, "#000000", amount)


def relative_luminance(color: str) -> float:
    r, g, b = (component / 255 for component in hex_to_rgb(color))
    r, g, b = (value / 12.92 if value <= 0.03928 else ((value + 0.055) / 1.055) ** 2.4 for value in (r, g, b))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_text_color(background: str) -> str:
    return "#0B1220" if relative_luminance(background) > 0.48 else "#FFFFFF"


def ensure_visible(accent: str, background: str) -> str:
    """Keep a CTA/accent readable against its background."""
    if abs(relative_luminance(accent) - relative_luminance(background)) < 0.16:
        return lighten(accent, 0.35) if relative_luminance(background) < 0.5 else darken(accent, 0.35)
    return accent


def rgba(value: str, alpha: int) -> tuple[int, int, int, int]:
    return (*hex_to_rgb(value), max(0, min(255, alpha)))
