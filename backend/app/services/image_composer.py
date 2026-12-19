"""Pillow advertisement compositor.

The image model only creates the background/visual. This module renders all
text, logos and CTAs with Pillow so spelling and layout stay reliable.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

from app.services.file_storage import resolve_media_path
from app.utils.colors import (
    contrast_text_color,
    ensure_visible,
    hex_to_rgb,
    mix,
    relative_luminance,
)
from app.utils.text import clean_text

logger = logging.getLogger(__name__)

FONT_DIR = Path(__file__).resolve().parents[1] / "assets" / "fonts"

SCRIPT_FONTS: dict[str, tuple[str, str, str]] = {
    "Arabic": ("/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf", "rtl"),
    "Urdu": ("/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf", "rtl"),
    "Hebrew": ("/usr/share/fonts/truetype/noto/NotoSansHebrew-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansHebrew-Bold.ttf", "rtl"),
    "Hindi": ("/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf", "ltr"),
    "Bengali": ("/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf", "ltr"),
    "Tamil": ("/usr/share/fonts/truetype/noto/NotoSansTamil-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansTamil-Bold.ttf", "ltr"),
    "Telugu": ("/usr/share/fonts/truetype/noto/NotoSansTelugu-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansTelugu-Bold.ttf", "ltr"),
    "Thai": ("/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSansThai-Bold.ttf", "ltr"),
    "Chinese": ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "ltr"),
    "Japanese": ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "ltr"),
    "Korean": ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "ltr"),
}

FONT_FILES = {
    "sans": {
        "regular": "Poppins-Regular.ttf",
        "medium": "Poppins-Medium.ttf",
        "semibold": "Poppins-SemiBold.ttf",
        "bold": "Poppins-Bold.ttf",
    },
    "display": {
        "regular": "Poppins-Medium.ttf",
        "medium": "Poppins-SemiBold.ttf",
        "semibold": "Poppins-Bold.ttf",
        "bold": "Poppins-ExtraBold.ttf",
    },
    "serif": {
        "regular": "DejaVuSerif.ttf",
        "medium": "DejaVuSerif.ttf",
        "semibold": "DejaVuSerif-Bold.ttf",
        "bold": "DejaVuSerif-Bold.ttf",
    },
}


@dataclass
class FittedText:
    font: ImageFont.FreeTypeFont
    lines: list[str]
    line_height: int
    height: int
    size: int
    direction: str


def _script_for(language: str) -> tuple[str, str, str] | None:
    return SCRIPT_FONTS.get(language)


def _font_path(family: str, weight: str, language: str) -> tuple[str, str]:
    script = _script_for(language)
    if script:
        regular_path, bold_path, direction = script
        return (bold_path if weight in {"semibold", "bold"} else regular_path), direction
    family = family if family in FONT_FILES else "sans"
    filename = FONT_FILES[family].get(weight, FONT_FILES[family]["regular"])
    path = FONT_DIR / filename
    if not path.exists():
        path = Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
    return str(path), "ltr"


@lru_cache(maxsize=512)
def _load_font(family: str, weight: str, size: int, language: str) -> tuple[ImageFont.FreeTypeFont, str]:
    path, direction = _font_path(family, weight, language)
    try:
        font = ImageFont.truetype(path, size=max(8, int(size)))
    except OSError:
        font = ImageFont.load_default()
    return font, direction


def _wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    words = clean_text(text).split(" ")
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if not current or draw.textlength(candidate, font=font) <= max_width:
            current = candidate
            continue
        lines.append(current)
        current = word
        # Split very long words so they cannot escape the safe area.
        while draw.textlength(current, font=font) > max_width and len(current) > 1:
            cut = len(current)
            while cut > 1 and draw.textlength(current[:cut], font=font) > max_width:
                cut -= 1
            lines.append(current[:cut])
            current = current[cut:]
    if current:
        lines.append(current)
    return lines or [""]


def _truncate_line(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: int) -> str:
    if draw.textlength(text, font=font) <= max_width:
        return text
    suffix = "…"
    value = text
    while value and draw.textlength(value + suffix, font=font) > max_width:
        value = value[:-1]
    return (value.rstrip() + suffix) if value else suffix


def _fit_paragraph(
    draw: ImageDraw.ImageDraw,
    text: str,
    *,
    family: str,
    weight: str,
    language: str,
    max_width: int,
    max_height: int,
    start_size: int,
    min_size: int,
    max_lines: int,
    line_spacing: float = 1.24,
) -> FittedText | None:
    text = clean_text(text)
    if not text or max_width < 12 or max_height < 12:
        return None
    start_size = max(int(min_size), int(start_size))
    min_size = max(8, int(min_size))
    step = max(1, (start_size - min_size) // 8)
    sizes = list(range(start_size, min_size - 1, -step))
    if not sizes or sizes[-1] != min_size:
        sizes.append(min_size)

    for size in sizes:
        font, direction = _load_font(family, weight, size, language)
        lines = _wrap_text(draw, text, font, max_width)
        line_height = int(size * line_spacing)
        if len(lines) <= max_lines and line_height * len(lines) <= max_height:
            return FittedText(font, lines, line_height, line_height * len(lines), size, direction)

    font, direction = _load_font(family, weight, min_size, language)
    lines = _wrap_text(draw, text, font, max_width)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
    lines[-1] = _truncate_line(draw, lines[-1], font, max_width)
    line_height = int(min_size * line_spacing)
    return FittedText(font, lines, line_height, line_height * len(lines), min_size, direction)


def _fit_single_line(
    draw: ImageDraw.ImageDraw,
    text: str,
    *,
    family: str,
    weight: str,
    language: str,
    max_width: int,
    start_size: int,
    min_size: int,
) -> tuple[ImageFont.FreeTypeFont, str, str] | None:
    text = clean_text(text)
    if not text:
        return None
    for size in range(max(int(min_size), int(start_size)), max(8, int(min_size)) - 1, -1):
        font, direction = _load_font(family, weight, size, language)
        if draw.textlength(text, font=font) <= max_width:
            return font, text, direction
    font, direction = _load_font(family, weight, min_size, language)
    return font, _truncate_line(draw, text, font, max_width), direction


def _draw_lines(
    draw: ImageDraw.ImageDraw,
    fitted: FittedText,
    *,
    x: int,
    y: int,
    align: str,
    fill: tuple[int, int, int, int],
) -> int:
    anchor = {"left": "la", "center": "ma", "right": "ra"}[align]
    for line in fitted.lines:
        draw.text(
            (x, y),
            line,
            font=fitted.font,
            fill=fill,
            anchor=anchor,
            direction=fitted.direction,
        )
        y += fitted.line_height
    return y


def _hex_rgba(color: str, alpha: int = 255) -> tuple[int, int, int, int]:
    return (*hex_to_rgb(color), max(0, min(255, alpha)))


def _vertical_gradient(size: tuple[int, int], start: str, end: str) -> Image.Image:
    width, height = size
    mask = Image.linear_gradient("L").resize((width, height))
    return ImageOps.colorize(mask, hex_to_rgb(start), hex_to_rgb(end)).convert("RGB")


def _solid(size: tuple[int, int], color: str) -> Image.Image:
    return Image.new("RGB", size, hex_to_rgb(color))


def _cover(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    return ImageOps.fit(image.convert("RGB"), size, method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))


def _apply_overlay(image: Image.Image, color: str, opacity: float) -> Image.Image:
    if opacity <= 0:
        return image
    overlay = Image.new("RGBA", image.size, _hex_rgba(color, int(opacity * 255)))
    return Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")


def _average_luminance(image: Image.Image) -> float:
    sample = image.convert("RGB").resize((32, 32))
    raw = sample.tobytes()
    if not raw:
        return 0.0
    total = sum(
        0.2126 * raw[index] + 0.7152 * raw[index + 1] + 0.0722 * raw[index + 2]
        for index in range(0, len(raw), 3)
    )
    return total / ((len(raw) // 3) * 255)


def _load_rgba(path: str | None) -> Image.Image | None:
    if not path:
        return None
    try:
        return Image.open(resolve_media_path(path)).convert("RGBA")
    except (OSError, ValueError):
        logger.warning("Could not open image: %s", path)
        return None


def _prepare_logo(path: str | None, width: int, height: int, scale: float) -> Image.Image | None:
    image = _load_rgba(path)
    if image is None:
        return None
    bbox = image.getbbox()
    if bbox:
        image = image.crop(bbox)
    if image.width < 2 or image.height < 2:
        return None
    unit = min(width, height)
    target_width = int(unit * 0.16 * scale)
    max_height = int(unit * 0.105 * scale)
    target_width = max(48, min(target_width, int(width * 0.28)))
    ratio = image.height / max(1, image.width)
    if int(target_width * ratio) > max_height:
        target_width = max(24, int(max_height / max(1, ratio)))
    target_height = max(16, int(target_width * ratio))
    return image.resize((target_width, target_height), Image.Resampling.LANCZOS)


def _logo_rect(position: str, logo: Image.Image, width: int, height: int, margin: int) -> tuple[int, int]:
    x = margin
    y = margin
    if position in {"top-right", "bottom-right"}:
        x = width - margin - logo.width
    elif position == "top-center":
        x = (width - logo.width) // 2
    if position in {"bottom-left", "bottom-right"}:
        y = height - margin - logo.height
    return max(margin, min(x, width - margin - logo.width)), max(margin, min(y, height - margin - logo.height))


def _draw_logo(
    layer: Image.Image,
    canvas: Image.Image,
    logo: Image.Image | None,
    position: str,
    width: int,
    height: int,
    margin: int,
) -> None:
    if logo is None or position == "none":
        return
    x, y = _logo_rect(position, logo, width, height, margin)

    region = canvas.crop((x, y, x + logo.width, y + logo.height))
    background_luminance = _average_luminance(region)
    logo_luminance = _average_luminance(logo)
    has_alpha = logo.mode in {"RGBA", "LA"} and logo.getextrema()[-1][0] < 250

    if has_alpha:
        # A subtle plate keeps light-on-light or dark-on-dark logos legible.
        if abs(logo_luminance - background_luminance) < 0.24:
            plate_padding = max(6, int(min(width, height) * 0.012))
            plate_color = "#0B1220" if background_luminance > 0.5 else "#FFFFFF"
            plate = Image.new("RGBA", layer.size, (0, 0, 0, 0))
            ImageDraw.Draw(plate).rounded_rectangle(
                [
                    x - plate_padding,
                    y - plate_padding,
                    x + logo.width + plate_padding,
                    y + logo.height + plate_padding,
                ],
                radius=max(8, plate_padding),
                fill=_hex_rgba(plate_color, 225),
            )
            layer.alpha_composite(plate)
        layer.alpha_composite(logo, (x, y))
    else:
        # Opaque logo (often with a white background): round the corners so it
        # looks intentional instead of like a pasted rectangle.
        radius = max(8, int(min(logo.size) * 0.08))
        mask = Image.new("L", logo.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, logo.width, logo.height), radius=radius, fill=255)
        rounded = Image.new("RGBA", logo.size, (0, 0, 0, 0))
        rounded.paste(logo, (0, 0), mask)
        shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
        ImageDraw.Draw(shadow).rounded_rectangle(
            (x + 3, y + 5, x + logo.width + 3, y + logo.height + 5),
            radius=radius,
            fill=(0, 0, 0, 70),
        )
        layer.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(6)))
        layer.alpha_composite(rounded, (x, y))


def _draw_product_card(layer: Image.Image, product: Image.Image | None, box: tuple[int, int, int, int], unit: int) -> None:
    if product is None:
        return
    x, y, w, h = box
    if w < 24 or h < 24:
        return
    radius = max(10, int(min(w, h) * 0.055))
    plate_pad = max(6, int(unit * 0.012))
    shadow_pad = max(12, int(unit * 0.03))

    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (x - plate_pad + 6, y - plate_pad + 12, x + w + plate_pad + 6, y + h + plate_pad + 12),
        radius=radius + plate_pad,
        fill=(0, 0, 0, 95),
    )
    layer.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(max(8, shadow_pad // 2))))

    plate = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(plate).rounded_rectangle(
        (x - plate_pad, y - plate_pad, x + w + plate_pad, y + h + plate_pad),
        radius=radius + plate_pad,
        fill=(255, 255, 255, 245),
    )
    layer.alpha_composite(plate)

    fitted = _cover(product, (w, h))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w, h), radius=radius, fill=255)
    rounded = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rounded.paste(fitted, (0, 0), mask)
    layer.alpha_composite(rounded, (x, y))


def _accent_orb(layer: Image.Image, center: tuple[int, int], radius: int, color: str, alpha: int = 60) -> None:
    orb = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    ImageDraw.Draw(orb).ellipse(
        (center[0] - radius, center[1] - radius, center[0] + radius, center[1] + radius),
        fill=_hex_rgba(color, alpha),
    )
    layer.alpha_composite(orb.filter(ImageFilter.GaussianBlur(max(8, radius // 3))))


def _draw_cta(
    draw: ImageDraw.ImageDraw,
    text: str,
    *,
    box: tuple[int, int, int, int],
    align: str,
    unit: int,
    family: str,
    language: str,
    accent: str,
    y: int,
) -> int:
    x0, _y0, x1, _y1 = box
    max_width = x1 - x0
    pad_x = max(14, int(unit * 0.032))
    pad_y = max(9, int(unit * 0.017))
    fitted = _fit_single_line(
        draw,
        text,
        family=family,
        weight="semibold",
        language=language,
        max_width=max(30, max_width - 2 * pad_x),
        start_size=int(unit * 0.036),
        min_size=max(12, int(unit * 0.021)),
    )
    if fitted is None:
        return y
    font, label, direction = fitted
    text_width = int(draw.textlength(label, font=font))
    height = max(int(unit * 0.055), font.size + 2 * pad_y)
    width = min(max_width, text_width + 2 * pad_x)
    if align == "center":
        x = x0 + (max_width - width) // 2
    elif align == "right":
        x = x1 - width
    else:
        x = x0
    draw.rounded_rectangle(
        (x, y, x + width, y + height),
        radius=height // 2,
        fill=_hex_rgba(accent),
    )
    draw.text(
        (x + width / 2, y + height / 2),
        label,
        font=font,
        fill=_hex_rgba(contrast_text_color(accent)),
        anchor="mm",
        direction=direction,
    )
    return y + height


def _render_content(
    layer: Image.Image,
    draw: ImageDraw.ImageDraw,
    *,
    box: tuple[int, int, int, int],
    copy: dict[str, Any],
    settings: dict[str, Any],
    align: str,
    valign: str,
    unit: int,
    language: str,
    accent_rule: bool = False,
    _drop_guard: bool = False,
) -> int:
    x0, y0, x1, y1 = box
    box_width = max(20, x1 - x0)
    box_height = max(20, y1 - y0)
    family = settings.get("font_family", "sans")
    scale = float(settings.get("font_scale", 1.0) or 1.0)
    text_color = settings.get("text_color", "#FFFFFF")
    accent = ensure_visible(settings.get("accent_color", "#2563EB"), settings.get("background_color", "#0B1F3A"))
    muted = mix(text_color, settings.get("background_color", "#0B1F3A"), 0.24)

    tagline = clean_text(copy.get("tagline", ""))
    headline = clean_text(copy.get("headline", ""))
    secondary = clean_text(copy.get("secondary_headline", ""))
    description = clean_text(copy.get("description", ""))
    cta = clean_text(copy.get("cta", ""))

    factors = [1.0, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58]
    fitted: dict[str, FittedText | None] = {}
    total = 0
    active = {"tagline": bool(tagline), "headline": bool(headline), "secondary": bool(secondary), "description": bool(description), "cta": bool(cta)}

    for factor in factors:
        fitted = {
            "tagline": _fit_paragraph(
                draw,
                tagline,
                family=family,
                weight="semibold",
                language=language,
                max_width=box_width,
                max_height=int(box_height * 0.16),
                start_size=int(unit * 0.028 * scale * factor),
                min_size=max(9, int(unit * 0.016)),
                max_lines=2,
            )
            if active["tagline"]
            else None,
            "headline": _fit_paragraph(
                draw,
                headline,
                family=family,
                weight="bold",
                language=language,
                max_width=box_width,
                max_height=int(box_height * 0.5),
                start_size=int(unit * 0.105 * scale * factor),
                min_size=max(15, int(unit * 0.031)),
                max_lines=4,
            )
            if active["headline"]
            else None,
            "secondary": _fit_paragraph(
                draw,
                secondary,
                family=family,
                weight="medium",
                language=language,
                max_width=box_width,
                max_height=int(box_height * 0.18),
                start_size=int(unit * 0.040 * scale * factor),
                min_size=max(11, int(unit * 0.020)),
                max_lines=2,
            )
            if active["secondary"]
            else None,
            "description": _fit_paragraph(
                draw,
                description,
                family=family,
                weight="regular",
                language=language,
                max_width=box_width,
                max_height=int(box_height * 0.24),
                start_size=int(unit * 0.031 * scale * factor),
                min_size=max(10, int(unit * 0.017)),
                max_lines=3,
            )
            if active["description"]
            else None,
            "cta": None,
        }
        cta_height = 0
        if active["cta"]:
            pad_y = max(9, int(unit * 0.017))
            cta_font = _fit_single_line(
                draw,
                cta,
                family=family,
                weight="semibold",
                language=language,
                max_width=max(30, box_width - 2 * max(14, int(unit * 0.032))),
                start_size=int(unit * 0.036 * scale * factor),
                min_size=max(12, int(unit * 0.021)),
            )
            cta_height = max(int(unit * 0.055), (cta_font[0].size if cta_font else int(unit * 0.03)) + 2 * pad_y)

        gaps = 0
        order = ["tagline", "headline", "secondary", "description"]
        present = [key for key in order if fitted.get(key)]
        gaps += max(0, len(present) - 1) * int(unit * 0.012 * scale)
        if present:
            gaps += int(unit * 0.014 * scale)
        total = sum(fitted[key].height for key in present) + gaps + cta_height
        if accent_rule:
            total += int(unit * 0.018)
        if total <= box_height:
            break

    # If even the smallest size overflows, drop less important blocks rather
    # than allowing text to leave the safe area.
    if total > box_height and not _drop_guard:
        return _render_content(
            layer,
            draw,
            box=box,
            copy={**copy, "description": "", "tagline": ""},
            settings=settings,
            align=align,
            valign=valign,
            unit=unit,
            language=language,
            accent_rule=accent_rule,
            _drop_guard=True,
        )

    present = [key for key in ["tagline", "headline", "secondary", "description"] if fitted.get(key)]
    if not present:
        return 0

    y = y0
    if valign == "center":
        y = y0 + max(0, (box_height - total) // 2)
    elif valign == "bottom":
        y = y1 - total

    anchor_x = x0 if align == "left" else (x0 + x1) // 2 if align == "center" else x1

    if accent_rule and y < y1:
        rule_width = max(36, int(unit * 0.07))
        rule_x = anchor_x if align == "left" else anchor_x - rule_width // 2 if align == "center" else anchor_x - rule_width
        draw.rounded_rectangle(
            (rule_x, y, rule_x + rule_width, y + max(4, int(unit * 0.007))),
            radius=4,
            fill=_hex_rgba(accent),
        )
        y += int(unit * 0.018)

    if fitted.get("tagline"):
        y = _draw_lines(draw, fitted["tagline"], x=anchor_x, y=y, align=align, fill=_hex_rgba(accent))
        y += int(unit * 0.012 * scale)

    if fitted.get("headline"):
        y = _draw_lines(draw, fitted["headline"], x=anchor_x, y=y, align=align, fill=_hex_rgba(text_color))
        y += int(unit * 0.012 * scale)

    if fitted.get("secondary"):
        y = _draw_lines(draw, fitted["secondary"], x=anchor_x, y=y, align=align, fill=_hex_rgba(text_color, 235))
        y += int(unit * 0.012 * scale)

    if fitted.get("description"):
        y = _draw_lines(draw, fitted["description"], x=anchor_x, y=y, align=align, fill=_hex_rgba(muted, 235))
        y += int(unit * 0.014 * scale)

    if cta:
        y = _draw_cta(
            draw,
            cta,
            box=box,
            align=align,
            unit=unit,
            family=family,
            language=language,
            accent=accent,
            y=y,
        )

    return y - y0


def _background_for(settings: dict[str, Any], background_path: str | None, size: tuple[int, int]) -> tuple[Image.Image, bool]:
    mode = settings.get("background_mode", "image")
    if mode == "image" and background_path:
        image = _load_rgba(background_path)
        if image is not None:
            return _cover(image, size), True
    if mode == "solid":
        return _solid(size, settings.get("background_color", "#0B1F3A")), False
    return _vertical_gradient(
        size,
        settings.get("background_color", "#0B1F3A"),
        settings.get("background_color_2", "#123A6B"),
    ), False


def _panel_gradient(size: tuple[int, int], settings: dict[str, Any]) -> Image.Image:
    return _vertical_gradient(
        size,
        settings.get("background_color", "#0B1F3A"),
        settings.get("background_color_2", "#123A6B"),
    )


def _logo_reserve(
    settings: dict[str, Any], logo: Image.Image | None, layout: str, margin: int, unit: int
) -> tuple[int, int]:
    if logo is None or settings.get("logo_position", "none") == "none":
        return 0, 0
    position = settings.get("logo_position", "top-left")
    gap = int(unit * 0.03)
    if layout == "bottom_band":
        return (0, logo.height + gap if position.startswith("bottom") else 0)
    top = logo.height + gap if position.startswith("top") else 0
    bottom = logo.height + gap if position.startswith("bottom") else 0
    return top, bottom


def compose_ad(
    *,
    width: int,
    height: int,
    copy: dict[str, Any],
    settings: dict[str, Any],
    background_path: str | None = None,
    logo_path: str | None = None,
    product_path: str | None = None,
    language: str = "English",
) -> Image.Image:
    width = max(320, min(4096, int(width)))
    height = max(320, min(4096, int(height)))
    unit = min(width, height)
    margin = max(24, min(int(unit * 0.06), 120))
    layout = settings.get("layout", "centered")
    if layout not in {"centered", "split_left", "split_right", "bottom_band", "minimal"}:
        layout = "centered"

    raw_background, has_image = _background_for(settings, background_path, (width, height))
    overlay_opacity = float(settings.get("overlay_opacity", 0.55) or 0.0)
    if layout == "minimal" and has_image:
        overlay_opacity = max(overlay_opacity, 0.8)
    background_color = settings.get("background_color", "#0B1F3A")
    overlaid = _apply_overlay(raw_background, background_color, overlay_opacity) if has_image else raw_background

    if layout in {"centered", "bottom_band", "minimal"}:
        canvas = overlaid.copy()
    else:
        canvas = _panel_gradient((width, height), settings)

    layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    logo = _prepare_logo(logo_path, width, height, float(settings.get("logo_scale", 1.0) or 1.0))
    product = _load_rgba(product_path)
    image_position = settings.get("image_position", "auto")
    reserve_top, reserve_bottom = _logo_reserve(settings, logo, layout, margin, unit)

    if layout == "centered":
        if not has_image:
            _accent_orb(layer, (int(width * 0.85), int(height * 0.16)), int(unit * 0.3), settings.get("accent_color", "#2563EB"), 45)
        content_top = margin + reserve_top
        content_bottom = height - margin - reserve_bottom
        if product is not None and image_position != "none":
            card_h = int(min(height * 0.27, width * 0.30))
            card_w = int(card_h * 1.25)
            if card_w > width - 2 * margin:
                card_w = width - 2 * margin
                card_h = int(card_w / 1.25)
            x = (width - card_w) // 2
            if image_position == "left":
                x = margin
            elif image_position == "right":
                x = width - margin - card_w
            if content_top + card_h + int(margin * 0.5) < content_bottom - int(unit * 0.16):
                _draw_product_card(layer, product, (x, content_top, card_w, card_h), unit)
                content_top += card_h + int(margin * 0.5)
        _render_content(
            layer,
            draw,
            box=(margin, content_top, width - margin, content_bottom),
            copy=copy,
            settings=settings,
            align="center",
            valign="center",
            unit=unit,
            language=language,
        )

    elif layout in {"split_left", "split_right"}:
        portrait = height > width * 1.15
        side = "left" if layout == "split_left" else "right"
        if portrait:
            visual_h = int(height * 0.42)
            visual_rect = (0, 0, width, visual_h)
            panel_rect = (0, visual_h, width, height)
            panel_box = (margin, visual_h + margin + reserve_top, width - margin, height - margin - reserve_bottom)
            panel_bg = _panel_gradient((width, height - visual_h), settings)
            canvas.paste(panel_bg, (0, visual_h))
            divider_y = visual_h
            draw.rectangle((0, divider_y - 3, width, divider_y), fill=_hex_rgba(settings.get("accent_color", "#2563EB")))
        else:
            panel_w = int(width * 0.46)
            if side == "left":
                panel_rect = (0, 0, panel_w, height)
                visual_rect = (panel_w, 0, width, height)
            else:
                panel_rect = (width - panel_w, 0, width, height)
                visual_rect = (0, 0, width - panel_w, height)
            panel_box = (
                panel_rect[0] + margin,
                margin + reserve_top,
                panel_rect[2] - margin,
                height - margin - reserve_bottom,
            )
            panel_bg = _panel_gradient((panel_w, height), settings)
            canvas.paste(panel_bg, (panel_rect[0], 0))
            divider_x = panel_rect[2] if side == "left" else panel_rect[0]
            draw.rectangle((divider_x - 3, 0, divider_x, height), fill=_hex_rgba(settings.get("accent_color", "#2563EB")))

        # Visual side
        visual_size = (visual_rect[2] - visual_rect[0], visual_rect[3] - visual_rect[1])
        if has_image:
            visual_bg = raw_background.crop(visual_rect)
            visual_bg = _apply_overlay(visual_bg, background_color, min(0.35, overlay_opacity * 0.6))
            canvas.paste(visual_bg, (visual_rect[0], visual_rect[1]))
        else:
            visual_bg = _vertical_gradient(
                visual_size,
                settings.get("background_color_2", "#123A6B"),
                settings.get("background_color", "#0B1F3A"),
            )
            canvas.paste(visual_bg, (visual_rect[0], visual_rect[1]))
            _accent_orb(
                layer,
                (visual_rect[0] + visual_size[0] // 2, visual_rect[1] + visual_size[1] // 2),
                int(min(visual_size) * 0.42),
                settings.get("accent_color", "#2563EB"),
                40,
            )

        if product is not None and image_position != "none":
            pad = max(14, int(unit * 0.035))
            max_card_h = visual_size[1] - 2 * pad
            max_card_w = visual_size[0] - 2 * pad
            card_h = min(max_card_h, int(max_card_w / 1.1))
            card_w = int(card_h * 1.1)
            if card_w > max_card_w:
                card_w = max_card_w
                card_h = int(card_w / 1.1)
            x = visual_rect[0] + (visual_size[0] - card_w) // 2
            if image_position == "left":
                x = visual_rect[0] + pad
            elif image_position == "right":
                x = visual_rect[2] - pad - card_w
            y = visual_rect[1] + (visual_size[1] - card_h) // 2
            _draw_product_card(layer, product, (x, y, card_w, card_h), unit)

        _render_content(
            layer,
            draw,
            box=panel_box,
            copy=copy,
            settings=settings,
            align="left",
            valign="center",
            unit=unit,
            language=language,
            accent_rule=False,
        )

    elif layout == "bottom_band":
        band_h = int(height * (0.55 if width / max(1, height) > 2.0 else 0.43 if width >= height else 0.38))
        band_y = height - band_h
        if not has_image:
            _accent_orb(layer, (int(width * 0.8), int(band_y * 0.45)), int(unit * 0.32), settings.get("accent_color", "#2563EB"), 45)
        band = _vertical_gradient((width, band_h), settings.get("background_color", "#0B1F3A"), settings.get("background_color_2", "#123A6B"))
        canvas.paste(band, (0, band_y))
        draw.rectangle((0, band_y, width, band_y + max(3, int(unit * 0.006))), fill=_hex_rgba(settings.get("accent_color", "#2563EB")))

        visual_h = band_y
        if product is not None and image_position != "none" and visual_h > 100:
            pad = max(14, int(unit * 0.04))
            card_h = min(visual_h - 2 * pad, int(width * 0.30))
            card_w = int(card_h * 1.18)
            if card_w > width - 2 * pad:
                card_w = width - 2 * pad
                card_h = int(card_w / 1.18)
            x = width - pad - card_w if image_position in {"auto", "right"} else pad
            if image_position == "left":
                x = pad
            y = (visual_h - card_h) // 2
            _draw_product_card(layer, product, (x, y, card_w, card_h), unit)

        content_top = band_y + int(band_h * 0.12)
        content_bottom = height - margin - reserve_bottom
        _render_content(
            layer,
            draw,
            box=(margin, content_top, width - margin, content_bottom),
            copy=copy,
            settings=settings,
            align="left",
            valign="center",
            unit=unit,
            language=language,
        )

    else:  # minimal
        if not has_image:
            canvas = _vertical_gradient((width, height), settings.get("background_color", "#F4F7FC"), settings.get("background_color_2", "#E4ECF8"))
            _accent_orb(layer, (int(width * 0.9), int(height * 0.1)), int(unit * 0.32), settings.get("accent_color", "#2563EB"), 32)
        content_top = int(margin * 1.3) + reserve_top
        content_bottom = height - int(margin * 1.3) - reserve_bottom
        content_right = width - int(margin * 1.3)
        if product is not None and image_position != "none":
            pad = margin
            card_h = int(min(height * 0.46, width * 0.34))
            card_w = int(card_h * 1.1)
            if card_w > width * 0.36:
                card_w = int(width * 0.36)
                card_h = int(card_w / 1.1)
            x = width - pad - card_w
            y = content_top + max(0, (content_bottom - content_top - card_h) // 2)
            _draw_product_card(layer, product, (x, y, card_w, card_h), unit)
            content_right = x - int(margin * 0.7)
        _render_content(
            layer,
            draw,
            box=(int(margin * 1.3), content_top, content_right, content_bottom),
            copy=copy,
            settings=settings,
            align="left",
            valign="center",
            unit=unit,
            language=language,
            accent_rule=True,
        )

    _draw_logo(
        layer,
        canvas,
        logo,
        settings.get("logo_position", "none"),
        width,
        height,
        margin,
    )

    result = Image.alpha_composite(canvas.convert("RGBA"), layer).convert("RGB")
    return result
