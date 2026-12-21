"""Trash listing, restore and permanent deletion endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.ad import AdOut, ProjectDetail
from app.schemas.workspace import TrashOut
from app.services import workspace_service
from app.services.serializers import serialize_ad, serialize_project_detail

router = APIRouter(prefix="/trash", tags=["trash"])


@router.get("", response_model=TrashOut)
def list_trash(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TrashOut:
    return workspace_service.list_trash(db, user.id)


@router.post("/projects/{project_id}/restore", response_model=ProjectDetail)
def restore_project(
    project_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectDetail:
    project = workspace_service.restore_project(db, project_id, user.id)
    return serialize_project_detail(project)


@router.delete("/projects/{project_id}")
def permanently_delete_project(
    project_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    workspace_service.permanently_delete_project(db, project_id, user.id)
    return {"message": "Project permanently deleted."}


@router.post("/ads/{ad_id}/restore", response_model=AdOut)
def restore_ad(
    ad_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AdOut:
    ad = workspace_service.restore_ad(db, ad_id, user.id)
    return serialize_ad(ad)


@router.delete("/ads/{ad_id}")
def permanently_delete_ad(
    ad_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    workspace_service.permanently_delete_ad(db, ad_id, user.id)
    return {"message": "Advertisement permanently deleted."}
