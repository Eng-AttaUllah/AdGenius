"""Advertisement copy, generation, editing, versioning and export workflows."""

from __future__ import annotations

import copy as copy_module
import logging
from io import BytesIO

from fastapi import BackgroundTasks
from PIL import Image, ImageOps
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.ad_copywriter import AdCopywriterAgent
from app.agents.marketing_strategist import MarketingStrategistAgent
from app.models import (
    Ad,
    AdVersion,
    BusinessProfile,
    GenerationHistory,
    Project,
    UploadedAsset,
    utcnow,
)
from app.schemas.ad import AdGenerateRequest, AdUpdateRequest
from app.services import file_storage
from app.services.ad_defaults import build_default_settings
from app.services.business_service import profile_as_dict
from app.services.image_composer import compose_ad
from app.services.jobs import refresh_project_status, run_ads_generation, run_single_ad_generation
from app.utils.errors import AIProviderError, AppError, NotFoundError
from app.utils.text import clean_text, slugify

logger = logging.getLogger(__name__)

COPY_FIELDS = ("headline", "secondary_headline", "description", "tagline", "cta")
SETTINGS_FIELDS = (
    "layout",
    "background_mode",
    "background_color",
    "background_color_2",
    "text_color",
    "accent_color",
    "overlay_opacity",
    "font_family",
    "font_scale",
    "logo_position",
    "logo_scale",
    "image_position",
)
MAX_PIXELS = 25_000_000


def _get_project(db: Session, project_id: str, user_id: str) -> Project:
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.owner_id == user_id,
        )
    )
    if not project or project.deleted_at is not None:
        raise NotFoundError("That project could not be found.")
    return project


def _get_ad(db: Session, ad_id: str, user_id: str) -> Ad:
    ad = db.scalar(
        select(Ad)
        .join(Project, Ad.project_id == Project.id)
        .where(Ad.id == ad_id, Project.owner_id == user_id)
    )
    if not ad or ad.deleted_at is not None:
        raise NotFoundError("That advertisement could not be found.")
    if ad.project is None or ad.project.deleted_at is not None:
        raise NotFoundError("That advertisement could not be found.")
    return ad


def get_ad(db: Session, ad_id: str, user_id: str) -> Ad:
    return _get_ad(db, ad_id, user_id)


def _ensure_strategy(db: Session, project: Project, profile: BusinessProfile) -> dict:
    if profile.strategy:
        return profile.strategy
    strategy = MarketingStrategistAgent().generate(profile_as_dict(profile), language="English")
    profile.strategy = strategy
    profile.suggested_advertising_strategy = clean_text(strategy.get("main_message", "")) or clean_text(
        strategy.get("rationale", "")
    )
    project.status = "profile_ready"
    db.commit()
    db.refresh(profile)
    return profile.strategy


def generate_ads(
    db: Session,
    payload: AdGenerateRequest,
    background_tasks: BackgroundTasks,
    user_id: str,
) -> list[Ad]:
    project = _get_project(db, payload.project_id, user_id)
    profile = project.profile
    if not profile:
        raise AppError(
            "PROFILE_MISSING",
            "Analyze a website or add business information before generating advertisements.",
            409,
        )
    strategy = _ensure_strategy(db, project, profile)

    if payload.copy_override is not None:
        # The user picked this option in Copywriter; keep it verbatim instead of
        # asking the copy model to rewrite it for the ad.
        variations = [payload.copy_override.model_dump()]
    else:
        try:
            variations = AdCopywriterAgent().generate_variations(
                profile_as_dict(profile),
                strategy,
                ad_type=payload.ad_type,
                platform=payload.platform,
                visual_style=payload.visual_style,
                marketing_objective=payload.marketing_objective,
                target_audience=payload.target_audience or ", ".join(profile.target_audience or []),
                language=payload.language,
                count=payload.number_of_variations,
            )
        except ValueError as exc:
            raise AIProviderError(str(exc)) from exc

    assets = list(project.assets)
    has_logo = any(asset.kind == "logo" for asset in assets)
    has_product = any(asset.kind == "product" for asset in assets)

    ads: list[Ad] = []
    for index, variation in enumerate(variations):
        settings = build_default_settings(
            profile,
            payload.visual_style,
            payload.width,
            payload.height,
            has_logo=has_logo,
            has_product=has_product,
        )
        brand_fonts = list(getattr(profile, "brand_fonts", None) or [])
        if brand_fonts and brand_fonts[0] in {"sans", "serif", "display"}:
            settings["font_family"] = brand_fonts[0]
        ad = Ad(
            project_id=project.id,
            business_profile_id=profile.id,
            title=f"{profile.business_name or project.name} — {payload.ad_type} #{index + 1}",
            ad_type=payload.ad_type,
            platform=payload.platform,
            width=payload.width,
            height=payload.height,
            visual_style=payload.visual_style,
            marketing_objective=payload.marketing_objective,
            target_audience=payload.target_audience or ", ".join(profile.target_audience or []),
            language=payload.language or "English",
            status="queued",
            progress=0,
            status_message="Queued for generation",
            copy=dict(variation),
            settings=settings,
            is_saved=False,
        )
        db.add(ad)
        ads.append(ad)

    if not ads:
        raise AIProviderError("The AI did not return any usable copy variations. Please try again.")

    db.flush()
    histories = [
        GenerationHistory(
            project_id=project.id,
            advertisement_id=ad.id,
            generation_type="ad_generation",
            generation_status="queued",
        )
        for ad in ads
    ]
    db.add_all(histories)
    project.status = "generating"
    project.error = None
    db.commit()
    for ad in ads:
        db.refresh(ad)

    background_tasks.add_task(
        run_ads_generation,
        [ad.id for ad in ads],
        [history.id for history in histories],
    )
    return ads


