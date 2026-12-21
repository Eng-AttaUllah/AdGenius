"""Favorited project and advertisement endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.ad import ProjectSummary
from app.schemas.workspace import FavoritesOut, ProjectFavoriteRequest
from app.services import workspace_service
from app.services.serializers import serialize_project_summary

router = APIRouter(prefix="/favorites", tags=["favorites"])


@router.get("", response_model=FavoritesOut)
def list_favorites(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> FavoritesOut:
    return workspace_service.list_favorites(db, user.id)


@router.post("/projects/{project_id}", response_model=ProjectSummary)
def favorite_project(
    project_id: str,
    payload: ProjectFavoriteRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectSummary:
    project = workspace_service.set_project_favorite(db, project_id, payload, user.id)
    return serialize_project_summary(project)
