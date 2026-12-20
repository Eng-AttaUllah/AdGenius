"""Pydantic request/response schemas for business analysis."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.constants import FONT_FAMILIES
from app.utils.text import clean_text, normalize_colors, unique_strings


def _clean_list(values: list[str] | None) -> list[str]:
    return unique_strings(values or [])


def _clean_fonts(values: list[str] | None) -> list[str]:
    fonts: list[str] = []
    for raw in values or []:
        value = clean_text(str(raw)).lower()
        if not value:
            continue
        if value not in FONT_FAMILIES:
            raise ValueError(f"Choose fonts from: {', '.join(FONT_FAMILIES)}.")
        if value not in fonts:
            fonts.append(value)
    if len(fonts) > len(FONT_FAMILIES):
        raise ValueError("Choose no more than three brand fonts.")
    return fonts


class AnalyzeUrlRequest(BaseModel):
    url: str = Field(min_length=3, max_length=2048)
    project_id: str | None = None

    @field_validator("url")
    @classmethod
    def strip_url(cls, value: str) -> str:
        return value.strip()


class CreateProfileRequest(BaseModel):
    project_id: str | None = None
    business_name: str = Field(min_length=1, max_length=200)
    category: str = Field(default="Other", max_length=120)
    description: str = Field(min_length=10, max_length=5000)
    products: list[str] = Field(default_factory=list)
    services: list[str] = Field(default_factory=list)
    target_audience: list[str] = Field(default_factory=list)
    brand_colors: list[str] = Field(default_factory=list)
    unique_selling_points: list[str] = Field(default_factory=list)
    brand_tone: str = Field(default="", max_length=120)
    brand_fonts: list[str] = Field(default_factory=list)
    marketing_details: str = Field(default="", max_length=2000)
    asset_ids: list[str] = Field(default_factory=list)

    @field_validator("business_name", "category", "description", "brand_tone", "marketing_details")
    @classmethod
    def clean_strings(cls, value: str) -> str:
        return clean_text(value)

    @field_validator("products", "services", "target_audience", "unique_selling_points")
    @classmethod
    def clean_lists(cls, value: list[str]) -> list[str]:
        return _clean_list(value)

    @field_validator("brand_colors")
    @classmethod
    def validate_colors(cls, value: list[str]) -> list[str]:
        colors = normalize_colors(value)
        if value and not colors:
            raise ValueError("Brand colors must be hex values such as #0B1F3A.")
        return colors

    @field_validator("brand_fonts")
    @classmethod
    def validate_fonts(cls, value: list[str]) -> list[str]:
        return _clean_fonts(value)


class UpdateProfileRequest(BaseModel):
    project_id: str
    business_name: str | None = Field(default=None, max_length=200)
    category: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=5000)
    products: list[str] | None = None
    services: list[str] | None = None
    target_audience: list[str] | None = None
    brand_colors: list[str] | None = None
    unique_selling_points: list[str] | None = None
    brand_tone: str | None = Field(default=None, max_length=120)
    brand_fonts: list[str] | None = None
    marketing_opportunities: list[str] | None = None
    suggested_advertising_strategy: str | None = None
    regenerate_strategy: bool = True

    @field_validator(
        "business_name", "category", "description", "brand_tone", "suggested_advertising_strategy"
    )
    @classmethod
    def clean_optional_strings(cls, value: str | None) -> str | None:
        return clean_text(value) if value is not None else None

    @field_validator("products", "services", "target_audience", "unique_selling_points", "marketing_opportunities")
    @classmethod
    def clean_optional_lists(cls, value: list[str] | None) -> list[str] | None:
        return _clean_list(value) if value is not None else None

    @field_validator("brand_colors")
    @classmethod
    def validate_optional_colors(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        colors = normalize_colors(value)
        if value and not colors:
            raise ValueError("Brand colors must be hex values such as #0B1F3A.")
        return colors

    @field_validator("brand_fonts")
    @classmethod
    def validate_optional_fonts(cls, value: list[str] | None) -> list[str] | None:
        return _clean_fonts(value) if value is not None else None


class StrategyOut(BaseModel):
    marketing_objective: str = ""
    target_audience: list[str] = Field(default_factory=list)
    main_message: str = ""
    visual_direction: str = ""
    headline_direction: str = ""
    cta_recommendation: str = ""
    recommended_ad_types: list[str] = Field(default_factory=list)
    rationale: str = ""


class BusinessProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    business_name: str
    category: str
    description: str
    products: list[str]
    services: list[str]
    target_audience: list[str]
    brand_colors: list[str]
    unique_selling_points: list[str]
    brand_tone: str
    brand_fonts: list[str] = Field(default_factory=list)
    marketing_opportunities: list[str]
    suggested_advertising_strategy: str
    brand_identity: dict[str, Any]
    strategy: dict[str, Any]
    source_notes: dict[str, Any]
    updated_at: datetime


class AssetOut(BaseModel):
    id: str
    kind: str
    original_name: str
    url: str
    content_type: str
    size_bytes: int
    width: int | None = None
    height: int | None = None


class BusinessAnalysisResponse(BaseModel):
    project_id: str
    profile: BusinessProfileOut
    message: str = "Business profile ready."
    warning: str | None = None
