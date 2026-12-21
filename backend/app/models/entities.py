"""SQLAlchemy models.

The schema is intentionally auth-ready: every top-level entity has a nullable
owner_id so multi-user SaaS authentication can be added without a redesign.
Existing table names and columns are preserved for API compatibility.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship, synonym

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str | None] = mapped_column(String(320), unique=True, nullable=True)
    display_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    plan: Mapped[str] = mapped_column(String(30), default="free", server_default="free")
    username: Mapped[str | None] = mapped_column(
        String(80), unique=True, nullable=True, index=True
    )
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_id: Mapped[str | None] = mapped_column(
        String(255), unique=True, nullable=True, index=True
    )
    auth_provider: Mapped[str] = mapped_column(
        String(30), default="email", server_default="email", nullable=False
    )
    profile_image: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=text("true"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    # Logical names from the database specification map onto the existing
    # physical columns so both API and future code can use either name.
    full_name = synonym("display_name")
    subscription_plan = synonym("plan")

    projects: Mapped[list["Project"]] = relationship(
        back_populates="owner", cascade="all, delete-orphan", passive_deletes=True
    )
    brand_kits: Mapped[list["BrandKit"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    sessions: Mapped[list["AuthSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    auth_tokens: Mapped[list["AuthToken"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(200), default="New project")
    source: Mapped[str] = mapped_column(String(20), default="manual")  # url | manual
    website_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="draft", index=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    analysis_notes: Mapped[dict] = mapped_column(JSON, default=dict)
    is_favorite: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    owner: Mapped[User | None] = relationship(back_populates="projects")
    profile: Mapped["BusinessProfile | None"] = relationship(
        back_populates="project", cascade="all, delete-orphan", uselist=False
    )
    assets: Mapped[list["UploadedAsset"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    ads: Mapped[list["Ad"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", order_by="Ad.created_at.desc()"
    )
    generation_history: Mapped[list["GenerationHistory"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", passive_deletes=True
    )

    user_id = synonym("owner_id")
    project_name = synonym("name")
    project_status = synonym("status")

    @property
    def business_name(self) -> str | None:
        return self.profile.business_name if self.profile is not None else None

    @property
    def business_category(self) -> str | None:
        return self.profile.category if self.profile is not None else None

    @property
    def business_description(self) -> str | None:
        return self.profile.description if self.profile is not None else None


class BusinessProfile(Base):
    __tablename__ = "business_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), unique=True, index=True
    )
    business_name: Mapped[str] = mapped_column(String(200), default="")
    category: Mapped[str] = mapped_column(String(120), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    products: Mapped[list] = mapped_column(JSON, default=list)
    services: Mapped[list] = mapped_column(JSON, default=list)
    target_audience: Mapped[list] = mapped_column(JSON, default=list)
    brand_colors: Mapped[list] = mapped_column(JSON, default=list)
    unique_selling_points: Mapped[list] = mapped_column(JSON, default=list)
    brand_tone: Mapped[str] = mapped_column(String(120), default="")
    brand_fonts: Mapped[list] = mapped_column(JSON, default=list)
    marketing_opportunities: Mapped[list] = mapped_column(JSON, default=list)
    suggested_advertising_strategy: Mapped[str] = mapped_column(Text, default="")
    brand_identity: Mapped[dict] = mapped_column(JSON, default=dict)
    strategy: Mapped[dict] = mapped_column(JSON, default=dict)
    source_notes: Mapped[dict] = mapped_column(JSON, default=dict)
    logo_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    marketing_strategy = synonym("strategy")

    project: Mapped[Project] = relationship(back_populates="profile")
    advertisements: Mapped[list["Ad"]] = relationship(
        back_populates="business_profile", passive_deletes=True
    )

    @property
    def products_services(self) -> dict[str, list]:
        return {
            "products": list(self.products or []),
            "services": list(self.services or []),
        }


class BrandKit(Base):
    __tablename__ = "brand_kits"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    brand_name: Mapped[str] = mapped_column(String(200), default="")
    business_name: Mapped[str] = mapped_column(String(200), default="")
    logo_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    primary_color: Mapped[str] = mapped_column(String(20), default="")
    secondary_color: Mapped[str] = mapped_column(String(20), default="")
    accent_color: Mapped[str] = mapped_column(String(20), default="")
    font_family: Mapped[str] = mapped_column(String(120), default="")
    brand_description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="brand_kits")
    assets: Mapped[list["UploadedAsset"]] = relationship(
        back_populates="brand_kit", cascade="all, delete-orphan", passive_deletes=True
    )


class UploadedAsset(Base):
    __tablename__ = "uploaded_assets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    project_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=True, index=True
    )
    brand_kit_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("brand_kits.id", ondelete="CASCADE"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="other")  # logo | product | other
    original_name: Mapped[str] = mapped_column(String(255), default="")
    rel_path: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(String(100), default="image/png")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    owner: Mapped[User | None] = relationship()
    project: Mapped[Project | None] = relationship(back_populates="assets")
    brand_kit: Mapped[BrandKit | None] = relationship(back_populates="assets")

    file_name = synonym("original_name")
    file_path = synonym("rel_path")
    file_type = synonym("content_type")
    file_size = synonym("size_bytes")
    asset_category = synonym("kind")


class Ad(Base):
    __tablename__ = "ads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    business_profile_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("business_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    parent_ad_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    title: Mapped[str] = mapped_column(String(240), default="Advertisement")
    ad_type: Mapped[str] = mapped_column(String(80), default="Promotional Poster")
    platform: Mapped[str] = mapped_column(String(80), default="Instagram")
    width: Mapped[int] = mapped_column(Integer, default=1080)
    height: Mapped[int] = mapped_column(Integer, default=1080)
    visual_style: Mapped[str] = mapped_column(String(60), default="Modern")
    marketing_objective: Mapped[str] = mapped_column(String(120), default="Brand awareness")
    target_audience: Mapped[str] = mapped_column(Text, default="")
    language: Mapped[str] = mapped_column(String(60), default="English")
    status: Mapped[str] = mapped_column(String(40), default="queued", index=True)
    progress: Mapped[int] = mapped_column(Integer, default=0)
    status_message: Mapped[str] = mapped_column(String(240), default="Queued")
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    copy: Mapped[dict] = mapped_column(JSON, default=dict)
    settings: Mapped[dict] = mapped_column(JSON, default=dict)
    background_prompt: Mapped[str | None] = mapped_column(Text, nullable=True)
    background_rel_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_rel_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_saved: Mapped[bool] = mapped_column(Boolean, default=False)
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    project: Mapped[Project] = relationship(back_populates="ads")
    business_profile: Mapped[BusinessProfile | None] = relationship(back_populates="advertisements")
    versions: Mapped[list["AdVersion"]] = relationship(
        back_populates="ad", cascade="all, delete-orphan", order_by="AdVersion.version_number"
    )
    generation_history: Mapped[list["GenerationHistory"]] = relationship(
        back_populates="advertisement", cascade="all, delete-orphan", passive_deletes=True
    )

    advertisement_type = synonym("ad_type")
    image_path = synonym("image_rel_path")
    generation_status = synonym("status")
    is_favorite = synonym("is_saved")

    def _copy_field(self, key: str) -> str:
        return str((self.copy or {}).get(key) or "")

    def _set_copy_field(self, key: str, value: str | None) -> None:
        self.copy = {**(self.copy or {}), key: value or ""}

    @property
    def headline(self) -> str:
        return self._copy_field("headline")

    @headline.setter
    def headline(self, value: str | None) -> None:
        self._set_copy_field("headline", value)

    @property
    def description(self) -> str:
        return self._copy_field("description")

    @description.setter
    def description(self, value: str | None) -> None:
        self._set_copy_field("description", value)

    @property
    def tagline(self) -> str:
        return self._copy_field("tagline")

    @tagline.setter
    def tagline(self, value: str | None) -> None:
        self._set_copy_field("tagline", value)

    @property
    def call_to_action(self) -> str:
        return self._copy_field("cta")

    @call_to_action.setter
    def call_to_action(self, value: str | None) -> None:
        self._set_copy_field("cta", value)

    @property
    def social_caption(self) -> str:
        return self._copy_field("caption")

    @social_caption.setter
    def social_caption(self, value: str | None) -> None:
        self._set_copy_field("caption", value)


class AdVersion(Base):
    __tablename__ = "ad_versions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    ad_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("ads.id", ondelete="CASCADE"), index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, default=1)
    copy: Mapped[dict] = mapped_column(JSON, default=dict)
    settings: Mapped[dict] = mapped_column(JSON, default=dict)
    image_rel_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    note: Mapped[str] = mapped_column(String(240), default="Manual edit")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    ad: Mapped[Ad] = relationship(back_populates="versions")


class GenerationHistory(Base):
    __tablename__ = "generation_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), index=True
    )
    advertisement_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("ads.id", ondelete="CASCADE"), nullable=True, index=True
    )
    generation_type: Mapped[str] = mapped_column(String(60), default="ad_generation")
    generation_status: Mapped[str] = mapped_column(String(40), default="queued")
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped[Project] = relationship(back_populates="generation_history")
    advertisement: Mapped[Ad | None] = relationship(back_populates="generation_history")


class AuthSession(Base):
    """Server-side session. Only a SHA-256 hash of the cookie token is stored."""

    __tablename__ = "auth_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, index=True
    )
    remember_me: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[User] = relationship(back_populates="sessions")


class AuthToken(Base):
    """Single-use email verification / password reset token, stored hashed."""

    __tablename__ = "auth_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, index=True
    )
    token_type: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped[User] = relationship(back_populates="auth_tokens")


class Feedback(Base):
    __tablename__ = "feedback"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    category: Mapped[str] = mapped_column(String(60), default="General feedback")
    message: Mapped[str] = mapped_column(Text)
    page_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="new")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


__all__ = [
    "Ad",
    "AdVersion",
    "AuthSession",
    "AuthToken",
    "BrandKit",
    "BusinessProfile",
    "Feedback",
    "GenerationHistory",
    "Project",
    "UploadedAsset",
    "User",
    "utcnow",
]
