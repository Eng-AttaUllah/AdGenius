"""Provider interfaces so additional AI vendors can be added later."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path


class TextProvider(ABC):
    @abstractmethod
    def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 3000,
        temperature: float = 0.4,
    ) -> dict:
        """Return a parsed JSON object from the model."""

    @abstractmethod
    def generate_text(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 1200,
        temperature: float = 0.5,
    ) -> str:
        """Return plain text from the model."""


class ImageProvider(ABC):
    @abstractmethod
    def generate_image(
        self,
        *,
        prompt: str,
        width: int,
        height: int,
        reference_images: list[Path] | None = None,
    ) -> bytes:
        """Return raw PNG/JPEG image bytes for the requested aspect ratio."""
