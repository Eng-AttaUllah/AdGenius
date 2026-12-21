"""Database engine, session management and schema initialization."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import BACKEND_DIR, get_settings

settings = get_settings()


def ensure_database_directory(database_uri: str | None = None) -> None:
    """Create the parent directory for a file-backed SQLite database."""
    uri = database_uri or settings.database_uri
    url = make_url(uri)
    if url.get_backend_name() == "sqlite" and url.database and url.database != ":memory:":
        Path(url.database).expanduser().parent.mkdir(parents=True, exist_ok=True)


ensure_database_directory()

_connect_args = {"check_same_thread": False} if settings.database_uri.startswith("sqlite") else {}
engine = create_engine(
    settings.database_uri,
    connect_args=_connect_args,
    pool_pre_ping=True,
    future=True,
)

if settings.database_uri.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _connection_record):  # type: ignore[no-untyped-def]
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Small additive migrations keep an existing local SQLite database usable after
# new workspace features added columns. Fresh databases are created by Alembic.
_ADDITIVE_COLUMNS: dict[str, dict[str, str]] = {
    "users": {
        "plan": "VARCHAR(30) NOT NULL DEFAULT 'free'",
        "updated_at": "TIMESTAMP",
        "username": "VARCHAR(80)",
        "password_hash": "VARCHAR(255)",
        "google_id": "VARCHAR(255)",
        "auth_provider": "VARCHAR(30) NOT NULL DEFAULT 'email'",
        "profile_image": "TEXT",
        "is_verified": "BOOLEAN NOT NULL DEFAULT FALSE",
        "is_active": "BOOLEAN NOT NULL DEFAULT TRUE",
    },
    "projects": {
        "is_favorite": "BOOLEAN NOT NULL DEFAULT FALSE",
        "deleted_at": "TIMESTAMP",
    },
    "business_profiles": {
        "brand_fonts": "JSON NOT NULL DEFAULT '[]'",
        "logo_path": "TEXT",
        "created_at": "TIMESTAMP",
    },
    "ads": {
        "deleted_at": "TIMESTAMP",
        "business_profile_id": "VARCHAR(36) REFERENCES business_profiles(id) ON DELETE SET NULL",
    },
    "uploaded_assets": {
        "owner_id": "VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE",
        "brand_kit_id": "VARCHAR(36) REFERENCES brand_kits(id) ON DELETE CASCADE",
    },
}

_ADDITIVE_INDEXES: tuple[tuple[str, str, str], ...] = (
    ("ix_projects_deleted_at", "projects", "deleted_at"),
    ("ix_ads_deleted_at", "ads", "deleted_at"),
    ("ix_ads_business_profile_id", "ads", "business_profile_id"),
    ("ix_uploaded_assets_brand_kit_id", "uploaded_assets", "brand_kit_id"),
    ("ix_uploaded_assets_owner_id", "uploaded_assets", "owner_id"),
)

_ADDITIVE_UNIQUE_INDEXES: tuple[tuple[str, str, str], ...] = (
    ("ix_users_google_id", "users", "google_id"),
)


def _apply_additive_migrations() -> None:
    inspector = inspect(engine)
    table_names = set(inspector.get_table_names())
    with engine.begin() as connection:
        for table, columns in _ADDITIVE_COLUMNS.items():
            if table not in table_names:
                continue
            existing = {column["name"] for column in inspector.get_columns(table)}
            for name, ddl in columns.items():
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
        refreshed = inspect(engine)
        for index_name, table, column in _ADDITIVE_INDEXES:
            if table not in table_names:
                continue
            columns = {item["name"] for item in refreshed.get_columns(table)}
            if column in columns:
                connection.execute(
                    text(f"CREATE INDEX IF NOT EXISTS {index_name} ON {table} ({column})")
                )
        for index_name, table, column in _ADDITIVE_UNIQUE_INDEXES:
            if table not in table_names:
                continue
            columns = {item["name"] for item in refreshed.get_columns(table)}
            if column in columns:
                connection.execute(
                    text(
                        f"CREATE UNIQUE INDEX IF NOT EXISTS {index_name} ON {table} ({column})"
                    )
                )


def _alembic_config():
    from alembic.config import Config

    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", settings.database_uri)
    return config


def _run_alembic_upgrade() -> None:
    from alembic import command

    command.upgrade(_alembic_config(), "head")


def _stamp_alembic_head() -> None:
    from alembic import command

    command.stamp(_alembic_config(), "head")


def init_db() -> None:
    """Create missing storage and bring the database schema to Alembic head."""
    # Importing registers all models with the declarative metadata.
    from app import models  # noqa: F401

    ensure_database_directory()
    settings.storage_path.mkdir(parents=True, exist_ok=True)

    table_names = set(inspect(engine).get_table_names())
    if "alembic_version" in table_names:
        _run_alembic_upgrade()
        return

    if table_names:
        # Existing pre-Alembic / test-created database: add new tables and
        # columns without deleting data, then baseline it at the current head.
        Base.metadata.create_all(bind=engine)
        _apply_additive_migrations()
        _stamp_alembic_head()
        return

    _run_alembic_upgrade()
