"""Business profile workflows shared by the API routes."""

from __future__ import annotations

import logging
from io import BytesIO
from typing import Any
from urllib.parse import urlsplit
from uuid import uuid4

from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.business_analyzer import BusinessUnderstandingAgent
from app.agents.marketing_strategist import MarketingStrategistAgent
from app.agents.website_analyzer import WebsiteAnalyzer
from app.models import BusinessProfile, Project, UploadedAsset
from app.schemas.business import AnalyzeUrlRequest, CreateProfileRequest, UpdateProfileRequest
from app.services import file_storage
from app.services.file_storage import media_url
from app.services.website_fetcher import WebsiteContent
from app.utils.errors import AppError, NotFoundError, WebsiteError
from app.utils.text import clean_text, truncate

logger = logging.getLogger(__name__)

_FORMAT_EXT = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}
_FORMAT_MIME = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp"}


def profile_as_dict(profile: BusinessProfile) -> dict[str, Any]:
    return {
        "business_name": profile.business_name,
        "category": profile.category,
        "description": profile.description,
        "products": list(profile.products or []),
        "services": list(profile.services or []),
        "target_audience": list(profile.target_audience or []),
        "brand_colors": list(profile.brand_colors or []),
        "unique_selling_points": list(profile.unique_selling_points or []),
        "brand_tone": profile.brand_tone,
        "brand_fonts": list(profile.brand_fonts or []),
        "marketing_opportunities": list(profile.marketing_opportunities or []),
        "suggested_advertising_strategy": profile.suggested_advertising_strategy,
        "brand_identity": dict(profile.brand_identity or {}),
    }


def _strategy_summary(strategy: dict[str, Any], fallback: str = "") -> str:
    message = clean_text(strategy.get("main_message", ""))
    rationale = clean_text(strategy.get("rationale", ""))
    if message and rationale:
        return truncate(f"{message} {rationale}", 900)
    return truncate(message or rationale or fallback, 900)


def _project_or_404(db: Session, project_id: str, user_id: str) -> Project:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    if not project or project.deleted_at is not None:
        raise NotFoundError("That project could not be found.")
    return project


def _new_profile_row(
    project: Project,
    data: dict[str, Any],
    strategy: dict[str, Any],
    *,
    source_notes: dict[str, Any],
) -> BusinessProfile:
    identity = dict(data.get("brand_identity") or {})
    return BusinessProfile(
        project_id=project.id,
        business_name=clean_text(data.get("business_name", ""))[:200],
        category=clean_text(data.get("category", "Other"))[:120] or "Other",
        description=clean_text(data.get("description", "")),
        products=list(data.get("products") or []),
        services=list(data.get("services") or []),
        target_audience=list(data.get("target_audience") or []),
        brand_colors=list(data.get("brand_colors") or []),
        unique_selling_points=list(data.get("unique_selling_points") or []),
        brand_tone=clean_text(data.get("brand_tone", ""))[:120],
        brand_fonts=list(data.get("brand_fonts") or []),
        marketing_opportunities=list(data.get("marketing_opportunities") or []),
        suggested_advertising_strategy=_strategy_summary(
            strategy, data.get("suggested_advertising_strategy", "")
        ),
        brand_identity=identity,
        strategy=strategy,
        source_notes=source_notes,
    )


def _asset_is_owned(db: Session, asset: UploadedAsset, user_id: str) -> bool:
    if asset.owner_id == user_id:
        return True
    if asset.project_id:
        owner = db.scalar(
            select(Project.owner_id).where(Project.id == asset.project_id)
        )
        if owner == user_id:
            return True
    if asset.brand_kit_id:
        from app.models import BrandKit

        owner = db.scalar(
            select(BrandKit.user_id).where(BrandKit.id == asset.brand_kit_id)
        )
        if owner == user_id:
            return True
    return False


def _validate_asset_ids(
    db: Session, asset_ids: list[str], project_id: str | None, user_id: str
) -> list[UploadedAsset]:
    ids = list(dict.fromkeys(asset_ids))
    if not ids:
        return []
    assets = list(db.scalars(select(UploadedAsset).where(UploadedAsset.id.in_(ids))))
    by_id = {
        asset.id: asset
        for asset in assets
        if _asset_is_owned(db, asset, user_id)
    }
    missing = [asset_id for asset_id in ids if asset_id not in by_id]
    if missing:
        raise AppError(
            "ASSET_NOT_FOUND",
            "One or more uploaded images could not be found. Please upload them again.",
            422,
        )
    for asset in by_id.values():
        if asset.project_id is not None and asset.project_id != project_id:
            raise AppError(
                "ASSET_NOT_FOUND",
                "One or more uploaded images belong to a different project.",
                422,
            )
    return [by_id[asset_id] for asset_id in ids]