def preview_copy(
    db: Session, payload: AdGenerateRequest, user_id: str
) -> tuple[list[dict], dict]:
    project = _get_project(db, payload.project_id, user_id)
    profile = project.profile
    if not profile:
        raise AppError("PROFILE_MISSING", "Add business information before generating copy.", 409)
    strategy = _ensure_strategy(db, project, profile)
    try:
        variations = AdCopywriterAgent().generate_variations(
            profile_as_dict(profile),
            strategy,
            ad_type=payload.ad_type,
            platform=payload.platform,
            visual_style=payload.visual_style,
            marketing_objective=payload.marketing_objective,
            target_audience=payload.target_audience or ", ".join(profile.target_audience or []),
            language=payload.language,
            count=payload.number_of_variations,
        )
    except ValueError as exc:
        raise AIProviderError(str(exc)) from exc
    return variations, strategy


def _asset_paths(project: Project) -> tuple[str | None, str | None]:
    logo_path = None
    product_path = None
    for asset in project.assets:
        if asset.kind == "logo" and logo_path is None:
            logo_path = str(file_storage.resolve_media_path(asset.rel_path))
        elif asset.kind == "product" and product_path is None:
            product_path = str(file_storage.resolve_media_path(asset.rel_path))
    return logo_path, product_path


def _compose_existing(
    db: Session,
    ad: Ad,
    user_id: str,
    *,
    copy: dict,
    settings: dict,
    width: int,
    height: int,
) -> bytes:
    if width * height > MAX_PIXELS:
        raise AppError(
            "INVALID_DIMENSIONS",
            "That image size is too large. Choose dimensions under 25 megapixels.",
            422,
        )
    project = _get_project(db, ad.project_id, user_id)
    background_path = ad.background_rel_path if settings.get("background_mode", "image") == "image" else None
    if settings.get("background_mode", "image") == "image":
        if not ad.background_rel_path:
            raise AppError(
                "BACKGROUND_MISSING",
                "The generated background is no longer available. Regenerate the advertisement first.",
                409,
            )
        try:
            file_storage.resolve_media_path(ad.background_rel_path).stat()
        except (OSError, AppError) as exc:
            raise AppError(
                "BACKGROUND_MISSING",
                "The generated background is no longer available. Regenerate the advertisement first.",
                409,
            ) from exc
    logo_path, product_path = _asset_paths(project)
    image = compose_ad(
        width=width,
        height=height,
        copy=copy,
        settings=settings,
        background_path=background_path,
        logo_path=logo_path,
        product_path=product_path,
        language=ad.language,
    )
    buffer = BytesIO()
    image.save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()


def _snapshot_version(db: Session, ad: Ad, note: str) -> AdVersion:
    next_number = max((version.version_number for version in ad.versions), default=0) + 1
    image_rel_path = None
    if ad.image_rel_path:
        new_rel = f"{file_storage.ad_generated_folder(ad.id)}/versions/v{next_number}.png"
        try:
            image_rel_path = file_storage.copy_media(ad.image_rel_path, new_rel)
        except (OSError, AppError) as exc:
            logger.info("Could not snapshot ad image for %s: %s", ad.id, exc)
    version = AdVersion(
        version_number=next_number,
        copy=copy_module.deepcopy(ad.copy or {}),
        settings={
            **copy_module.deepcopy(ad.settings or {}),
            "_width": ad.width,
            "_height": ad.height,
        },
        image_rel_path=image_rel_path,
        note=note,
    )
    ad.versions.append(version)
    db.flush()
    return version


def update_ad(db: Session, ad_id: str, payload: AdUpdateRequest, user_id: str) -> Ad:
    ad = _get_ad(db, ad_id, user_id)
    if ad.status != "completed" or not ad.image_rel_path:
        raise AppError(
            "AD_NOT_READY",
            "Wait for the advertisement to finish generating before editing it.",
            409,
        )

    provided = payload.model_dump(exclude_unset=True)
    new_copy = copy_module.deepcopy(ad.copy or {})
    for field in COPY_FIELDS:
        if field in provided and provided[field] is not None:
            new_copy[field] = provided[field]

    new_settings = copy_module.deepcopy(ad.settings or {})
    for field in SETTINGS_FIELDS:
        if field in provided and provided[field] is not None:
            new_settings[field] = provided[field]

    new_width = provided.get("width") if provided.get("width") is not None else ad.width
    new_height = provided.get("height") if provided.get("height") is not None else ad.height

    image_bytes = _compose_existing(
        db,
        ad,
        user_id,
        copy=new_copy,
        settings=new_settings,
        width=new_width,
        height=new_height,
    )

    _snapshot_version(db, ad, "Before manual edit")
    file_storage.save_bytes(ad.image_rel_path, image_bytes)
    ad.copy = new_copy
    ad.settings = new_settings
    ad.width = new_width
    ad.height = new_height
    db.commit()
    db.refresh(ad)
    return ad


