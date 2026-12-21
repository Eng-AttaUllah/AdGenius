"""Business analysis, profile creation and strategy endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.business import (
    AnalyzeUrlRequest,
    BusinessAnalysisResponse,
    CreateProfileRequest,
    UpdateProfileRequest,
)
from app.services import business_service
from app.services.serializers import serialize_profile
from app.utils.rate_limit import rate_limit

router = APIRouter(prefix="/business", tags=["business"])


@router.post("/analyze-url", response_model=BusinessAnalysisResponse)
def analyze_url(
    payload: AnalyzeUrlRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> BusinessAnalysisResponse:
    project = business_service.analyze_website(db, payload, user.id)
    return BusinessAnalysisResponse(
        project_id=project.id,
        profile=serialize_profile(project.profile),
        message="Website analyzed and business profile created.",
    )


@router.post("/create-profile", response_model=BusinessAnalysisResponse)
def create_profile(
    payload: CreateProfileRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BusinessAnalysisResponse:
    project = business_service.create_manual_profile(db, payload, user.id)
    return BusinessAnalysisResponse(
        project_id=project.id,
        profile=serialize_profile(project.profile),
        message="Business profile created.",
    )


@router.put("/update-profile", response_model=BusinessAnalysisResponse)
def update_profile(
    payload: UpdateProfileRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BusinessAnalysisResponse:
    project, warning = business_service.update_profile(db, payload, user.id)
    return BusinessAnalysisResponse(
        project_id=project.id,
        profile=serialize_profile(project.profile),
        message="Business profile updated." if not warning else "Your edits were saved.",
        warning=warning,
    )


@router.post("/{project_id}/strategy", response_model=BusinessAnalysisResponse)
def regenerate_strategy(
    project_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> BusinessAnalysisResponse:
    project = business_service.regenerate_strategy(db, project_id, user.id)
    return BusinessAnalysisResponse(
        project_id=project.id,
        profile=serialize_profile(project.profile),
        message="Advertising strategy refreshed.",
    )