def create_manual_profile(
    db: Session, payload: CreateProfileRequest, user_id: str
) -> Project:
    existing: Project | None = None
    if payload.project_id:
        existing = _project_or_404(db, payload.project_id, user_id)
        if existing.profile:
            raise AppError(
                "PROFILE_EXISTS",
                "This project already has a business profile. Update it instead.",
                409,
            )

    assets = _validate_asset_ids(db, payload.asset_ids, payload.project_id, user_id)

    agent = BusinessUnderstandingAgent()
    data = agent.from_manual(payload.model_dump())
    data["brand_fonts"] = list(payload.brand_fonts)
    strategy = MarketingStrategistAgent().generate(data, language="English")

    if existing is not None:
        project = existing
        project.source = "manual"
        project.status = "profile_ready"
        project.error = None
    else:
        project = Project(owner_id=user_id, source="manual", status="profile_ready")
        db.add(project)
        db.flush()

    business_name = clean_text(data.get("business_name") or payload.business_name) or "New project"
    project.name = business_name[:200]
    project.analysis_notes = {
        "source": "manual",
        "notes": ["Business profile structured by the AI business understanding agent."],
    }

    for asset in assets:
        asset.project_id = project.id

    profile = _new_profile_row(
        project,
        data,
        strategy,
        source_notes={
            "source": "manual",
            "marketing_details": payload.marketing_details,
            "asset_ids": [asset.id for asset in assets],
        },
    )
    db.add(profile)
    db.commit()
    db.refresh(project)
    return project


def _save_remote_asset(
    db: Session,
    project: Project,
    *,
    url: str,
    data: bytes,
    image_format: str,
    content_type: str,
    kind: str,
) -> UploadedAsset:
    extension = _FORMAT_EXT.get(image_format, "png")
    asset_id = str(uuid4())
    rel_path = f"uploads/{project.id}/{asset_id}.{extension}"
    file_storage.save_bytes(rel_path, data)
    try:
        with Image.open(BytesIO(data)) as probe:
            width, height = probe.size
    except OSError:
        width = height = None
    original_name = (urlsplit(url).path.rsplit("/", 1)[-1] or f"{kind}.{extension}")[:255]
    asset = UploadedAsset(
        id=asset_id,
        owner_id=project.owner_id,
        project_id=project.id,
        kind=kind,
        original_name=original_name,
        rel_path=rel_path,
        content_type=content_type or _FORMAT_MIME.get(image_format, "image/png"),
        size_bytes=len(data),
        width=width,
        height=height,
    )
    db.add(asset)
    return asset


def _attach_website_assets(
    db: Session,
    project: Project,
    content: WebsiteContent,
    analyzer: WebsiteAnalyzer,
    notes: list[str],
) -> dict[str, Any]:
    identity: dict[str, Any] = {}
    downloaded_logo = None
    for logo_url in content.logo_candidates[:4]:
        try:
            data, image_format, content_type = analyzer.download_image(logo_url)
            downloaded_logo = _save_remote_asset(
                db,
                project,
                url=logo_url,
                data=data,
                image_format=image_format,
                content_type=content_type,
                kind="logo",
            )
            identity["logo_url"] = media_url(downloaded_logo.rel_path)
            identity["logo_asset_id"] = downloaded_logo.id
            notes.append("Downloaded the site's logo for use in advertisements.")
            break
        except WebsiteError as exc:
            notes.append(f"Logo candidate skipped: {exc.message}")
        except Exception as exc:  # noqa: BLE001
            logger.info("Logo download failed for %s: %s", logo_url, exc)

    downloaded_reference = None
    for image_url in content.imagery_candidates[:2]:
        if downloaded_logo and image_url == getattr(downloaded_logo, "source_url", None):
            continue
        try:
            data, image_format, content_type = analyzer.download_image(image_url)
            downloaded_reference = _save_remote_asset(
                db,
                project,
                url=image_url,
                data=data,
                image_format=image_format,
                content_type=content_type,
                kind="other",
            )
            identity["reference_image_url"] = media_url(downloaded_reference.rel_path)
            identity["reference_asset_id"] = downloaded_reference.id
            notes.append("Saved a website image as a visual reference.")
            break
        except WebsiteError as exc:
            notes.append(f"Image candidate skipped: {exc.message}")
        except Exception as exc:  # noqa: BLE001
            logger.info("Reference image download failed for %s: %s", image_url, exc)
    return identity