def restore_version(db: Session, ad_id: str, version_id: str, user_id: str) -> Ad:
    ad = _get_ad(db, ad_id, user_id)
    if ad.status != "completed" or not ad.image_rel_path:
        raise AppError("AD_NOT_READY", "Wait for the advertisement to finish generating.", 409)
    version = db.get(AdVersion, version_id)
    if not version or version.ad_id != ad.id:
        raise NotFoundError("That version could not be found.")

    snapshot_settings = copy_module.deepcopy(version.settings or {})
    width = int(snapshot_settings.pop("_width", ad.width))
    height = int(snapshot_settings.pop("_height", ad.height))
    new_copy = copy_module.deepcopy(version.copy or {})
    image_bytes = _compose_existing(
        db,
        ad,
        user_id,
        copy=new_copy,
        settings=snapshot_settings,
        width=width,
        height=height,
    )
    _snapshot_version(db, ad, f"Before restoring version {version.version_number}")
    file_storage.save_bytes(ad.image_rel_path, image_bytes)
    ad.copy = new_copy
    ad.settings = snapshot_settings
    ad.width = width
    ad.height = height
    db.commit()
    db.refresh(ad)
    return ad


def regenerate_ad(
    db: Session, ad_id: str, background_tasks: BackgroundTasks, user_id: str
) -> Ad:
    ad = _get_ad(db, ad_id, user_id)
    if ad.status in {"queued", "generating_background", "composing"}:
        raise AppError("AD_BUSY", "This advertisement is already being generated.", 409)

    if ad.image_rel_path and ad.status == "completed":
        _snapshot_version(db, ad, "Before regeneration")
    history = GenerationHistory(
        project_id=ad.project_id,
        advertisement_id=ad.id,
        generation_type="ad_regeneration",
        generation_status="queued",
    )
    db.add(history)
    ad.status = "queued"
    ad.progress = 0
    ad.status_message = "Queued for regeneration"
    ad.error = None
    ad.project.status = "generating"
    ad.project.error = None
    db.commit()
    db.refresh(ad)
    background_tasks.add_task(run_single_ad_generation, ad.id, history.id)
    return ad


def set_saved(db: Session, ad_id: str, saved: bool, user_id: str) -> Ad:
    ad = _get_ad(db, ad_id, user_id)
    ad.is_saved = saved
    db.commit()
    db.refresh(ad)
    return ad


def delete_ad(db: Session, ad_id: str, user_id: str) -> None:
    ad = _get_ad(db, ad_id, user_id)
    project_id = ad.project_id
    ad.deleted_at = utcnow()
    db.flush()
    refresh_project_status(db, project_id)
    db.commit()


def list_versions(db: Session, ad_id: str, user_id: str) -> list[AdVersion]:
    ad = _get_ad(db, ad_id, user_id)
    versions = list(db.scalars(select(AdVersion).where(AdVersion.ad_id == ad.id)))
    return sorted(versions, key=lambda item: item.version_number, reverse=True)


def export_ad(db: Session, ad_id: str, fmt: str, user_id: str) -> tuple[bytes, str, str]:
    ad = _get_ad(db, ad_id, user_id)
    if ad.status != "completed" or not ad.image_rel_path:
        raise AppError("AD_NOT_READY", "This advertisement has not finished generating yet.", 409)
    fmt = (fmt or "png").lower()
    if fmt not in {"png", "jpg", "jpeg"}:
        raise AppError("INVALID_FORMAT", "Choose PNG or JPG for the download.", 422)
    try:
        path = file_storage.resolve_media_path(ad.image_rel_path)
        with Image.open(path) as opened:
            opened.load()
            image = opened.convert("RGB")
    except (OSError, AppError) as exc:
        raise AppError("IMAGE_MISSING", "The advertisement image could not be found.", 404) from exc

    buffer = BytesIO()
    if fmt == "png":
        image.save(buffer, format="PNG", optimize=True)
        media_type = "image/png"
        extension = "png"
    else:
        image.save(buffer, format="JPEG", quality=95, subsampling=0, optimize=True)
        media_type = "image/jpeg"
        extension = "jpg"

    business = (ad.project.profile.business_name if ad.project and ad.project.profile else "") or "business"
    filename = f"adgenius-{slugify(business)}-{slugify(ad.ad_type)}-{ad.id[:8]}.{extension}"
    return buffer.getvalue(), media_type, filename
