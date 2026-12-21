"""Feedback submission endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import User
from app.schemas.workspace import FeedbackCreateRequest, FeedbackReceiptOut
from app.services import workspace_service
from app.utils.rate_limit import rate_limit

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.post("", response_model=FeedbackReceiptOut, status_code=201)
def submit_feedback(
    payload: FeedbackCreateRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
    _rate: None = Depends(rate_limit),
) -> FeedbackReceiptOut:
    return workspace_service.create_feedback(db, payload)
