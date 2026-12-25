"""Application configuration loaded from environment variables / .env files."""

import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = BACKEND_DIR.parent
# Locally this resolves to the repository root. In a Vercel service the backend
# directory is the function root, so keep paths relative to that bundle instead.
BASE_DIR = _REPO_ROOT if (_REPO_ROOT / "frontend").is_dir() else BACKEND_DIR

DEFAULT_DATABASE_URL = "sqlite:///./database/adgenius.db"
_FUTURE_POSTGRES_DRIVER = "psycopg"


def _normalize_database_url(raw: str) -> str:
    """Normalize provider URLs without changing the active SQLite setup.

    SQLite URLs are resolved separately by ``Settings.database_uri``. For a
    future PostgreSQL/Supabase switch, accept common provider URL prefixes and
    point SQLAlchemy at psycopg 3 explicitly.
    """
    if raw.startswith("postgres://"):
        return f"postgresql+{_FUTURE_POSTGRES_DRIVER}://{raw.removeprefix('postgres://')}"
    if raw.startswith("postgresql://"):
        return f"postgresql+{_FUTURE_POSTGRES_DRIVER}://{raw.removeprefix('postgresql://')}"
    return raw

_VERCEL_ORIGIN_ENV_VARS = (
    "VERCEL_PROJECT_PRODUCTION_URL",
    "VERCEL_BRANCH_URL",
    "VERCEL_URL",
)


def _normalize_origin(value: str) -> str:
    """Return a scheme://host[:port] origin, or an empty string if invalid."""
    raw = (value or "").strip()
    if not raw:
        return ""
    if "://" not in raw:
        raw = f"https://{raw}"
    try:
        parsed = urlsplit(raw)
    except ValueError:
        return ""
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return ""
    return f"{parsed.scheme}://{parsed.netloc}".rstrip("/")


def _is_local_origin(origin: str) -> bool:
    try:
        host = (urlsplit(origin).hostname or "").lower()
    except ValueError:
        return False
    return host in {"localhost", "127.0.0.1", "::1"}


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
    # Production SQLite must point at an existing persistent file. Set to true
    # only for the one-time initial bootstrap of a brand-new empty database.
    database_allow_create: bool | None = None
    # Explicit temporary override for deployments without persistent storage.
    # Data stored on ephemeral storage is lost on cold starts/redeploys.
    database_allow_ephemeral: bool = False
    database_backup_dir: str = ""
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

    # Max variations
    min_ad_dimension: int = 320
    max_ad_dimension: int = 4096
    max_variations: int = 5

    # Authentication / sessions. SESSION_SECRET is required in production; a
    # strong ephemeral secret is generated for local development if omitted.
    session_secret: str = ""
    session_cookie_name: str = "adgenius_session"
    session_cookie_secure: bool | None = None
    session_ttl_hours: int = 12
    remember_me_ttl_days: int = 30
    email_verification_ttl_hours: int = 24
    password_reset_ttl_minutes: int = 60
    oauth_state_ttl_minutes: int = 10
    auth_rate_limit_per_minute: int = 60
    login_failure_limit: int = 5
    login_failure_window_minutes: int = 15

    # Google OAuth 2.0 / OpenID Connect
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""

    # Transactional email (SMTP). Without a host and from address, verification
    # and reset links are not delivered and the API reports that clearly.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_from_name: str = "AdGenius AI"
    smtp_use_tls: bool = True
    smtp_use_ssl: bool = False
    # Local-only file outbox for testing verification/reset emails without a
    # real SMTP server. Ignored in production.
    email_outbox_enabled: bool = False
    email_outbox_dir: str = ""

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
        raw = (self.database_url or DEFAULT_DATABASE_URL).strip()
        if raw.startswith("sqlite:///") and not raw.startswith("sqlite:////"):
            relative = raw.removeprefix("sqlite:///")
            if relative == ":memory:" or relative.startswith(":memory:?"):
                return raw
            candidate = Path(relative).expanduser()
            if not candidate.is_absolute():
                base = Path("/tmp") if os.environ.get("VERCEL") else BACKEND_DIR
                candidate = (base / candidate).resolve()
            return f"sqlite:///{candidate}"
        return _normalize_database_url(raw)

    @property
    def database_file_path(self) -> Path | None:
        """Return the resolved SQLite file path, or None for non-file databases."""
        url = make_url(self.database_uri)
        if url.get_backend_name() != "sqlite":
            return None
        database = url.database
        if not database or database == ":memory:" or database.startswith("file:"):
            return None
        return Path(database).expanduser().resolve()

    @property
    def database_backup_path(self) -> Path | None:
        """Directory used for timestamped SQLite backups."""
        database_file = self.database_file_path
        if database_file is None:
            return None
        configured = self.database_backup_dir.strip()
        if configured:
            backup_dir = Path(configured).expanduser()
            if not backup_dir.is_absolute():
                backup_dir = (_writable_root() / backup_dir).resolve()
            return backup_dir
        return database_file.parent / "backups"

    @property
    def database_allow_create_effective(self) -> bool:
        """Allow creating a missing SQLite file unless explicitly disabled.

        Production defaults to false so a missing/mis-mounted persistent disk
        fails the deploy instead of silently starting with a new empty database.
        """
        if self.database_allow_create is not None:
            return bool(self.database_allow_create)
        return not self.is_production

    @property
    def ai_configured(self) -> bool:
        return bool(self.openai_api_key.strip())

    @property
    def media_root(self) -> Path:
        return self.storage_path

    @property
    def is_production(self) -> bool:
        return (
            self.environment.strip().lower() in {"production", "prod"}
            or os.environ.get("VERCEL_ENV", "").strip().lower() == "production"
        )

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id.strip() and self.google_client_secret.strip())

    @property
    def resolved_google_redirect_uri(self) -> str:
        explicit = self.google_redirect_uri.strip()
        if explicit:
            return explicit
        return f"{self.frontend_url.rstrip('/')}/api/auth/google/callback"

    @property
    def smtp_delivery_configured(self) -> bool:
        return bool(self.smtp_host.strip() and self.smtp_from_email.strip())

    @property
    def local_email_outbox_enabled(self) -> bool:
        return bool(self.email_outbox_enabled) and not self.is_production

    @property
    def email_delivery_mode(self) -> str:
        if self.smtp_delivery_configured:
            return "smtp"
        if self.local_email_outbox_enabled:
            return "outbox"
        return "none"

    @property
    def email_delivery_configured(self) -> bool:
        return self.email_delivery_mode != "none"

    @property
    def email_outbox_path(self) -> Path:
        configured = self.email_outbox_dir.strip()
        if configured:
            path = Path(configured).expanduser()
            if not path.is_absolute():
                path = (_writable_root() / path).resolve()
            return path
        return self.storage_path / "email_outbox"

    @property
    def allowed_frontend_origins(self) -> list[str]:
        candidates: list[str] = []

        frontend_origin = _normalize_origin(self.frontend_url)
        if frontend_origin and (not self.is_production or not _is_local_origin(frontend_origin)):
            candidates.append(frontend_origin)

        if not self.is_production:
            candidates.extend(["http://localhost:3000", "http://127.0.0.1:3000"])

        # Vercel exposes the public production hostname and the current
        # deployment/branch hostnames without a scheme. Including them keeps
        # CORS and CSRF working for the deployed frontend even before a custom
        # FRONTEND_URL is added, while still using an explicit allow-list.
        for env_name in _VERCEL_ORIGIN_ENV_VARS:
            candidates.append(os.environ.get(env_name, ""))

        origins: list[str] = []
        for candidate in candidates:
            cleaned = _normalize_origin(candidate)
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
