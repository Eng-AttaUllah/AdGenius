"""Default render settings for a newly generated advertisement."""

from __future__ import annotations

from typing import Any

from app.utils.colors import (
    contrast_text_color,
    darken,
    ensure_visible,
    lighten,
    relative_luminance,
)
from app.utils.text import normalize_colors


def _layout_for(width: int, height: int, style: str) -> str:
    ratio = width / max(1, height)
    if ratio > 2.0:
        return "split_left"
    if height > width * 1.3:
        return "centered"
    if style == "Minimalist":
        return "minimal"
    if style in {"Creative", "Colorful"}:
        return "bottom_band"
    if style in {"Corporate", "Professional"}:
        return "split_left"
    if style == "Luxury":
        return "centered"
    return "centered" if ratio < 1.2 else "split_left"


def _font_for(style: str) -> str:
    if style == "Luxury":
        return "serif"
    if style in {"Creative", "Colorful"}:
        return "display"
    return "sans"


def build_default_settings(
    profile: Any,
    style: str,
    width: int,
    height: int,
    *,
    has_logo: bool,
    has_product: bool,
) -> dict[str, Any]:
    colors = normalize_colors(getattr(profile, "brand_colors", []) or [])
    primary = colors[0] if colors else "#0B1F3A"
    accent = colors[1] if len(colors) > 1 else "#2563EB"

    # Keep surfaces dark enough for white text unless the style is light.
    if relative_luminance(primary) > 0.62:
        surface = darken(primary, 0.42)
    else:
        surface = primary

    if style == "Minimalist":
        background = "#F4F7FC"
        background_alt = "#E4ECF8"
        text = "#0B1220"
        accent = ensure_visible(primary if relative_luminance(primary) < 0.65 else "#2563EB", background)
        overlay = 0.9
        layout = "minimal"
    elif style == "Luxury":
        background = "#0B0B10"
        background_alt = "#1D1A16"
        text = "#F6F1E7"
        accent = colors[1] if len(colors) > 1 else "#C9A96A"
        overlay = 0.5
        layout = _layout_for(width, height, style)
    elif style == "Colorful":
        background = darken(primary, 0.15)
        background_alt = ensure_visible(accent, background)
        text = contrast_text_color(background)
        overlay = 0.48
        layout = _layout_for(width, height, style)
    elif style == "Creative":
        background = surface
        background_alt = accent if relative_luminance(accent) < 0.7 else darken(accent, 0.2)
        text = contrast_text_color(background)
        overlay = 0.5
        layout = _layout_for(width, height, style)
    else:
        background = surface
        background_alt = lighten(surface, 0.2)
        text = contrast_text_color(background)
        overlay = 0.55
        layout = _layout_for(width, height, style)

    accent = ensure_visible(accent, background)

    logo_position = "top-left"
    if layout == "split_right":
        logo_position = "top-right"
    if not has_logo:
        logo_position = "none"

    return {
        "layout": layout,
        "background_mode": "image",
        "background_color": background,
        "background_color_2": background_alt,
        "text_color": text,
        "accent_color": accent,
        "overlay_opacity": overlay,
        "font_family": _font_for(style),
        "font_scale": 1.0,
        "logo_position": logo_position,
        "logo_scale": 1.0,
        "image_position": "auto" if has_product else "none",
    }
