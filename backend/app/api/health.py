"""Health and configuration-status endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Response

from app import __version__
from app.config import get_settings
from app.schemas.health import HealthOut

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthOut)
def health(response: Response) -> HealthOut:
    response.headers["Cache-Control"] = "no-store"
    settings = get_settings()
    configured = settings.ai_configured
    return HealthOut(
        status="ok",
        app=settings.app_name,
        version=__version__,
        ai_configured=configured,
        text_model=settings.openai_text_model,
        image_model=settings.openai_image_model,
        message=(
            "AI provider configured."
            if configured
            else "AI provider not configured. Add OPENAI_API_KEY to the backend environment to enable analysis and generation."
        ),
    )
