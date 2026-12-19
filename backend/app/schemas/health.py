"""Health and system status schemas."""

from __future__ import annotations

from pydantic import BaseModel


class HealthOut(BaseModel):
    status: str
    app: str
    version: str
    ai_configured: bool
    text_model: str
    image_model: str
    message: str
