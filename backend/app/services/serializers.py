"""Convert SQLAlchemy entities into API response schemas."""

from __future__ import annotations

from app.models import Ad, AdVersion, BusinessProfile, Project, UploadedAsset
from app.schemas.ad import AdCopy, AdOut, AdVersionOut, ProjectDetail, ProjectSummary
from app.schemas.business import AssetOut, BusinessProfileOut
from app.schemas.workspace import TrashedProjectOut
from app.services.file_storage import media_url


def _cache_busted(rel_path: str | None, updated_at) -> str | None:
    url = media_url(rel_path)
    if not url:
        return None
    return f"{url}?v={int(updated_at.timestamp()) if updated_at else 0}"


def serialize_asset(asset: UploadedAsset) -> AssetOut:
    return AssetOut(
        id=asset.id,
        kind=asset.kind,
        original_name=asset.original_name,
        url=media_url(asset.rel_path) or "",
        content_type=asset.content_type,
        size_bytes=asset.size_bytes,
        width=asset.width,
        height=asset.height,
    )


def serialize_profile(profile: BusinessProfile) -> BusinessProfileOut:
    return BusinessProfileOut.model_validate(profile)


def serialize_ad(ad: Ad) -> AdOut:
    copy = AdCopy(**(ad.copy or {}))
    return AdOut(
        id=ad.id,
        project_id=ad.project_id,
        title=ad.title,
        ad_type=ad.ad_type,
        platform=ad.platform,
        width=ad.width,
        height=ad.height,
        visual_style=ad.visual_style,
        marketing_objective=ad.marketing_objective,
        target_audience=ad.target_audience,
        language=ad.language,
        status=ad.status,
        progress=ad.progress,
        status_message=ad.status_message,
        error=ad.error,
        copy_data=copy,
        settings=ad.settings or {},
        image_url=_cache_busted(ad.image_rel_path, ad.updated_at),
        background_url=_cache_busted(ad.background_rel_path, ad.updated_at),
        download_url=f"/api/ads/{ad.id}/download",
        is_saved=ad.is_saved,
        versions_count=len(ad.versions),
        created_at=ad.created_at,
        updated_at=ad.updated_at,
    )


def serialize_version(version: AdVersion) -> AdVersionOut:
    return AdVersionOut(
        id=version.id,
        version_number=version.version_number,
        copy_data=version.copy or {},
        settings={key: value for key, value in (version.settings or {}).items() if not key.startswith("_")},
        image_url=_cache_busted(version.image_rel_path, version.created_at),
        note=version.note,
        created_at=version.created_at,
    )


def serialize_project_summary(project: Project, *, include_deleted_ads: bool = False) -> ProjectSummary:
    ads = list(project.ads) if include_deleted_ads else [ad for ad in project.ads if ad.deleted_at is None]
    completed = [ad for ad in ads if ad.status == "completed" and ad.image_rel_path]
    thumbnail = _cache_busted(completed[0].image_rel_path, completed[0].updated_at) if completed else None
    return ProjectSummary(
        id=project.id,
        name=project.name,
        source=project.source,
        website_url=project.website_url,
        status=project.status,
        error=project.error,
        business_name=project.profile.business_name if project.profile else None,
        category=project.profile.category if project.profile else None,
        ad_count=len(ads),
        completed_ads=len(completed),
        thumbnail_url=thumbnail,
        is_favorite=bool(project.is_favorite),
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def serialize_trashed_project(project: Project) -> TrashedProjectOut:
    summary = serialize_project_summary(project, include_deleted_ads=True)
    return TrashedProjectOut(**summary.model_dump(), deleted_at=project.deleted_at)


def serialize_project_detail(project: Project) -> ProjectDetail:
    summary = serialize_project_summary(project)
    active_ads = [ad for ad in project.ads if ad.deleted_at is None]
    return ProjectDetail(
        **summary.model_dump(),
        profile=serialize_profile(project.profile) if project.profile else None,
        assets=[serialize_asset(asset) for asset in project.assets],
        ads=[serialize_ad(ad) for ad in active_ads],
        analysis_notes=project.analysis_notes or {},
    )
