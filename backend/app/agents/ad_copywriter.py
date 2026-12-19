"""AGENT 4 — Advertising copywriter."""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.services.ai import get_text_provider
from app.services.ai.base import TextProvider
from app.utils.text import clean_text, truncate, unique_strings

SYSTEM_PROMPT = """You are an award-winning advertising copywriter.

Write persuasive, concise, professional copy for the supplied business and
campaign strategy.

HARD RULES:
- Never invent or imply discounts, prices, guarantees, certifications, awards,
  reviews, customer counts, limited-time offers or product features that are not
  explicitly present in the business profile.
- Stay strictly relevant to the business, category, audience and platform.
- Do not use placeholder text such as [Product] or Lorem Ipsum.
- Respect the requested language. Keep brand names unchanged.
- Each variation must use a genuinely different angle (for example benefit-led,
  audience-led, brand-led, product-led, or occasion-led).
- Headline: max 70 characters. Secondary headline: max 90 characters.
  Description: max 220 characters. Tagline: max 60 characters. CTA: max 30
  characters. Social caption: max 300 characters.
- Hashtags: 3-8 relevant tags, each beginning with #.

Return ONLY a JSON object:
{
  "variations": [
    {
      "headline": "string",
      "secondary_headline": "string",
      "description": "string",
      "tagline": "string",
      "cta": "string",
      "caption": "string",
      "hashtags": ["#string"]
    }
  ]
}"""


class _Variation(BaseModel):
    headline: str = ""
    secondary_headline: str = ""
    description: str = ""
    tagline: str = ""
    cta: str = ""
    caption: str = ""
    hashtags: list[str] = Field(default_factory=list)

    @field_validator("headline", "secondary_headline", "description", "tagline", "cta", "caption")
    @classmethod
    def clean_strings(cls, value: str) -> str:
        return clean_text(value)

    @field_validator("hashtags")
    @classmethod
    def clean_hashtags(cls, value: list[str]) -> list[str]:
        tags = []
        for tag in unique_strings(value, limit=10):
            tag = tag.strip()
            if not tag:
                continue
            tags.append(tag if tag.startswith("#") else f"#{tag.replace(' ', '')}")
        return tags


class _CopyResponse(BaseModel):
    variations: list[_Variation] = Field(default_factory=list)


class AdCopywriterAgent:
    def __init__(self, text_provider: TextProvider | None = None) -> None:
        self._text_provider = text_provider

    @property
    def provider(self) -> TextProvider:
        return self._text_provider or get_text_provider()

    def generate_variations(
        self,
        profile: dict[str, Any],
        strategy: dict[str, Any],
        *,
        ad_type: str,
        platform: str,
        visual_style: str,
        marketing_objective: str,
        target_audience: str,
        language: str,
        count: int,
    ) -> list[dict[str, Any]]:
        request = {
            "ad_type": ad_type,
            "platform": platform,
            "visual_style": visual_style,
            "marketing_objective": marketing_objective,
            "target_audience": target_audience,
            "language": language,
            "variation_count": count,
        }
        base_prompt = (
            "BUSINESS PROFILE\n"
            f"{json.dumps(profile, ensure_ascii=False, indent=2)}\n\n"
            "CAMPAIGN STRATEGY\n"
            f"{json.dumps(strategy, ensure_ascii=False, indent=2)}\n\n"
            "ADVERTISING REQUEST\n"
            f"{json.dumps(request, ensure_ascii=False, indent=2)}\n\n"
            f"Return exactly {count} distinct variations as JSON."
        )

        variations: list[dict[str, Any]] = []
        for attempt in range(2):
            raw = self.provider.generate_json(
                system_prompt=SYSTEM_PROMPT,
                user_prompt=base_prompt,
                max_tokens=2200,
                temperature=0.7 if attempt == 0 else 0.8,
            )
            parsed = _CopyResponse.model_validate(raw)
            variations = [item.model_dump() for item in parsed.variations if item.headline and item.cta]
            if len(variations) >= min(count, 1):
                if len(variations) >= count:
                    break
                if attempt == 1:
                    break
            base_prompt += "\n\nYour previous response did not contain enough complete variations. Return exactly the requested number."

        if not variations:
            raise ValueError("The AI did not return usable advertising copy. Please try again.")

        # Normalise lengths so the compositor always has room.
        for variation in variations:
            variation["headline"] = truncate(variation["headline"], 90)
            variation["secondary_headline"] = truncate(variation["secondary_headline"], 120)
            variation["description"] = truncate(variation["description"], 260)
            variation["tagline"] = truncate(variation["tagline"], 80)
            variation["cta"] = truncate(variation["cta"], 40)
            variation["caption"] = truncate(variation["caption"], 400)
        return variations[:count]
