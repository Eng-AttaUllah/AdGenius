"""Local workspace account, plan and usage endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.workspace import AccountOut, AccountUpdateRequest
from app.services import workspace_service

router = APIRouter(prefix="/account", tags=["account"])


@router.get("", response_model=AccountOut)
def get_account(db: Session = Depends(get_db)) -> AccountOut:
    account = workspace_service.get_or_create_account(db)
    return workspace_service.serialize_account(account, db)


@router.patch("", response_model=AccountOut)
def update_account(payload: AccountUpdateRequest, db: Session = Depends(get_db)) -> AccountOut:
    account = workspace_service.update_account(db, payload)
    return workspace_service.serialize_account(account, db)
