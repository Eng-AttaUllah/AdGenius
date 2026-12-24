"""Pydantic schemas for projects, ads and uploads."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.constants import (
    AD_TYPES,
    BACKGROUND_MODES,
    FONT_FAMILIES,
    IMAGE_POSITIONS,
    LAYOUTS,
    LOGO_POSITIONS,
    PLATFORMS,
    VISUAL_STYLES,
)
from app.schemas.business import AssetOut, BusinessProfileOut
from app.utils.text import clean_text, normalize_hex_color


class ProjectCreate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    source: Literal["url", "manual"] = "manual"
    website_url: str | None = None


class AdCopy(BaseModel):
    headline: str = ""
    secondary_headline: str = ""
    description: str = ""
    tagline: str = ""
    cta: str = ""
    caption: str = ""
    hashtags: list[str] = Field(default_factory=list)


class AdCopyOverride(BaseModel):
    """Selected copywriter copy supplied to the Create Ads flow."""

    headline: str = Field(min_length=1, max_length=120)
    secondary_headline: str = Field(default="", max_length=160)
    description: str = Field(default="", max_length=400)
    tagline: str = Field(default="", max_length=120)
    cta: str = Field(min_length=1, max_length=60)
    caption: str = Field(default="", max_length=400)
    hashtags: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("headline", "secondary_headline", "description", "tagline", "cta", "caption")
    @classmethod
    def clean_copy_text(cls, value: str) -> str:
        return clean_text(value)

    @field_validator("hashtags")
    @classmethod
    def clean_hashtags(cls, value: list[str]) -> list[str]:
        cleaned: list[str] = []
        for raw_tag in value:
            tag = clean_text(raw_tag).replace(" ", "")
            if not tag:
                continue
            tag = f"#{tag.lstrip('#')}"[:50]
            if tag != "#" and tag not in cleaned:
                cleaned.append(tag)
            if len(cleaned) >= 10:
                break
        return cleaned

    @model_validator(mode="after")
    def require_headline_and_cta(self) -> "AdCopyOverride":
        if not self.headline or not self.cta:
            raise ValueError("Selected copy must include a headline and call to action.")
        return self


class AdOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    project_id: str
    title: str
    ad_type: str
    platform: str
    width: int
    height: int
    visual_style: str
    marketing_objective: str
    target_audience: str
    language: str
    status: str
    progress: int
    status_message: str
    error: str | None
    copy_data: AdCopy = Field(alias="copy", serialization_alias="copy")
    settings: dict[str, Any]
    image_url: str | None
    background_url: str | None
    download_url: str
    is_saved: bool
    versions_count: int
    created_at: datetime
    updated_at: datetime


class AdVersionOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    version_number: int
    copy_data: dict[str, Any] = Field(alias="copy", serialization_alias="copy")
    settings: dict[str, Any]
    image_url: str | None
    note: str
    created_at: datetime


class ProjectSummary(BaseModel):
    id: str
    name: str
    source: str
    website_url: str | None
    status: str
    error: str | None
    business_name: str | None = None
    category: str | None = None
    ad_count: int = 0
    completed_ads: int = 0
    thumbnail_url: str | None = None
    is_favorite: bool = False
    created_at: datetime
    updated_at: datetime


class ProjectDetail(ProjectSummary):
    profile: BusinessProfileOut | None = None
    assets: list[AssetOut] = Field(default_factory=list)
    ads: list[AdOut] = Field(default_factory=list)
    analysis_notes: dict[str, Any] = Field(default_factory=dict)


class AdGenerateRequest(BaseModel):
    project_id: str
    ad_type: str = "Promotional Poster"
    platform: str = "Instagram"
    width: int = 1080
    height: int = 1080
    visual_style: str = "Modern"
    marketing_objective: str = "Brand awareness"
    target_audience: str = ""
    language: str = "English"
    number_of_variations: int = Field(default=3, ge=1, le=5)
    copy_override: AdCopyOverride | None = None

    @field_validator("ad_type")
    @classmethod
    def validate_ad_type(cls, value: str) -> str:
        if value not in AD_TYPES:
            raise ValueError(f"Choose one of: {', '.join(AD_TYPES)}")
        return value

    @field_validator("platform")
    @classmethod
    def validate_platform(cls, value: str) -> str:
        if value not in PLATFORMS:
            raise ValueError(f"Choose one of: {', '.join(PLATFORMS)}")
        return value

    @field_validator("visual_style")
    @classmethod
    def validate_style(cls, value: str) -> str:
        if value not in VISUAL_STYLES:
            raise ValueError(f"Choose one of: {', '.join(VISUAL_STYLES)}")
        return value

    @field_validator("width", "height")
    @classmethod
    def validate_dimensions(cls, value: int) -> int:
        if value < 320 or value > 4096:
            raise ValueError("Image dimensions must be between 320 and 4096 pixels.")
        return value

    @model_validator(mode="after")
    def validate_area(self) -> "AdGenerateRequest":
        if self.width * self.height > 25_000_000:
            raise ValueError("That image size is too large. Please choose a smaller format.")
        if self.copy_override is not None and self.number_of_variations != 1:
            raise ValueError("Selected copy can only be used for one ad. Choose 1 ad or remove the selected copy.")
        return self

    @field_validator("target_audience", "language")
    @classmethod
    def clean_optional_strings(cls, value: str) -> str:
        return clean_text(value)


class AdGenerateResponse(BaseModel):
    ads: list[AdOut]
    message: str


class CopyVariationsResponse(BaseModel):
    variations: list[AdCopy]
    strategy: dict[str, Any] = Field(default_factory=dict)


class AdImageRequest(BaseModel):
    ad_id: str = Field(min_length=1, max_length=64)


class AdUpdateRequest(BaseModel):
    """Partial update for an advertisement.

    Copy fields update the text, design fields update the render settings.
    Every update creates a version snapshot of the previous state.
    """

    headline: str | None = Field(default=None, max_length=120)
    secondary_headline: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, max_length=400)
    tagline: str | None = Field(default=None, max_length=120)
    cta: str | None = Field(default=None, max_length=60)

    layout: str | None = None
    background_mode: str | None = None
    background_color: str | None = None
    background_color_2: str | None = None
    text_color: str | None = None
    accent_color: str | None = None
    overlay_opacity: float | None = Field(default=None, ge=0.0, le=0.95)
    font_family: str | None = None
    font_scale: float | None = Field(default=None, ge=0.6, le=1.6)
    logo_position: str | None = None
    logo_scale: float | None = Field(default=None, ge=0.4, le=2.0)
    image_position: str | None = None
    width: int | None = Field(default=None, ge=320, le=4096)
    height: int | None = Field(default=None, ge=320, le=4096)

    @field_validator("headline", "secondary_headline", "description", "tagline", "cta")
    @classmethod
    def clean_text_fields(cls, value: str | None) -> str | None:
        return clean_text(value) if value is not None else None

    @field_validator("background_color", "background_color_2", "text_color", "accent_color")
    @classmethod
    def validate_colors(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_hex_color(value)
        if not normalized:
            raise ValueError("Colors must be hex values such as #0B1F3A.")
        return normalized

    @field_validator("layout")
    @classmethod
    def validate_layout(cls, value: str | None) -> str | None:
        if value is not None and value not in LAYOUTS:
            raise ValueError(f"Choose one of: {', '.join(LAYOUTS)}")
        return value

    @field_validator("background_mode")
    @classmethod
    def validate_background_mode(cls, value: str | None) -> str | None:
        if value is not None and value not in BACKGROUND_MODES:
            raise ValueError(f"Choose one of: {', '.join(BACKGROUND_MODES)}")
        return value

    @field_validator("font_family")
    @classmethod
    def validate_font_family(cls, value: str | None) -> str | None:
        if value is not None and value not in FONT_FAMILIES:
            raise ValueError(f"Choose one of: {', '.join(FONT_FAMILIES)}")
        return value

    @field_validator("logo_position")
    @classmethod
    def validate_logo_position(cls, value: str | None) -> str | None:
        if value is not None and value not in LOGO_POSITIONS:
            raise ValueError(f"Choose one of: {', '.join(LOGO_POSITIONS)}")
        return value

    @field_validator("image_position")
    @classmethod
    def validate_image_position(cls, value: str | None) -> str | None:
        if value is not None and value not in IMAGE_POSITIONS:
            raise ValueError(f"Choose one of: {', '.join(IMAGE_POSITIONS)}")
        return value

    @model_validator(mode="after")
    def validate_size(self) -> "AdUpdateRequest":
        if self.width and self.height and self.width * self.height > 25_000_000:
            raise ValueError("That image size is too large.")
        return self


class AdSaveRequest(BaseModel):
    saved: bool = True


class UploadResponse(BaseModel):
    assets: list[AssetOut]
    message: str = "Upload complete."
