"""Database engine and session management."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

settings = get_settings()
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
# new sidebar/workspace features added columns. Fresh databases use create_all.
_ADDITIVE_COLUMNS: dict[str, dict[str, str]] = {
    "users": {
        "plan": "VARCHAR(30) NOT NULL DEFAULT 'free'",
        "updated_at": "TIMESTAMP",
    },
    "projects": {
        "is_favorite": "BOOLEAN NOT NULL DEFAULT FALSE",
        "deleted_at": "TIMESTAMP",
    },
    "business_profiles": {
        "brand_fonts": "JSON NOT NULL DEFAULT '[]'",
    },
    "ads": {
        "deleted_at": "TIMESTAMP",
    },
}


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
        for index_name, table, column in (
            ("ix_projects_deleted_at", "projects", "deleted_at"),
            ("ix_ads_deleted_at", "ads", "deleted_at"),
        ):
            if table in table_names:
                connection.execute(
                    text(f"CREATE INDEX IF NOT EXISTS {index_name} ON {table} ({column})")
                )


def init_db() -> None:
    # Importing registers all models with the declarative metadata.
    from app import models  # noqa: F401

    settings.storage_path.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    _apply_additive_migrations()
