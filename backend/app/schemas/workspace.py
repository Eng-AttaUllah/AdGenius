"""Schemas for workspace favorites, trash, account, billing info and feedback."""

from __future__ import annotations

import re
from datetime import datetime

from pydantic import AliasChoices, BaseModel, Field, field_validator

from app.schemas.ad import AdOut, ProjectDetail, ProjectSummary
from app.utils.security import normalize_username
from app.utils.text import clean_text

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
FEEDBACK_CATEGORIES = (
    "General feedback",
    "Feature request",
    "Bug report",
    "Help and support",
)


def _clean_optional_email(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip().lower()
    if not cleaned:
        return None
    if len(cleaned) > 320 or not _EMAIL_RE.match(cleaned):
        raise ValueError("Enter a valid email address, or leave it blank.")
    return cleaned


class ProjectFavoriteRequest(BaseModel):
    favorite: bool = True


class FavoriteAdOut(BaseModel):
    ad: AdOut
    project_id: str
    project_name: str
    business_name: str | None = None


class FavoritesOut(BaseModel):
    projects: list[ProjectSummary] = Field(default_factory=list)
    ads: list[FavoriteAdOut] = Field(default_factory=list)


class TrashedProjectOut(ProjectSummary):
    deleted_at: datetime


class TrashedAdOut(BaseModel):
    ad: AdOut
    project_id: str
    project_name: str
    business_name: str | None = None
    deleted_at: datetime


class TrashOut(BaseModel):
    projects: list[TrashedProjectOut] = Field(default_factory=list)
    ads: list[TrashedAdOut] = Field(default_factory=list)


class AccountPlanOut(BaseModel):
    key: str
    name: str
    price: str
    cadence: str
    description: str
    features: list[str] = Field(default_factory=list)
    billing_enabled: bool = False


class AccountUsageOut(BaseModel):
    projects: int = 0
    ads: int = 0
    favorite_projects: int = 0
    saved_ads: int = 0
    trashed_items: int = 0


class AccountOut(BaseModel):
    id: str
    display_name: str
    full_name: str | None = None
    username: str | None = None
    email: str | None = None
    profile_image: str | None = None
    auth_provider: str = "email"
    is_verified: bool = False
    google_linked: bool = False
    has_password: bool = True
    linked_providers: list[str] = Field(default_factory=list)
    plan: AccountPlanOut
    usage: AccountUsageOut
    created_at: datetime
    updated_at: datetime


class AccountUpdateRequest(BaseModel):
    display_name: str | None = Field(
        default=None,
        max_length=120,
        validation_alias=AliasChoices("display_name", "full_name"),
    )
    username: str | None = Field(default=None, max_length=30)
    email: str | None = Field(default=None, max_length=320)

    @field_validator("display_name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_text(value)[:120]
        if not cleaned:
            raise ValueError("Display name can't be empty.")
        return cleaned

    @field_validator("username")
    @classmethod
    def clean_username(cls, value: str | None) -> str | None:
        return normalize_username(value)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str | None) -> str | None:
        return _clean_optional_email(value)


class FeedbackCreateRequest(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=320)
    category: str = Field(default="General feedback", max_length=60)
    message: str = Field(min_length=5, max_length=4000)
    page_path: str | None = Field(default=None, max_length=500)

    @field_validator("name", "page_path")
    @classmethod
    def clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return clean_text(value)[:500] or None

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str | None) -> str | None:
        return _clean_optional_email(value)

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        cleaned = clean_text(value)
        if cleaned not in FEEDBACK_CATEGORIES:
            raise ValueError(f"Choose one of: {', '.join(FEEDBACK_CATEGORIES)}")
        return cleaned

    @field_validator("message")
    @classmethod
    def clean_message(cls, value: str) -> str:
        cleaned = clean_text(value)
        if len(cleaned) < 5:
            raise ValueError("Tell us a little more so we can understand your feedback.")
        return cleaned


class FeedbackReceiptOut(BaseModel):
    id: str
    category: str
    message: str
    status: str
    created_at: datetime
    note: str = "Thanks. Your feedback has been saved for review."


# Re-exported for route convenience.
__all__ = [
    "AccountOut",
    "AccountPlanOut",
    "AccountUpdateRequest",
    "AccountUsageOut",
    "FEEDBACK_CATEGORIES",
    "FavoriteAdOut",
    "FavoritesOut",
    "FeedbackCreateRequest",
    "FeedbackReceiptOut",
    "ProjectFavoriteRequest",
    "ProjectDetail",
    "TrashOut",
    "TrashedAdOut",
    "TrashedProjectOut",
]
