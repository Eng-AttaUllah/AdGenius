"""Typed application errors that are converted to friendly API responses."""

from __future__ import annotations

from typing import Any


class AppError(Exception):
    """An expected error with a stable code and a user-friendly message."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        fields: list[dict[str, str]] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.fields = fields or []


class AIConfigurationError(AppError):
    def __init__(self, message: str | None = None) -> None:
        super().__init__(
            "AI_NOT_CONFIGURED",
            message
            or (
                "AI generation requires a configured AI provider. "
                "Add OPENAI_API_KEY to the backend environment and restart the server."
            ),
            503,
        )


class AIProviderError(AppError):
    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(
            "AI_PROVIDER_ERROR",
            message
            or "The AI provider could not complete the request. Please check your API key and try again.",
            502,
        )
        self.details = details or {}


class ImageGenerationError(AppError):
    def __init__(self, message: str | None = None) -> None:
        super().__init__(
            "IMAGE_GENERATION_FAILED",
            message
            or "The advertisement visual could not be generated. Please try again or check your image model configuration.",
            502,
        )


class WebsiteError(AppError):
    pass


class NotFoundError(AppError):
    def __init__(self, message: str = "The requested item could not be found.") -> None:
        super().__init__("NOT_FOUND", message, 404)
