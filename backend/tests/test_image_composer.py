"""Rendering tests for the Pillow advertisement compositor."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest
from PIL import Image, ImageDraw

from app.services.ad_defaults import build_default_settings
from app.services.file_storage import save_bytes, storage_root
from app.services.image_composer import compose_ad


def _background() -> str:
    image = Image.new("RGB", (1200, 1200), (15, 35, 60))
    draw = ImageDraw.Draw(image)
    for y in range(1200):
        draw.line((0, y, 1200, y), fill=(20 + y // 20, 60 + y // 12, 110 + y // 8))
    draw.ellipse((650, 150, 1080, 580), fill=(38, 99, 235))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    rel = "generated/_test/background.png"
    save_bytes(rel, buffer.getvalue())
    return rel


def _logo() -> str:
    image = Image.new("RGBA", (360, 160), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.ellipse((10, 30, 110, 130), fill=(255, 255, 255, 255))
    draw.rectangle((130, 50, 340, 80), fill=(255, 255, 255, 255))
    draw.rectangle((130, 95, 270, 112), fill=(255, 255, 255, 255))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    rel = "uploads/_test/logo.png"
    save_bytes(rel, buffer.getvalue())
    return rel


def _product() -> str:
    image = Image.new("RGB", (600, 600), (236, 207, 164))
    draw = ImageDraw.Draw(image)
    draw.ellipse((110, 110, 490, 490), fill=(96, 58, 36))
    draw.ellipse((150, 150, 450, 450), fill=(233, 220, 199))
    draw.ellipse((210, 210, 390, 390), fill=(126, 77, 42))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    rel = "uploads/_test/product.png"
    save_bytes(rel, buffer.getvalue())
    return rel


def _long_copy() -> dict:
    return {
        "headline": "Freshly Roasted Coffee for Slow, Better Mornings",
        "secondary_headline": "Seasonal brunch plates made in-house every single day",
        "description": (
            "Start your day with single-origin coffee roasted in small batches and a "
            "seasonal menu prepared fresh in our neighbourhood café."
        ),
        "tagline": "Your neighbourhood café",
        "cta": "Visit Us Today",
    }


@pytest.mark.parametrize("layout", ["centered", "split_left", "split_right", "bottom_band", "minimal"])
@pytest.mark.parametrize("size", [(1080, 1080), (1200, 627)])
def test_all_layouts_render_at_target_size(sample_profile_dict, sample_copy, layout, size):
    profile = SimpleNamespace(**sample_profile_dict)
    settings = build_default_settings(profile, "Modern", size[0], size[1], has_logo=True, has_product=True)
    settings["layout"] = layout
    image = compose_ad(
        width=size[0],
        height=size[1],
        copy=_long_copy(),
        settings=settings,
        background_path=_background(),
        logo_path=_logo(),
        product_path=_product(),
    )
    assert image.size == size
    assert image.mode == "RGB"
    # The output must not be a flat empty canvas.
    extrema = image.convert("L").getextrema()
    assert extrema[1] - extrema[0] > 40


@pytest.mark.parametrize(
    ("size", "layout"),
    [((1080, 1920), "centered"), ((1080, 1920), "bottom_band"), ((1920, 600), "split_left"), ((1920, 600), "bottom_band")],
)
def test_story_and_banner_formats(sample_profile_dict, size, layout):
    profile = SimpleNamespace(**sample_profile_dict)
    settings = build_default_settings(profile, "Creative", size[0], size[1], has_logo=True, has_product=False)
    settings["layout"] = layout
    image = compose_ad(
        width=size[0],
        height=size[1],
        copy=_long_copy(),
        settings=settings,
        background_path=_background(),
        logo_path=_logo(),
    )
    assert image.size == size


def test_no_background_image_modes(sample_profile_dict, sample_copy):
    profile = SimpleNamespace(**sample_profile_dict)
    for mode in ("solid", "gradient"):
        for layout in ("centered", "split_left", "bottom_band", "minimal"):
            settings = build_default_settings(profile, "Modern", 1080, 1080, has_logo=True, has_product=True)
            settings["background_mode"] = mode
            settings["layout"] = layout
            image = compose_ad(
                width=1080,
                height=1080,
                copy=sample_copy,
                settings=settings,
                background_path=None,
                logo_path=_logo(),
                product_path=_product(),
            )
            assert image.size == (1080, 1080)


def test_custom_dimensions_and_logo_positions(sample_profile_dict, sample_copy):
    profile = SimpleNamespace(**sample_profile_dict)
    settings = build_default_settings(profile, "Luxury", 800, 800, has_logo=True, has_product=False)
    for position in ("top-left", "top-right", "top-center", "bottom-left", "bottom-right", "none"):
        settings["layout"] = "minimal"
        settings["logo_position"] = position
        image = compose_ad(
            width=800,
            height=800,
            copy=sample_copy,
            settings=settings,
            background_path=None,
            logo_path=_logo(),
        )
        assert image.size == (800, 800)


def test_minimal_long_copy_does_not_crash(sample_profile_dict):
    profile = SimpleNamespace(**sample_profile_dict)
    settings = build_default_settings(profile, "Minimalist", 1080, 1080, has_logo=False, has_product=False)
    huge_copy = {
        "headline": "A Very Long Headline " * 8,
        "secondary_headline": "A long secondary headline " * 6,
        "description": "A long description sentence that keeps going " * 12,
        "tagline": "A long tagline " * 4,
        "cta": "This call to action is intentionally very long indeed",
    }
    image = compose_ad(width=1080, height=1080, copy=huge_copy, settings=settings, background_path=None)
    assert image.size == (1080, 1080)


def test_preview_outputs_for_manual_review(sample_profile_dict):
    """Write a small set of previews under storage for visual inspection."""
    profile = SimpleNamespace(**sample_profile_dict)
    out_dir = storage_root() / "generated" / "_previews"
    out_dir.mkdir(parents=True, exist_ok=True)
    for layout in ("centered", "split_left", "bottom_band", "minimal"):
        settings = build_default_settings(profile, "Modern", 1080, 1080, has_logo=True, has_product=True)
        settings["layout"] = layout
        image = compose_ad(
            width=1080,
            height=1080,
            copy=_long_copy(),
            settings=settings,
            background_path=_background(),
            logo_path=_logo(),
            product_path=_product(),
        )
        image.save(out_dir / f"{layout}.png")
        assert (out_dir / f"{layout}.png").exists()
