"""SQLAlchemy models.

The schema is intentionally auth-ready: every top-level entity has a nullable
owner_id so multi-user SaaS authentication can be added without a redesign.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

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
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    owner_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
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

    profile: Mapped["BusinessProfile | None"] = relationship(
        back_populates="project", cascade="all, delete-orphan", uselist=False
    )
    assets: Mapped[list["UploadedAsset"]] = relationship(
        back_populates="project", cascade="all, delete-orphan"
    )
    ads: Mapped[list["Ad"]] = relationship(
        back_populates="project", cascade="all, delete-orphan", order_by="Ad.created_at.desc()"
    )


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
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    project: Mapped[Project] = relationship(back_populates="profile")


class UploadedAsset(Base):
    __tablename__ = "uploaded_assets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=True, index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="other")  # logo | product | other
    original_name: Mapped[str] = mapped_column(String(255), default="")
    rel_path: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(String(100), default="image/png")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    project: Mapped[Project | None] = relationship(back_populates="assets")


class Ad(Base):
    __tablename__ = "ads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), index=True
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
    versions: Mapped[list["AdVersion"]] = relationship(
        back_populates="ad", cascade="all, delete-orphan", order_by="AdVersion.version_number"
    )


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
    "BusinessProfile",
    "Feedback",
    "Project",
    "UploadedAsset",
    "User",
    "utcnow",
]
