"""Validated image uploads (logos, product photos, other imagery)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import Project, UploadedAsset, User
from app.schemas.ad import UploadResponse
from app.services import file_storage
from app.services.serializers import serialize_asset
from app.utils.errors import AppError, NotFoundError

router = APIRouter(prefix="/uploads", tags=["uploads"])

ALLOWED_KINDS = {"logo", "product", "other"}
MAX_FILES_PER_REQUEST = 10


@router.post("", response_model=UploadResponse)
def upload_images(
    files: list[UploadFile] = File(...),
    kind: str = Form("other"),
    project_id: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UploadResponse:
    if kind not in ALLOWED_KINDS:
        raise AppError("INVALID_UPLOAD_KIND", "Upload kind must be logo, product or other.", 422)
    if not files:
        raise AppError("NO_FILES", "Choose at least one image to upload.", 422)
    if len(files) > MAX_FILES_PER_REQUEST:
        raise AppError("TOO_MANY_FILES", f"Upload at most {MAX_FILES_PER_REQUEST} images at a time.", 422)

    project = None
    if project_id:
        project = db.scalar(
            select(Project).where(Project.id == project_id, Project.owner_id == user.id)
        )
        if not project or project.deleted_at is not None:
            raise NotFoundError("That project could not be found.")

    saved_files: list[str] = []
    assets: list[UploadedAsset] = []
    try:
        for upload in files:
            meta = file_storage.save_upload(upload, project_id=project.id if project else None, kind=kind)
            saved_files.append(meta["rel_path"])
            asset = UploadedAsset(
                id=meta["id"],
                owner_id=user.id,
                project_id=project.id if project else None,
                kind=meta["kind"],
                original_name=meta["original_name"],
                rel_path=meta["rel_path"],
                content_type=meta["content_type"],
                size_bytes=meta["size_bytes"],
                width=meta["width"],
                height=meta["height"],
            )
            db.add(asset)
            assets.append(asset)
        db.commit()
        for asset in assets:
            db.refresh(asset)
    except Exception:
        db.rollback()
        for rel_path in saved_files:
            file_storage.delete_media(rel_path)
        raise

    return UploadResponse(assets=[serialize_asset(asset) for asset in assets], message="Images uploaded.")