def analyze_website(
    db: Session, payload: AnalyzeUrlRequest, user_id: str
) -> Project:
    existing: Project | None = None
    if payload.project_id:
        existing = _project_or_404(db, payload.project_id, user_id)
        if existing.profile:
            raise AppError(
                "PROFILE_EXISTS",
                "This project already has a business profile. Update it instead.",
                409,
            )

    analyzer = WebsiteAnalyzer()
    content = analyzer.analyze(payload.url)
    data = BusinessUnderstandingAgent().from_website(content)
    strategy = MarketingStrategistAgent().generate(data, language="English")

    if existing is not None:
        project = existing
        project.source = "url"
        project.website_url = content.final_url
        project.status = "profile_ready"
        project.error = None
    else:
        project = Project(
            owner_id=user_id,
            source="url",
            website_url=content.final_url,
            status="profile_ready",
        )
        db.add(project)
        db.flush()

    business_name = clean_text(data.get("business_name") or content.site_name) or "New project"
    project.name = business_name[:200]

    notes = list(content.notes)
    identity_extra = _attach_website_assets(db, project, content, analyzer, notes)
    identity = dict(data.get("brand_identity") or {})
    identity.update(identity_extra)
    identity.update(
        {
            "website": content.final_url,
            "social_links": content.social_links,
            "emails": content.emails,
            "phones": content.phones,
            "contact_url": content.contact_url,
        }
    )
    data["brand_identity"] = identity

    project.analysis_notes = {
        "source": "website",
        "website_url": content.final_url,
        "pages": [{"url": page.url, "title": page.title} for page in content.pages],
        "used_playwright": content.used_playwright,
        "notes": notes,
        "meta_description": content.meta_description,
    }
    source_notes = {
        "source": "website",
        "website_url": content.final_url,
        "pages_analyzed": [page.url for page in content.pages],
        "used_playwright": content.used_playwright,
    }
    profile = _new_profile_row(project, data, strategy, source_notes=source_notes)
    db.add(profile)
    db.commit()
    db.refresh(project)
    return project


def update_profile(
    db: Session, payload: UpdateProfileRequest, user_id: str
) -> tuple[Project, str | None]:
    project = _project_or_404(db, payload.project_id, user_id)
    profile = project.profile
    if not profile:
        raise AppError(
            "PROFILE_MISSING",
            "This project does not have a business profile to update yet.",
            409,
        )

    updates = payload.model_dump(exclude_unset=True, exclude={"project_id", "regenerate_strategy"})
    for field, value in updates.items():
        if value is None:
            continue
        if field == "business_name":
            value = clean_text(value)[:200] or profile.business_name
        elif field == "category":
            value = clean_text(value)[:120] or profile.category
        elif field == "description":
            value = clean_text(value)
        elif field == "brand_tone":
            value = clean_text(value)[:120]
        elif field == "suggested_advertising_strategy":
            value = clean_text(value)[:2000]
        elif isinstance(value, list):
            value = [clean_text(str(item)) for item in value if clean_text(str(item))]
        setattr(profile, field, value)

    project.name = (profile.business_name or project.name)[:200]
    db.commit()

    warning: str | None = None
    if payload.regenerate_strategy:
        try:
            strategy = MarketingStrategistAgent().generate(
                profile_as_dict(profile), language="English"
            )
            profile.strategy = strategy
            profile.suggested_advertising_strategy = _strategy_summary(
                strategy, profile.suggested_advertising_strategy
            )
            project.status = "profile_ready"
            project.error = None
            db.commit()
        except AppError as exc:
            db.rollback()
            warning = f"Your edits were saved, but the strategy could not be refreshed: {exc.message}"
        except Exception:  # noqa: BLE001
            logger.exception("Strategy refresh failed")
            db.rollback()
            warning = "Your edits were saved, but the strategy could not be refreshed right now."

    db.refresh(project)
    return project, warning


def regenerate_strategy(db: Session, project_id: str, user_id: str) -> Project:
    project = _project_or_404(db, project_id, user_id)
    profile = project.profile
    if not profile:
        raise AppError("PROFILE_MISSING", "Add business information before creating a strategy.", 409)
    strategy = MarketingStrategistAgent().generate(profile_as_dict(profile), language="English")
    profile.strategy = strategy
    profile.suggested_advertising_strategy = _strategy_summary(
        strategy, profile.suggested_advertising_strategy
    )
    db.commit()
    db.refresh(project)
    return project
