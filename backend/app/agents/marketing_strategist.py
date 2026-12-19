"""AGENT 3 — AI marketing strategist."""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.services.ai import get_text_provider
from app.services.ai.base import TextProvider
from app.utils.text import clean_text, unique_strings

SYSTEM_PROMPT = """You are a senior advertising strategist. Build a practical campaign
strategy for the supplied business profile.

CATEGORY PLAYBOOK (adapt to the actual category):
- Restaurant/Café: appetising food-focused visuals, signature dishes from the
  source, verified offers only, reservation/order CTA where appropriate.
- E-commerce/Retail: product-focused ads, product benefits, shopping CTA.
- Education/Training: learning opportunities, course benefits, enrolment CTA.
- Real estate: property-focused visuals, verified property features, inquiry CTA.
- Software/SaaS: product features, business benefits, demo/trial CTA only if
  the source supports it.
- Other categories: apply the same evidence-first approach.

RULES:
- Never invent discounts, guarantees, prices, awards, certifications, reviews,
  customer numbers or contact details.
- Base the main message and visual direction on the supplied profile.
- Choose a marketing objective and a CTA that fit the category.
- Recommend 1-3 advertisement types from this list: Promotional Poster,
  Product Advertisement, Business Advertisement, Social Media Advertisement,
  Website Banner, Sale Advertisement, Service Advertisement.
- Keep the strategy specific and actionable.

Return ONLY a JSON object with exactly these keys:
{
  "marketing_objective": "string",
  "target_audience": ["string"],
  "main_message": "string",
  "visual_direction": "string",
  "headline_direction": "string",
  "cta_recommendation": "string",
  "recommended_ad_types": ["string"],
  "rationale": "string"
}"""


class _Strategy(BaseModel):
    marketing_objective: str = ""
    target_audience: list[str] = Field(default_factory=list)
    main_message: str = ""
    visual_direction: str = ""
    headline_direction: str = ""
    cta_recommendation: str = ""
    recommended_ad_types: list[str] = Field(default_factory=list)
    rationale: str = ""

    @field_validator("target_audience", "recommended_ad_types", mode="before")
    @classmethod
    def wrap_string(cls, value: Any) -> Any:
        if isinstance(value, str):
            return [value] if value.strip() else []
        return value

    @field_validator("target_audience", "recommended_ad_types")
    @classmethod
    def clean_lists(cls, value: list[str]) -> list[str]:
        return unique_strings(value)

    @field_validator(
        "marketing_objective",
        "main_message",
        "visual_direction",
        "headline_direction",
        "cta_recommendation",
        "rationale",
    )
    @classmethod
    def clean_strings(cls, value: str) -> str:
        return clean_text(value)


class MarketingStrategistAgent:
    def __init__(self, text_provider: TextProvider | None = None) -> None:
        self._text_provider = text_provider

    @property
    def provider(self) -> TextProvider:
        return self._text_provider or get_text_provider()

    def generate(
        self,
        profile: dict[str, Any],
        *,
        ad_type: str | None = None,
        platform: str | None = None,
        marketing_objective: str | None = None,
        target_audience: str | None = None,
        language: str = "English",
    ) -> dict[str, Any]:
        request_context = {
            "ad_type": ad_type,
            "platform": platform,
            "requested_objective": marketing_objective,
            "requested_target_audience": target_audience,
            "language": language,
        }
        user_prompt = (
            "BUSINESS PROFILE\n"
            f"{json.dumps(profile, ensure_ascii=False, indent=2)}\n\n"
            "CAMPAIGN REQUEST\n"
            f"{json.dumps(request_context, ensure_ascii=False, indent=2)}\n\n"
            "Return the strategy JSON now."
        )
        raw = self.provider.generate_json(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_prompt,
            max_tokens=1600,
            temperature=0.4,
        )
        return _Strategy.model_validate(raw).model_dump()
