"""Application configuration loaded from environment variables / .env files."""

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = BACKEND_DIR.parent
# Locally this resolves to the repository root. In a Vercel service the backend
# directory is the function root, so keep paths relative to that bundle instead.
BASE_DIR = _REPO_ROOT if (_REPO_ROOT / "frontend").is_dir() else BACKEND_DIR


def _writable_root() -> Path:
    """Return the base for relative runtime paths.

    Vercel Functions only allow writes under `/tmp`; locally paths remain
    relative to the repo/service root.
    """
    return Path("/tmp") if os.environ.get("VERCEL") else BASE_DIR


class Settings(BaseSettings):
    """Runtime settings. Every value can be overridden with an environment variable."""

    model_config = SettingsConfigDict(
        env_file=(BASE_DIR / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "AdGenius AI"
    environment: str = "development"
    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"

    # Empty values fall back to sensible local defaults (see properties below).
    database_url: str = ""
    storage_dir: str = ""

    # AI provider configuration. Keys are never sent to the frontend.
    openai_api_key: str = ""
    openai_base_url: str = ""
    openai_text_model: str = "gpt-4o-mini"
    openai_image_model: str = "gpt-image-1"

    # Uploads
    max_upload_mb: int = 12
    allowed_image_formats: str = "PNG,JPEG,JPG,WEBP"

    # Website analysis safety limits
    website_timeout_seconds: float = 12.0
    website_max_pages: int = 6
    website_max_bytes: int = 2_500_000
    website_max_redirects: int = 5
    website_rate_limit_per_minute: int = 8
    playwright_enabled: bool = True

    # Advertisement rendering limits
    min_ad_dimension: int = 320
    max_ad_dimension: int = 4096
    max_variations: int = 5

    @property
    def storage_path(self) -> Path:
        if self.storage_dir:
            path = Path(self.storage_dir).expanduser()
            if not path.is_absolute():
                path = (_writable_root() / path).resolve()
            return path
        if os.environ.get("VERCEL"):
            return Path("/tmp/adgenius")
        return BASE_DIR / "storage"

    @property
    def database_uri(self) -> str:
        if self.database_url:
            if self.database_url.startswith("sqlite:///") and not self.database_url.startswith("sqlite:////"):
                relative = self.database_url.removeprefix("sqlite:///")
                candidate = Path(relative).expanduser()
                if not candidate.is_absolute():
                    candidate = (_writable_root() / candidate).resolve()
                return f"sqlite:///{candidate}"
            return self.database_url
        return f"sqlite:///{self.storage_path / 'adgenius.db'}"

    @property
    def ai_configured(self) -> bool:
        return bool(self.openai_api_key.strip())

    @property
    def media_root(self) -> Path:
        return self.storage_path


@lru_cache
def get_settings() -> Settings:
    return Settings()
