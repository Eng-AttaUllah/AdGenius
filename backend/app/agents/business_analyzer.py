"""AGENT 2 — Business understanding agent.

Produces a structured business profile from website content or manual input.
The prompt is deliberately strict about not inventing facts.
"""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.services.ai import get_text_provider
from app.services.ai.base import TextProvider
from app.services.website_fetcher import WebsiteContent
from app.utils.text import clean_text, normalize_colors, truncate, unique_strings

SYSTEM_PROMPT = """You are a meticulous brand researcher for an advertising platform.

You will receive verified source material about a business (website text and/or
information supplied by the business owner). Build a structured business profile.

STRICT RULES:
- Use only facts present in the source material. Do not invent achievements,
  reviews, certifications, awards, discounts, prices, guarantees, product
  features, contact details or customer numbers.
- If a field is not supported by the source, return "" or [].
- You may infer a reasonable target audience and brand tone only when clearly
  supported by the category and content. Keep inferences conservative.
- Marketing opportunities are recommendations, not factual claims.
- Brand colors may only be chosen from the hex colors explicitly supplied.
- Write the description in 2-4 concise sentences using the source facts.
- Never mention that you are an AI.

Return ONLY a JSON object with exactly these keys:
{
  "business_name": "string",
  "category": "string",
  "description": "string",
  "products": ["string"],
  "services": ["string"],
  "target_audience": ["string"],
  "brand_colors": ["#RRGGBB"],
  "unique_selling_points": ["string"],
  "brand_tone": "string",
  "marketing_opportunities": ["string"],
  "suggested_advertising_strategy": "string",
  "brand_identity": {
    "tagline": "string",
    "positioning": "string",
    "visual_notes": "string"
  }
}"""


class _AIProfile(BaseModel):
    business_name: str = ""
    category: str = ""
    description: str = ""
    products: list[str] = Field(default_factory=list)
    services: list[str] = Field(default_factory=list)
    target_audience: list[str] = Field(default_factory=list)
    brand_colors: list[str] = Field(default_factory=list)
    unique_selling_points: list[str] = Field(default_factory=list)
    brand_tone: str = ""
    marketing_opportunities: list[str] = Field(default_factory=list)
    suggested_advertising_strategy: str = ""
    brand_identity: dict[str, Any] = Field(default_factory=dict)

    @field_validator("products", "services", "target_audience", "unique_selling_points", "marketing_opportunities")
    @classmethod
    def clean_lists(cls, value: list[str]) -> list[str]:
        return unique_strings(value)

    @field_validator("business_name", "category", "description", "brand_tone", "suggested_advertising_strategy")
    @classmethod
    def clean_strings(cls, value: str) -> str:
        return clean_text(value)


class BusinessUnderstandingAgent:
    def __init__(self, text_provider: TextProvider | None = None) -> None:
        self._text_provider = text_provider

    @property
    def provider(self) -> TextProvider:
        return self._text_provider or get_text_provider()

    def _understand(self, source: str, fallback_name: str = "") -> dict[str, Any]:
        user_prompt = (
            "SOURCE MATERIAL\n"
            "================\n"
            f"{truncate(source, 32000)}\n\n"
            "Create the business profile JSON now."
        )
        raw = self.provider.generate_json(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_prompt,
            max_tokens=3000,
            temperature=0.25,
        )
        profile = _AIProfile.model_validate(raw)
        data = profile.model_dump()
        data["business_name"] = data["business_name"] or fallback_name
        data["description"] = truncate(data["description"], 1200)
        data["brand_colors"] = normalize_colors(data["brand_colors"])
        data["brand_identity"] = {
            key: clean_text(str(value))
            for key, value in (data.get("brand_identity") or {}).items()
            if value
        }
        return data

    def from_website(self, content: WebsiteContent) -> dict[str, Any]:
        source_parts = [
            f"Website: {content.url}",
            f"Site name: {content.site_name}",
            f"Meta description: {content.meta_description}",
            f"Extracted brand colours: {', '.join(content.brand_colors) or 'none'}",
            f"Detected social profiles: {json.dumps(content.social_links)}",
            "",
            "PAGE CONTENT",
            content.combined_text,
        ]
        data = self._understand("\n".join(source_parts), fallback_name=content.site_name)
        if not data["brand_colors"]:
            data["brand_colors"] = content.brand_colors
        data["brand_identity"].update(
            {
                "website": content.final_url,
                "social_links": content.social_links,
                "emails": content.emails,
                "phones": content.phones,
            }
        )
        return data

    def from_manual(self, payload: dict[str, Any]) -> dict[str, Any]:
        source = (
            "Business-supplied information\n"
            "==============================\n"
            f"Business name: {payload.get('business_name', '')}\n"
            f"Category: {payload.get('category', '')}\n"
            f"Description: {payload.get('description', '')}\n"
            f"Products: {json.dumps(payload.get('products', []))}\n"
            f"Services: {json.dumps(payload.get('services', []))}\n"
            f"Target audience: {json.dumps(payload.get('target_audience', []))}\n"
            f"Brand colors: {json.dumps(payload.get('brand_colors', []))}\n"
            f"Unique selling points: {json.dumps(payload.get('unique_selling_points', []))}\n"
            f"Brand tone: {payload.get('brand_tone', '')}\n"
            f"Additional marketing details: {payload.get('marketing_details', '')}\n"
        )
        data = self._understand(source, fallback_name=payload.get("business_name", ""))
        # Manual values are authoritative: never let the model drop supplied facts.
        data["business_name"] = payload.get("business_name") or data["business_name"]
        data["category"] = payload.get("category") or data["category"]
        data["description"] = payload.get("description") or data["description"]
        for field in ("products", "services", "target_audience", "unique_selling_points"):
            supplied = unique_strings(payload.get(field, []))
            if supplied:
                data[field] = unique_strings([*supplied, *data[field]])
        if payload.get("brand_colors"):
            data["brand_colors"] = normalize_colors(payload["brand_colors"])
        if payload.get("brand_tone"):
            data["brand_tone"] = payload["brand_tone"]
        if payload.get("marketing_details"):
            data["brand_identity"]["marketing_details"] = payload["marketing_details"]
        return data
