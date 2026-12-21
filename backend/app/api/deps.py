"""Shared FastAPI dependencies for authenticated requests."""

from __future__ import annotations

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.services import auth_service
from app.services.auth_service import AuthContext
from app.utils.errors import AppError


def get_optional_auth(
    request: Request, db: Session = Depends(get_db)
) -> AuthContext | None:
    return auth_service.resolve_current_auth(db, request)


def get_current_auth(
    auth: AuthContext | None = Depends(get_optional_auth),
) -> AuthContext:
    if auth is None:
        raise AppError("UNAUTHENTICATED", "Please sign in to continue.", 401)
    return auth


def get_current_user(auth: AuthContext = Depends(get_current_auth)) -> User:
    return auth.user
