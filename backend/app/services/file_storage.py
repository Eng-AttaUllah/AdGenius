"""Local file storage for uploads and generated advertisements."""

from __future__ import annotations

import shutil
import uuid
from io import BytesIO
from pathlib import Path

from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError

from app.config import get_settings
from app.utils.errors import AppError

ALLOWED_FORMATS = {
    "PNG": ("png", "image/png"),
    "JPEG": ("jpg", "image/jpeg"),
    "WEBP": ("webp", "image/webp"),
}


def storage_root() -> Path:
    root = get_settings().storage_path
    root.mkdir(parents=True, exist_ok=True)
    return root


def ensure_storage_dirs() -> None:
    root = storage_root()
    for folder in ("uploads", "generated", "projects"):
        (root / folder).mkdir(parents=True, exist_ok=True)


def media_url(rel_path: str | None) -> str | None:
    if not rel_path:
        return None
    return f"/media/{rel_path.lstrip('/')}"


def resolve_media_path(rel_path: str) -> Path:
    root = storage_root().resolve()
    candidate = (root / rel_path).resolve()
    if not candidate.is_relative_to(root):
        raise AppError("INVALID_PATH", "The requested file is not available.", 400)
    return candidate


def _read_validated_image(upload: UploadFile) -> tuple[bytes, str, str, int, int]:
    settings = get_settings()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    data = upload.file.read(max_bytes + 1)
    if not data:
        raise AppError("EMPTY_FILE", f'"{upload.filename or "File"}" is empty.', 422)
    if len(data) > max_bytes:
        raise AppError(
            "IMAGE_TOO_LARGE",
            f'"{upload.filename or "Image"}" is larger than {settings.max_upload_mb} MB.',
            413,
        )

    try:
        with Image.open(BytesIO(data)) as probe:
            probe.verify()
        with Image.open(BytesIO(data)) as probe:
            image_format = (probe.format or "").upper()
            width, height = probe.size
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise AppError(
            "UNSUPPORTED_IMAGE",
            f'"{upload.filename or "File"}" is not a supported image. Upload PNG, JPG, JPEG or WEBP.',
            422,
        ) from exc

    if image_format not in ALLOWED_FORMATS:
        raise AppError(
            "UNSUPPORTED_IMAGE",
            f'"{upload.filename or "File"}" is not a supported image. Upload PNG, JPG, JPEG or WEBP.',
            422,
        )
    if width < 32 or height < 32:
        raise AppError("UNSUPPORTED_IMAGE", "Images must be at least 32 × 32 pixels.", 422)

    extension, content_type = ALLOWED_FORMATS[image_format]
    return data, extension, content_type, width, height


def save_upload(upload: UploadFile, *, project_id: str | None, kind: str) -> dict:
    """Validate and persist an uploaded image, returning metadata."""
    data, extension, content_type, width, height = _read_validated_image(upload)
    asset_id = str(uuid.uuid4())
    folder = project_id or "unassigned"
    rel_path = f"uploads/{folder}/{asset_id}.{extension}"
    destination = resolve_media_path(rel_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(data)

    original_name = Path(upload.filename or f"image.{extension}").name[:255]
    return {
        "id": asset_id,
        "kind": kind if kind in {"logo", "product", "other"} else "other",
        "original_name": original_name,
        "rel_path": rel_path,
        "content_type": content_type,
        "size_bytes": len(data),
        "width": width,
        "height": height,
    }


def save_profile_image(upload: UploadFile, *, user_id: str) -> str:
    """Validate and save a user's avatar under their protected profile folder."""
    data, extension, _content_type, _width, _height = _read_validated_image(upload)
    rel_path = f"profiles/{user_id}/{uuid.uuid4()}.{extension}"
    destination = resolve_media_path(rel_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(data)
    return rel_path


def save_bytes(rel_path: str, data: bytes) -> str:
    destination = resolve_media_path(rel_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(data)
    return rel_path


def copy_media(rel_path: str, new_rel_path: str) -> str:
    source = resolve_media_path(rel_path)
    destination = resolve_media_path(new_rel_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)
    return new_rel_path


def delete_media(rel_path: str | None) -> None:
    if not rel_path:
        return
    try:
        resolve_media_path(rel_path).unlink(missing_ok=True)
    except (OSError, AppError):
        pass


def delete_folder(rel_path: str) -> None:
    try:
        path = resolve_media_path(rel_path)
    except AppError:
        return
    if path.is_dir():
        shutil.rmtree(path, ignore_errors=True)


def ad_generated_folder(ad_id: str) -> str:
    return f"generated/{ad_id}"
