"""AGENT 5 — AI image generator + Pillow composition pipeline."""

from __future__ import annotations

import logging
import secrets
from io import BytesIO
from pathlib import Path
from typing import Any, Callable

from PIL import Image, ImageOps, UnidentifiedImageError

from app.models import Ad, BusinessProfile, Project, UploadedAsset
from app.services.ai import get_image_provider
from app.services.ai.base import ImageProvider
from app.services.file_storage import ad_generated_folder, resolve_media_path, save_bytes
from app.services.image_composer import compose_ad
from app.utils.errors import ImageGenerationError
from app.utils.text import truncate

logger = logging.getLogger(__name__)

VARIATION_DIRECTIONS = [
    "wide establishing shot with generous negative space",
    "close-up editorial detail with soft depth of field",
    "dynamic low-angle composition with clean background",
    "premium still-life arrangement with natural light",
    "atmospheric environmental scene with subtle depth",
]

LAYOUT_COMPOSITION = {
    "centered": "Place the main subject slightly off-centre with clean negative space across the centre and lower half for headline text.",
    "split_left": "Keep the right half visually interesting; leave the left half calm and uncluttered because a text panel will cover it.",
    "split_right": "Keep the left half visually interesting; leave the right half calm and uncluttered because a text panel will cover it.",
    "bottom_band": "Compose the subject in the upper half of the frame; leave the lower third calm and uncluttered for a text band.",
    "minimal": "Use a refined, minimal composition with generous negative space and no busy details.",
}


def _style_direction(style: str) -> str:
    return {
        "Modern": "clean modern commercial photography, crisp edges, contemporary colour grading",
        "Minimalist": "minimalist art direction, soft gradients, restrained detail, lots of negative space",
        "Corporate": "polished corporate photography, trustworthy, structured, premium business aesthetic",
        "Luxury": "luxury editorial photography, rich materials, dramatic soft lighting, refined and expensive",
        "Creative": "bold creative art direction, unexpected angle, vibrant accents, editorial energy",
        "Professional": "professional commercial photography, natural lighting, clean and credible",
        "Colorful": "vibrant colourful art direction, playful energy, strong colour blocking",
    }.get(style, "professional commercial advertising photography")


class ImageGeneratorAgent:
    def __init__(self, image_provider: ImageProvider | None = None) -> None:
        self._image_provider = image_provider

    @property
    def provider(self) -> ImageProvider:
        return self._image_provider or get_image_provider()

    def build_background_prompt(
        self,
        *,
        profile: BusinessProfile,
        strategy: dict[str, Any],
        ad_type: str,
        platform: str,
        visual_style: str,
        settings: dict[str, Any],
        has_references: bool,
        variation_index: int = 0,
    ) -> str:
        products = ", ".join((profile.products or [])[:4])
        services = ", ".join((profile.services or [])[:4])
        subject = products or services or profile.category or "the business"
        brand_colors = ", ".join(profile.brand_colors or []) or "a tasteful palette derived from the brand"
        layout = settings.get("layout", "centered")
        direction = VARIATION_DIRECTIONS[variation_index % len(VARIATION_DIRECTIONS)]
        visual_direction = truncate(strategy.get("visual_direction", ""), 400)

        prompt = (
            f"Create a premium advertising background visual for {profile.business_name or 'a business'}"
            f" ({profile.category or 'business'}).\n"
            f"Advertisement type: {ad_type}. Platform: {platform}.\n"
            f"Visual style: {visual_style} — {_style_direction(visual_style)}.\n"
            f"Business subject: {subject}.\n"
            f"Brand context: {truncate(profile.description, 500)}\n"
            f"Creative direction: {visual_direction or direction}\n"
            f"Composition: {LAYOUT_COMPOSITION.get(layout, LAYOUT_COMPOSITION['centered'])} "
            f"Use the {direction}.\n"
            f"Brand colour palette: {brand_colors}.\n"
        )
        if has_references:
            prompt += (
                "Use the supplied reference images to preserve the exact appearance of the product, "
                "including its shape, packaging, label, colours and proportions. Do not alter, redesign "
                "or replace the product. Do not add different products.\n"
            )
        else:
            prompt += (
                "Do not invent specific products, packaging, prices, awards or brand claims that were "
                "not described. Keep the scene generic but tailored to the business category.\n"
            )
        prompt += (
            "The image must contain absolutely NO text, NO letters, NO numbers, NO words, NO logos, "
            "NO watermarks, NO signage and NO user interface elements. Leave clean negative space for "
            "text that will be added later. High-end commercial advertising quality, sharp focus, "
            "balanced lighting, no visible stock-photo watermarks."
        )
        return prompt

    def _validate_and_save_background(self, data: bytes, width: int, height: int, ad_id: str) -> str:
        try:
            with Image.open(BytesIO(data)) as image:
                image.load()
                rgb = image.convert("RGB")
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ImageGenerationError("The image provider returned an unreadable image.") from exc
        if rgb.width < 64 or rgb.height < 64:
            raise ImageGenerationError("The image provider returned an image that is too small.")
        fitted = ImageOps.fit(rgb, (width, height), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
        rel_path = f"{ad_generated_folder(ad_id)}/background.png"
        buffer = BytesIO()
        fitted.save(buffer, format="PNG", optimize=True)
        save_bytes(rel_path, buffer.getvalue())
        return rel_path

    def generate_for_ad(
        self,
        *,
        ad: Ad,
        project: Project,
        profile: BusinessProfile,
        assets: list[UploadedAsset],
        progress_cb: Callable[[int, str], None] | None = None,
    ) -> tuple[str, str, str]:
        settings = dict(ad.settings or {})
        strategy = profile.strategy or {}
        references = [
            resolve_media_path(asset.rel_path)
            for asset in assets
            if asset.kind in {"product", "other"} and asset.rel_path
        ][:4]
        prompt = self.build_background_prompt(
            profile=profile,
            strategy=strategy,
            ad_type=ad.ad_type,
            platform=ad.platform,
            visual_style=ad.visual_style,
            settings=settings,
            has_references=bool(references),
            variation_index=secrets.randbelow(1000),
        )
        if progress_cb:
            progress_cb(30, "Generating the advertising visual")
        data = self.provider.generate_image(
            prompt=prompt,
            width=ad.width,
            height=ad.height,
            reference_images=references,
        )
        background_rel = self._validate_and_save_background(data, ad.width, ad.height, ad.id)
        if progress_cb:
            progress_cb(78, "Composing typography, logo and CTA")

        logo_asset = next((asset for asset in assets if asset.kind == "logo"), None)
        product_asset = next((asset for asset in assets if asset.kind == "product"), None)
        logo_path = resolve_media_path(logo_asset.rel_path) if logo_asset else None
        product_path = resolve_media_path(product_asset.rel_path) if product_asset else None

        image = compose_ad(
            width=ad.width,
            height=ad.height,
            copy=ad.copy or {},
            settings=settings,
            background_path=background_rel,
            logo_path=str(logo_path) if logo_path else None,
            product_path=str(product_path) if product_path else None,
            language=ad.language,
        )
        image_rel = f"{ad_generated_folder(ad.id)}/ad.png"
        buffer = BytesIO()
        image.save(buffer, format="PNG", optimize=True)
        save_bytes(image_rel, buffer.getvalue())
        return background_rel, image_rel, prompt
