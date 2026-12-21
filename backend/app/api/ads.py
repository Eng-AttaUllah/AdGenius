"""Advertisement copy, image generation, editing, versioning and download endpoints."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.ad import (
    AdCopy,
    AdGenerateRequest,
    AdGenerateResponse,
    AdImageRequest,
    AdOut,
    AdSaveRequest,
    AdUpdateRequest,
    AdVersionOut,
    CopyVariationsResponse,
)
from app.services import ad_service
from app.services.serializers import serialize_ad, serialize_version
from app.utils.rate_limit import rate_limit

router = APIRouter(prefix="/ads", tags=["ads"])


@router.post("/generate-copy", response_model=CopyVariationsResponse)
def generate_copy(
    payload: AdGenerateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> CopyVariationsResponse:
    variations, strategy = ad_service.preview_copy(db, payload, user.id)
    return CopyVariationsResponse(
        variations=[AdCopy(**variation) for variation in variations],
        strategy=strategy,
    )


@router.post("/generate", response_model=AdGenerateResponse, status_code=202)
def generate_ads(
    payload: AdGenerateRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> AdGenerateResponse:
    ads = ad_service.generate_ads(db, payload, background_tasks, user.id)
    return AdGenerateResponse(
        ads=[serialize_ad(ad) for ad in ads],
        message=f"Queued {len(ads)} advertisement variation{'s' if len(ads) != 1 else ''} for generation.",
    )


@router.post("/generate-image", response_model=AdOut, status_code=202)
def generate_image(
    payload: AdImageRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> AdOut:
    ad = ad_service.regenerate_ad(db, payload.ad_id, background_tasks, user.id)
    return serialize_ad(ad)


@router.get("/{ad_id}", response_model=AdOut)
def get_ad(
    ad_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AdOut:
    return serialize_ad(ad_service.get_ad(db, ad_id, user.id))


@router.put("/{ad_id}", response_model=AdOut)
def update_ad(
    ad_id: str,
    payload: AdUpdateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AdOut:
    ad = ad_service.update_ad(db, ad_id, payload, user.id)
    return serialize_ad(ad)


@router.post("/{ad_id}/regenerate", response_model=AdOut, status_code=202)
def regenerate_ad(
    ad_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> AdOut:
    ad = ad_service.regenerate_ad(db, ad_id, background_tasks, user.id)
    return serialize_ad(ad)


@router.post("/{ad_id}/save", response_model=AdOut)
def save_ad(
    ad_id: str,
    payload: AdSaveRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AdOut:
    return serialize_ad(ad_service.set_saved(db, ad_id, payload.saved, user.id))


@router.delete("/{ad_id}")
def delete_ad(
    ad_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    ad_service.delete_ad(db, ad_id, user.id)
    return {"message": "Advertisement moved to Trash. You can restore it from Trash."}


@router.get("/{ad_id}/download")
def download_ad(
    ad_id: str,
    format: str = Query(default="png", pattern="^(png|jpg|jpeg)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    content, media_type, filename = ad_service.export_ad(db, ad_id, format, user.id)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/{ad_id}/versions", response_model=list[AdVersionOut])
def ad_versions(
    ad_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[AdVersionOut]:
    return [serialize_version(version) for version in ad_service.list_versions(db, ad_id, user.id)]


@router.post("/{ad_id}/versions/{version_id}/restore", response_model=AdOut)
def restore_ad_version(
    ad_id: str,
    version_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AdOut:
    return serialize_ad(ad_service.restore_version(db, ad_id, version_id, user.id))
