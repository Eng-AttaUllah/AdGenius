"""Pytest configuration: isolated storage/database and fake AI providers."""

from __future__ import annotations

import io
import json
import os
import re
import tempfile
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

TEST_ROOT = Path(tempfile.mkdtemp(prefix="adgenius-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_ROOT / 'test.db'}"
os.environ["STORAGE_DIR"] = str(TEST_ROOT / "storage")
os.environ["OPENAI_API_KEY"] = ""
os.environ["WEBSITE_RATE_LIMIT_PER_MINUTE"] = "1000"
os.environ["PLAYWRIGHT_ENABLED"] = "false"

from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.ai.base import ImageProvider, TextProvider  # noqa: E402
from app.utils.rate_limit import _limiter, reset_auth_limits  # noqa: E402

TEST_USER_EMAIL = "test.user@example.com"
TEST_USER_PASSWORD = "TestPassword123"
TEST_USER_NAME = "Test User"


class FakeTextProvider(TextProvider):
    def __init__(self) -> None:
        self.calls: list[str] = []

    def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 3000,
        temperature: float = 0.4,
    ) -> dict:
        self.calls.append(system_prompt[:60])
        if "brand researcher" in system_prompt:
            name_match = re.search(r"Business name: (.*)", user_prompt)
            return {
                "business_name": (name_match.group(1).strip() if name_match else "") or "Harbor & Hearth",
                "category": "Restaurant / Café",
                "description": "A neighbourhood café serving freshly roasted coffee and seasonal brunch.",
                "products": ["Single-origin coffee", "Seasonal brunch plates"],
                "services": ["Café seating", "Takeaway orders"],
                "target_audience": ["Local coffee lovers", "Weekend brunch guests"],
                "brand_colors": ["#0B1F3A", "#E0A45B"],
                "unique_selling_points": ["Freshly roasted coffee", "Seasonal menu"],
                "brand_tone": "Warm and inviting",
                "marketing_opportunities": ["Promote the seasonal menu"],
                "suggested_advertising_strategy": "Lead with warm coffee moments.",
                "brand_identity": {"tagline": "", "positioning": "Neighbourhood café", "visual_notes": "Warm natural light"},
            }
        if "senior advertising strategist" in system_prompt:
            return {
                "marketing_objective": "Drive local visits",
                "target_audience": ["Local coffee lovers", "Weekend brunch guests"],
                "main_message": "Fresh coffee and seasonal plates in your neighbourhood.",
                "visual_direction": "Warm café table with natural window light",
                "headline_direction": "Invite people to slow down and enjoy fresh coffee",
                "cta_recommendation": "Visit us",
                "recommended_ad_types": ["Promotional Poster", "Instagram Post"],
                "rationale": "Local audience responds to warm, invitation-led creative.",
            }
        if "award-winning advertising copywriter" in system_prompt:
            match = re.search(r'"variation_count":\s*(\d+)', user_prompt)
            count = int(match.group(1)) if match else 3
            return {
                "variations": [
                    {
                        "headline": f"Fresh Coffee, Better Mornings #{i + 1}",
                        "secondary_headline": "Seasonal plates made in-house",
                        "description": "Start your day with freshly roasted coffee and a seasonal menu.",
                        "tagline": "Your neighbourhood café",
                        "cta": "Visit Us Today",
                        "caption": "Fresh coffee and seasonal plates await. #CafeLife",
                        "hashtags": ["#Coffee", "#LocalCafe", "#Brunch"],
                    }
                    for i in range(count)
                ]
            }
        raise AssertionError("Unexpected text-provider prompt")

    def generate_text(self, *, system_prompt: str, user_prompt: str, max_tokens: int = 1200, temperature: float = 0.5) -> str:
        return "fake text"


class FakeImageProvider(ImageProvider):
    def __init__(self) -> None:
        self.calls: list[dict] = []
        self.fail = False

    def generate_image(self, *, prompt: str, width: int, height: int, reference_images=None) -> bytes:
        self.calls.append({"prompt": prompt, "width": width, "height": height, "refs": list(reference_images or [])})
        if self.fail:
            raise ImageGenerationError("The image provider is temporarily unavailable.")
        size = (max(64, min(width, 1024)), max(64, min(height, 1024)))
        image = Image.new("RGB", size, (12, 31, 58))
        draw = ImageDraw.Draw(image)
        for y in range(size[1]):
            shade = int(30 + 90 * y / max(1, size[1]))
            draw.line((0, y, size[0], y), fill=(shade // 2, shade, min(255, 120 + shade)))
        draw.ellipse((size[0] * 0.55, size[1] * 0.15, size[0] * 0.85, size[1] * 0.45), fill=(224, 164, 91))
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return buffer.getvalue()


from app.utils.errors import ImageGenerationError  # noqa: E402


@pytest.fixture()
def fake_text(monkeypatch):
    provider = FakeTextProvider()
    import app.agents.ad_copywriter as copywriter_module
    import app.agents.business_analyzer as business_module
    import app.agents.marketing_strategist as strategist_module

    for module in (business_module, strategist_module, copywriter_module):
        monkeypatch.setattr(module, "get_text_provider", lambda: provider)
    return provider


@pytest.fixture()
def fake_image(monkeypatch):
    provider = FakeImageProvider()
    import app.agents.image_generator as image_module

    monkeypatch.setattr(image_module, "get_image_provider", lambda: provider)
    return provider


@pytest.fixture()
def anon_client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    _limiter.reset()
    reset_auth_limits()
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture()
def client(anon_client):
    response = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": TEST_USER_NAME,
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD,
            "confirm_password": TEST_USER_PASSWORD,
            "accept_terms": True,
        },
    )
    assert response.status_code == 201, response.text
    return anon_client


@pytest.fixture()
def png_bytes():
    def make(width: int = 400, height: int = 400, color: tuple[int, int, int] = (30, 90, 200)) -> bytes:
        image = Image.new("RGB", (width, height), color)
        draw = ImageDraw.Draw(image)
        draw.rectangle((40, 40, width - 40, height - 40), outline=(255, 255, 255), width=8)
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return buffer.getvalue()

    return make


@pytest.fixture()
def logo_png():
    image = Image.new("RGBA", (360, 160), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.ellipse((10, 30, 110, 130), fill=(255, 255, 255, 255))
    draw.rectangle((130, 50, 340, 80), fill=(255, 255, 255, 255))
    draw.rectangle((130, 95, 270, 112), fill=(255, 255, 255, 255))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


@pytest.fixture()
def sample_profile_dict():
    return {
        "business_name": "Harbor & Hearth",
        "category": "Restaurant / Café",
        "description": "A neighbourhood café serving freshly roasted coffee and seasonal brunch.",
        "products": ["Single-origin coffee"],
        "services": ["Café seating"],
        "target_audience": ["Local coffee lovers"],
        "brand_colors": ["#0B1F3A", "#E0A45B"],
        "unique_selling_points": ["Freshly roasted coffee"],
        "brand_tone": "Warm",
    }


@pytest.fixture()
def sample_copy():
    return {
        "headline": "Fresh Coffee, Better Mornings",
        "secondary_headline": "Seasonal plates made in-house every day",
        "description": "Start your day with freshly roasted coffee and a seasonal menu in a warm neighbourhood café.",
        "tagline": "Your neighbourhood café",
        "cta": "Visit Us Today",
    }
