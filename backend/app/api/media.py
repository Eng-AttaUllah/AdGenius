"""Authenticated media delivery with ownership checks on every file."""

from __future__ import annotations

import mimetypes

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import (
    Ad,
    AdVersion,
    BrandKit,
    BusinessProfile,
    Project,
    UploadedAsset,
    User,
)
from app.services import file_storage
from app.utils.errors import AppError, NotFoundError

router = APIRouter(tags=["media"])


def _owns_media(db: Session, user: User, rel_path: str) -> bool:
    if user.profile_image == rel_path:
        return True

    asset = db.scalar(
        select(UploadedAsset).where(UploadedAsset.rel_path == rel_path)
    )
    if asset is not None:
        if asset.owner_id == user.id:
            return True
        if asset.project_id:
            owner = db.scalar(
                select(Project.owner_id).where(Project.id == asset.project_id)
            )
            if owner == user.id:
                return True
        if asset.brand_kit_id:
            owner = db.scalar(
                select(BrandKit.user_id).where(BrandKit.id == asset.brand_kit_id)
            )
            if owner == user.id:
                return True

    if db.scalar(
        select(BrandKit.id).where(
            BrandKit.user_id == user.id,
            BrandKit.logo_path == rel_path,
        )
    ) is not None:
        return True

    if db.scalar(
        select(BusinessProfile.id)
        .join(Project, BusinessProfile.project_id == Project.id)
        .where(
            Project.owner_id == user.id,
            BusinessProfile.logo_path == rel_path,
        )
    ) is not None:
        return True

    if db.scalar(
        select(Ad.id)
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user.id,
            or_(
                Ad.image_rel_path == rel_path,
                Ad.background_rel_path == rel_path,
            ),
        )
    ) is not None:
        return True

    if db.scalar(
        select(AdVersion.id)
        .join(Ad, AdVersion.ad_id == Ad.id)
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user.id,
            AdVersion.image_rel_path == rel_path,
        )
    ) is not None:
        return True

    return False


@router.get("/media/{rel_path:path}")
def get_media(
    rel_path: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FileResponse:
    cleaned = rel_path.lstrip("/")
    if not cleaned or "\\" in cleaned or "\x00" in cleaned:
        raise NotFoundError("The requested file could not be found.")
    try:
        file_path = file_storage.resolve_media_path(cleaned)
    except AppError as exc:
        raise NotFoundError("The requested file could not be found.") from exc
    if not file_path.is_file():
        raise NotFoundError("The requested file could not be found.")
    if not _owns_media(db, user, cleaned):
        raise NotFoundError("The requested file could not be found.")

    content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    if not content_type.startswith("image/"):
        content_type = "application/octet-stream"
    return FileResponse(
        path=file_path,
        media_type=content_type,
        headers={
            "Cache-Control": "private, max-age=300",
            "Vary": "Cookie",
            "X-Content-Type-Options": "nosniff",
        },
    )
