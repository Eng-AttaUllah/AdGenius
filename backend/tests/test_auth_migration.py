"""Alembic authentication migration coverage: fresh and legacy-preserving upgrades."""

from __future__ import annotations

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, inspect, text

from app.config import BACKEND_DIR


def _engine_for(path):
    test_engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(test_engine, "connect")
    def _pragmas(dbapi_connection, _connection_record):  # type: ignore[no-untyped-def]
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return test_engine


def _alembic_config(database_file) -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_file}")
    return config


def test_auth_migration_fresh_head_creates_auth_schema_and_indexes(tmp_path):
    database_file = tmp_path / "fresh" / "adgenius.db"
    config = _alembic_config(database_file)
    command.upgrade(config, "head")

    migrated_engine = _engine_for(database_file)
    try:
        inspector = inspect(migrated_engine)
        tables = set(inspector.get_table_names())
        assert {"users", "uploaded_assets", "auth_sessions", "auth_tokens"} <= tables

        user_columns = {column["name"] for column in inspector.get_columns("users")}
        assert {"google_id", "auth_provider", "is_verified", "password_hash"} <= user_columns
        user_indexes = {index["name"]: index for index in inspector.get_indexes("users")}
        assert user_indexes["ix_users_google_id"]["unique"] in (1, True)

        asset_columns = {column["name"] for column in inspector.get_columns("uploaded_assets")}
        assert "owner_id" in asset_columns
        asset_indexes = {index["name"] for index in inspector.get_indexes("uploaded_assets")}
        assert "ix_uploaded_assets_owner_id" in asset_indexes
        asset_fks = {
            (fk["constrained_columns"][0], fk["referred_table"])
            for fk in inspector.get_foreign_keys("uploaded_assets")
        }
        assert ("owner_id", "users") in asset_fks

        for table in ("auth_sessions", "auth_tokens"):
            columns = {column["name"] for column in inspector.get_columns(table)}
            assert {
                "id",
                "user_id",
                "token_hash",
                "expires_at",
                "created_at",
            } <= columns
            indexes = {index["name"]: index for index in inspector.get_indexes(table)}
            assert any(name.endswith("token_hash") and idx["unique"] in (1, True) for name, idx in indexes.items())

        session_columns = {column["name"] for column in inspector.get_columns("auth_sessions")}
        assert {"remember_me", "revoked_at", "last_seen_at"} <= session_columns
        token_columns = {column["name"] for column in inspector.get_columns("auth_tokens")}
        assert {"token_type", "consumed_at"} <= token_columns
    finally:
        migrated_engine.dispose()


def test_auth_migration_upgrades_prior_revision_and_preserves_legacy_records(tmp_path):
    database_file = tmp_path / "legacy" / "adgenius.db"
    config = _alembic_config(database_file)
    command.upgrade(config, "7d3fcd2b6b8a")

    engine = _engine_for(database_file)
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO users (id, email, display_name, plan, is_active, created_at, updated_at) "
                    "VALUES ('legacy-user', 'legacy@example.com', 'Legacy Owner', 'free', 1, "
                    "'2026-01-01 00:00:00', '2026-01-01 00:00:00')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO projects (id, owner_id, name, source, status, analysis_notes, "
                    "is_favorite, created_at, updated_at) "
                    "VALUES ('legacy-project', 'legacy-user', 'Legacy Project', 'manual', 'draft', "
                    "'{}', 0, '2026-01-01 00:00:00', '2026-01-01 00:00:00')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO uploaded_assets (id, project_id, kind, original_name, rel_path, "
                    "content_type, size_bytes, created_at) "
                    "VALUES ('legacy-asset', 'legacy-project', 'logo', 'logo.png', "
                    "'uploads/legacy/logo.png', 'image/png', 123, '2026-01-01 00:00:00')"
                )
            )

        command.upgrade(config, "head")

        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert {"auth_sessions", "auth_tokens"} <= tables
        assert {"google_id", "auth_provider", "is_verified"} <= {
            column["name"] for column in inspector.get_columns("users")
        }
        assert "owner_id" in {
            column["name"] for column in inspector.get_columns("uploaded_assets")
        }

        with engine.connect() as connection:
            version = connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            assert version == "a1f3c9d2e4b5"

            user = connection.execute(
                text(
                    "SELECT email, display_name, plan, google_id, auth_provider, is_verified, password_hash "
                    "FROM users WHERE id = 'legacy-user'"
                )
            ).one()
            assert user.email == "legacy@example.com"
            assert user.display_name == "Legacy Owner"
            assert user.plan == "free"
            assert user.google_id is None
            assert user.auth_provider == "email"
            assert user.is_verified in (0, False)
            assert user.password_hash is None

            project = connection.execute(
                text("SELECT name, owner_id FROM projects WHERE id = 'legacy-project'")
            ).one()
            assert project.name == "Legacy Project"
            assert project.owner_id == "legacy-user"

            asset = connection.execute(
                text(
                    "SELECT original_name, project_id, owner_id, rel_path, size_bytes "
                    "FROM uploaded_assets WHERE id = 'legacy-asset'"
                )
            ).one()
            assert asset.original_name == "logo.png"
            assert asset.project_id == "legacy-project"
            assert asset.owner_id is None
            assert asset.rel_path == "uploads/legacy/logo.png"
            assert asset.size_bytes == 123

            # New auth tables accept rows referencing the preserved user.
            connection.execute(
                text(
                    "INSERT INTO auth_sessions (id, user_id, token_hash, remember_me, expires_at, "
                    "created_at, last_seen_at) VALUES ('legacy-session', 'legacy-user', "
                    "'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 0, "
                    "'2027-01-01 00:00:00', '2026-01-01 00:00:00', '2026-01-01 00:00:00')"
                )
            )
            connection.execute(
                text(
                    "INSERT INTO auth_tokens (id, user_id, token_hash, token_type, expires_at, "
                    "created_at) VALUES ('legacy-token', 'legacy-user', "
                    "'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', "
                    "'email_verification', '2027-01-01 00:00:00', '2026-01-01 00:00:00')"
                )
            )
            connection.commit()
            session_count = connection.execute(
                text("SELECT COUNT(*) FROM auth_sessions WHERE user_id = 'legacy-user'")
            ).scalar_one()
            token_count = connection.execute(
                text("SELECT COUNT(*) FROM auth_tokens WHERE user_id = 'legacy-user'")
            ).scalar_one()
            assert session_count == 1
            assert token_count == 1

        # Downgrading removes only auth additions and preserves legacy rows.
        command.downgrade(config, "7d3fcd2b6b8a")
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert "auth_sessions" not in tables and "auth_tokens" not in tables
        assert "google_id" not in {column["name"] for column in inspector.get_columns("users")}
        assert "owner_id" not in {
            column["name"] for column in inspector.get_columns("uploaded_assets")
        }
        with engine.connect() as connection:
            assert connection.execute(
                text("SELECT display_name FROM users WHERE id = 'legacy-user'")
            ).scalar_one() == "Legacy Owner"
            assert connection.execute(
                text("SELECT name FROM projects WHERE id = 'legacy-project'")
            ).scalar_one() == "Legacy Project"
            assert connection.execute(
                text("SELECT original_name FROM uploaded_assets WHERE id = 'legacy-asset'")
            ).scalar_one() == "logo.png"
    finally:
        engine.dispose()
