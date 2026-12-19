"""Provider factory.

Agents call these functions instead of constructing vendor SDK clients
directly, which keeps provider-specific logic isolated.
"""

from __future__ import annotations

from app.config import get_settings
from app.services.ai.base import ImageProvider, TextProvider
from app.services.ai.openai_provider import OpenAIProvider
from app.utils.errors import AIConfigurationError


def get_text_provider() -> TextProvider:
    settings = get_settings()
    if not settings.ai_configured:
        raise AIConfigurationError()
    return OpenAIProvider(settings)


def get_image_provider() -> ImageProvider:
    settings = get_settings()
    if not settings.ai_configured:
        raise AIConfigurationError(
            "Image generation requires a configured AI provider. "
            "Add OPENAI_API_KEY to the backend environment and restart the server."
        )
    return OpenAIProvider(settings)
