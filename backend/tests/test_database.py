"""Database-focused tests: SQLite config, Alembic, CRUD, relationships and persistence."""

from __future__ import annotations

import sqlite3
from collections.abc import Generator

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, inspect, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.config import BACKEND_DIR, Settings
from app.database import (
    Base,
    DatabaseSafetyError,
    SessionLocal,
    create_database_engine,
    database_backend,
    engine,
    ensure_database_directory,
    init_db,
    is_sqlite_database,
)
from app.database import session as db_session
from app.database.backup import DatabaseBackupError, backup_sqlite_database
from app.services.auth_service import hash_password, verify_password
from app.models import (
    Ad,
    AdVersion,
    BrandKit,
    BusinessProfile,
    GenerationHistory,
    Project,
    UploadedAsset,
    User,
)

REQUIRED_TABLES = {
    "users",
    "projects",
    "business_profiles",
    "ads",
    "brand_kits",
    "uploaded_assets",
    "generation_history",
}


def _engine_for(path) -> Engine:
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


@pytest.fixture()
def isolated_db(tmp_path) -> Generator[tuple[Session, Engine, sessionmaker], None, None]:
    test_engine = _engine_for(tmp_path / "isolated.db")
    Base.metadata.create_all(bind=test_engine)
    factory = sessionmaker(bind=test_engine, autoflush=False, expire_on_commit=False, future=True)
    with factory() as session:
        yield session, test_engine, factory
    test_engine.dispose()


def _seed(session: Session) -> dict[str, str]:
    user = User(
        username="owner",
        email="owner@example.com",
        display_name="Owner Name",
        plan="free",
    )
    session.add(user)
    session.flush()

    project = Project(owner_id=user.id, name="Harbor Café", source="manual", status="profile_ready")
    session.add(project)
    session.flush()

    profile = BusinessProfile(
        project_id=project.id,
        business_name="Harbor Café",
        category="Restaurant",
        description="Neighbourhood café.",
        products=["Coffee"],
        services=["Seating"],
        target_audience=["Local coffee lovers"],
        brand_colors=["#0B1F3A"],
        unique_selling_points=["Freshly roasted"],
        brand_tone="Warm",
        strategy={"main_message": "Fresh coffee daily"},
        logo_path="uploads/logo.png",
    )
    brand_kit = BrandKit(
        user_id=user.id,
        brand_name="Harbor",
        business_name="Harbor Café",
        primary_color="#0B1F3A",
        secondary_color="#FFFFFF",
        accent_color="#E0A45B",
        font_family="sans",
        brand_description="Warm café brand",
    )
    session.add_all([profile, brand_kit])
    session.flush()

    project_asset = UploadedAsset(
        project_id=project.id,
        kind="logo",
        original_name="logo.png",
        rel_path="uploads/projects/logo.png",
        content_type="image/png",
        size_bytes=128,
    )
    kit_asset = UploadedAsset(
        brand_kit_id=brand_kit.id,
        kind="product",
        original_name="coffee.png",
        rel_path="uploads/brand-kits/coffee.png",
        content_type="image/png",
        size_bytes=256,
    )
    session.add_all([project_asset, kit_asset])
    ad = Ad(
        project_id=project.id,
        business_profile_id=profile.id,
        title="Harbor Café — Promotional Poster",
        ad_type="Promotional Poster",
        platform="Instagram",
        status="completed",
        copy={
            "headline": "Fresh Coffee",
            "description": "Seasonal plates made in-house.",
            "tagline": "Your neighbourhood café",
            "cta": "Visit Us",
            "caption": "Fresh coffee daily. #Cafe",
        },
        image_rel_path="generated/ads/ad.png",
        is_saved=True,
    )
    session.add(ad)
    session.flush()

    version = AdVersion(ad_id=ad.id, version_number=1, copy=dict(ad.copy or {}), note="Initial")
    history = GenerationHistory(
        project_id=project.id,
        advertisement_id=ad.id,
        generation_type="background",
        generation_status="completed",
    )
    session.add_all([version, history])
    session.commit()

    return {
        "user_id": user.id,
        "project_id": project.id,
        "profile_id": profile.id,
        "brand_kit_id": brand_kit.id,
        "ad_id": ad.id,
        "version_id": version.id,
        "history_id": history.id,
    }


def test_default_database_url_and_directory_creation(tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    settings = Settings(_env_file=None)

    expected = f"sqlite:///{BACKEND_DIR / 'database' / 'adgenius.db'}"
    assert settings.database_uri == expected

    nested = tmp_path / "nested" / "sqlite" / "adgenius.db"
    ensure_database_directory(f"sqlite:///{nested}")
    assert nested.parent.is_dir()


def test_database_engine_factory_keeps_sqlite_configuration():
    test_engine = create_database_engine("sqlite:///:memory:")
    try:
        with test_engine.connect() as connection:
            assert connection.exec_driver_sql("PRAGMA foreign_keys").scalar_one() == 1
    finally:
        test_engine.dispose()


def test_database_url_normalization_is_ready_for_future_postgres(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)

    render_url = Settings(
        _env_file=None,
        database_url="postgres://user:pass@db.example.com:5432/adgenius",
    ).database_uri
    assert render_url == "postgresql+psycopg://user:pass@db.example.com:5432/adgenius"
    assert database_backend(render_url) == "postgresql"
    assert is_sqlite_database(render_url) is False
    ensure_database_directory(render_url)

    supabase_url = Settings(
        _env_file=None,
        database_url="postgresql://postgres:secret@aws-0-region.pooler.supabase.com:6543/postgres",
    ).database_uri
    assert supabase_url.startswith("postgresql+psycopg://")

    explicit_url = Settings(
        _env_file=None,
        database_url="postgresql+psycopg://user:pass@host/db",
    ).database_uri
    assert explicit_url == "postgresql+psycopg://user:pass@host/db"


def test_database_connection_and_init_preserves_data(client):
    inspector = inspect(engine)
    assert database_backend() == "sqlite"
    assert is_sqlite_database() is True
    assert REQUIRED_TABLES <= set(inspector.get_table_names())
    assert "alembic_version" in set(inspector.get_table_names())

    with engine.connect() as connection:
        assert connection.exec_driver_sql("SELECT 1").scalar_one() == 1
        assert connection.exec_driver_sql("PRAGMA foreign_keys").scalar_one() == 1

    with SessionLocal() as session:
        session.add(User(id="persist-user", display_name="Persist Me", plan="free"))
        session.commit()

    # Repeated initialization must not overwrite or delete existing records.
    init_db()
    db_session.init_db()

    with SessionLocal() as session:
        user = session.get(User, "persist-user")
        assert user is not None
        assert user.display_name == "Persist Me"


def test_production_rejects_ephemeral_sqlite_database(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    database_file = tmp_path / "adgenius.db"
    prod_settings = Settings(
        _env_file=None,
        environment="production",
        database_url=f"sqlite:///{database_file}",
        database_allow_create=True,
        storage_dir=str(tmp_path / "storage"),
    )
    test_engine = create_database_engine(prod_settings.database_uri)
    monkeypatch.setattr(db_session, "settings", prod_settings)
    monkeypatch.setattr(db_session, "engine", test_engine)
    try:
        with pytest.raises(DatabaseSafetyError, match="ephemeral"):
            db_session.init_db()
        assert not database_file.exists()
    finally:
        test_engine.dispose()


def test_production_allows_ephemeral_sqlite_with_explicit_opt_in(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    database_file = tmp_path / "adgenius.db"
    prod_settings = Settings(
        _env_file=None,
        environment="production",
        database_url=f"sqlite:///{database_file}",
        database_allow_create=False,
        database_allow_ephemeral=True,
        storage_dir=str(tmp_path / "storage"),
    )
    test_engine = create_database_engine(prod_settings.database_uri)
    monkeypatch.setattr(db_session, "settings", prod_settings)
    monkeypatch.setattr(db_session, "engine", test_engine)
    try:
        db_session.init_db()
        assert database_file.exists()
        with test_engine.connect() as connection:
            tables = set(inspect(test_engine).get_table_names())
            assert "users" in tables
            assert connection.exec_driver_sql("SELECT 1").scalar_one() == 1
    finally:
        test_engine.dispose()


def test_production_requires_absolute_sqlite_url(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    prod_settings = Settings(
        _env_file=None,
        environment="production",
        database_url="sqlite:///./database/adgenius.db",
        storage_dir=str(tmp_path / "storage"),
    )
    test_engine = create_database_engine(prod_settings.database_uri)
    monkeypatch.setattr(db_session, "settings", prod_settings)
    monkeypatch.setattr(db_session, "engine", test_engine)
    try:
        with pytest.raises(DatabaseSafetyError, match="absolute persistent"):
            db_session.init_db()
    finally:
        test_engine.dispose()


def test_production_missing_sqlite_database_does_not_auto_create(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    database_file = tmp_path / "persistent" / "adgenius.db"
    prod_settings = Settings(
        _env_file=None,
        environment="production",
        database_url=f"sqlite:///{database_file}",
        database_allow_create=False,
        storage_dir=str(tmp_path / "storage"),
    )
    test_engine = create_database_engine(prod_settings.database_uri)
    monkeypatch.setattr(db_session, "is_ephemeral_sqlite_path", lambda _path: False)
    monkeypatch.setattr(db_session, "settings", prod_settings)
    monkeypatch.setattr(db_session, "engine", test_engine)
    try:
        with pytest.raises(DatabaseSafetyError, match="does not exist"):
            db_session.init_db()
        assert not database_file.exists()
        assert not database_file.parent.exists()
    finally:
        test_engine.dispose()


def test_production_bootstrap_creates_then_reuses_persistent_database(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    database_file = tmp_path / "persistent" / "adgenius.db"
    database_url = f"sqlite:///{database_file}"
    monkeypatch.setattr(db_session, "is_ephemeral_sqlite_path", lambda _path: False)

    bootstrap_settings = Settings(
        _env_file=None,
        environment="production",
        database_url=database_url,
        database_allow_create=True,
        storage_dir=str(tmp_path / "storage"),
    )
    first_engine = create_database_engine(bootstrap_settings.database_uri)
    monkeypatch.setattr(db_session, "settings", bootstrap_settings)
    monkeypatch.setattr(db_session, "engine", first_engine)
    try:
        db_session.init_db()
        assert database_file.exists()

        first_factory = sessionmaker(bind=first_engine, expire_on_commit=False, future=True)
        with first_factory() as session:
            user = User(
                id="bootstrap-user",
                email="bootstrap@example.com",
                display_name="Bootstrap User",
                password_hash=hash_password("BootstrapPass123"),
            )
            session.add(user)
            session.flush()
            session.add(
                Project(
                    id="bootstrap-project",
                    owner_id=user.id,
                    name="Bootstrap Project",
                    status="draft",
                )
            )
            session.commit()
    finally:
        first_engine.dispose()

    # Subsequent startups must reuse the file without the explicit bootstrap flag.
    steady_settings = Settings(
        _env_file=None,
        environment="production",
        database_url=database_url,
        database_allow_create=False,
        storage_dir=str(tmp_path / "storage"),
    )
    second_engine = create_database_engine(steady_settings.database_uri)
    monkeypatch.setattr(db_session, "settings", steady_settings)
    monkeypatch.setattr(db_session, "engine", second_engine)
    try:
        db_session.init_db()
        second_factory = sessionmaker(bind=second_engine, expire_on_commit=False, future=True)
        with second_factory() as session:
            user = session.get(User, "bootstrap-user")
            project = session.get(Project, "bootstrap-project")
            assert user is not None
            assert user.email == "bootstrap@example.com"
            assert verify_password(user.password_hash, "BootstrapPass123")
            assert project is not None
            assert project.name == "Bootstrap Project"
    finally:
        second_engine.dispose()


def test_sqlite_backup_is_integrity_checked_and_preserves_source(tmp_path):
    database_file = tmp_path / "source.db"
    source_engine = _engine_for(database_file)
    Base.metadata.create_all(bind=source_engine)
    try:
        factory = sessionmaker(bind=source_engine, expire_on_commit=False, future=True)
        with factory() as session:
            user = User(id="backup-user", display_name="Backup User", plan="free")
            session.add(user)
            session.commit()
    finally:
        source_engine.dispose()

    backup_path = backup_sqlite_database(database_file, tmp_path / "backups")
    assert backup_path.exists()
    backup_connection = sqlite3.connect(str(backup_path))
    try:
        assert backup_connection.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert backup_connection.execute(
            "SELECT display_name FROM users WHERE id = 'backup-user'"
        ).fetchone()[0] == "Backup User"
    finally:
        backup_connection.close()

    source_connection = sqlite3.connect(str(database_file))
    try:
        assert source_connection.execute(
            "SELECT display_name FROM users WHERE id = 'backup-user'"
        ).fetchone()[0] == "Backup User"
    finally:
        source_connection.close()

    with pytest.raises(DatabaseBackupError):
        backup_sqlite_database(tmp_path / "missing.db", tmp_path / "backups")


def test_init_db_backs_up_before_pending_migration(tmp_path, monkeypatch):
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    monkeypatch.delenv("VERCEL", raising=False)
    database_file = tmp_path / "legacy" / "adgenius.db"
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_file}")
    command.upgrade(config, "7d3fcd2b6b8a")

    legacy_engine = _engine_for(database_file)
    try:
        with legacy_engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO users (id, email, display_name, plan, is_active, created_at, updated_at) "
                    "VALUES ('legacy-backup-user', 'legacy.backup@example.com', "
                    "'Legacy Backup User', 'free', 1, '2026-01-01 00:00:00', '2026-01-01 00:00:00')"
                )
            )
    finally:
        legacy_engine.dispose()

    prod_settings = Settings(
        _env_file=None,
        environment="production",
        database_url=f"sqlite:///{database_file}",
        database_allow_create=False,
        storage_dir=str(tmp_path / "storage"),
    )
    test_engine = create_database_engine(prod_settings.database_uri)
    monkeypatch.setattr(db_session, "is_ephemeral_sqlite_path", lambda _path: False)
    monkeypatch.setattr(db_session, "settings", prod_settings)
    monkeypatch.setattr(db_session, "engine", test_engine)
    try:
        db_session.init_db()
        backups = list((database_file.parent / "backups").glob("*.db"))
        assert len(backups) == 1
        backup_connection = sqlite3.connect(str(backups[0]))
        try:
            assert backup_connection.execute(
                "SELECT display_name FROM users WHERE id = 'legacy-backup-user'"
            ).fetchone()[0] == "Legacy Backup User"
        finally:
            backup_connection.close()

        migrated = inspect(test_engine)
        assert "auth_sessions" in set(migrated.get_table_names())
        with test_engine.connect() as connection:
            version = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
            assert version == "a1f3c9d2e4b5"
            assert connection.execute(
                text("SELECT display_name FROM users WHERE id = 'legacy-backup-user'")
            ).scalar_one() == "Legacy Backup User"
    finally:
        test_engine.dispose()


def test_alembic_upgrade_creates_fresh_schema(tmp_path):
    database_file = tmp_path / "migrations" / "adgenius.db"
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{database_file}")

    command.upgrade(config, "head")

    migrated_engine = _engine_for(database_file)
    try:
        inspector = inspect(migrated_engine)
        assert REQUIRED_TABLES <= set(inspector.get_table_names())
        assert "alembic_version" in set(inspector.get_table_names())
        assert "business_profile_id" in {
            column["name"] for column in inspector.get_columns("ads")
        }
        foreign_keys = {
            fk["referred_table"]
            for fk in inspector.get_foreign_keys("ads")
        }
        assert {"projects", "business_profiles"} <= foreign_keys
    finally:
        migrated_engine.dispose()


def test_crud_aliases_and_relationships(isolated_db):
    session, _engine, _factory = isolated_db
    ids = _seed(session)

    user = session.get(User, ids["user_id"])
    project = session.get(Project, ids["project_id"])
    profile = session.get(BusinessProfile, ids["profile_id"])
    ad = session.get(Ad, ids["ad_id"])
    project_asset = session.scalar(
        select(UploadedAsset).where(UploadedAsset.project_id == ids["project_id"])
    )
    kit = session.get(BrandKit, ids["brand_kit_id"])
    assert user and project and profile and ad and project_asset and kit

    # Read, logical aliases and relationships.
    assert user.full_name == "Owner Name"
    assert user.subscription_plan == "free"
    assert user.projects == [project]
    assert user.brand_kits == [kit]
    assert project.project_name == "Harbor Café"
    assert project.project_status == "profile_ready"
    assert project.business_name == "Harbor Café"
    assert project.profile is profile
    assert project.ads == [ad]
    assert profile.products_services["products"] == ["Coffee"]
    assert profile.marketing_strategy == {"main_message": "Fresh coffee daily"}
    assert ad.business_profile is profile
    assert ad.advertisement_type == "Promotional Poster"
    assert ad.generation_status == "completed"
    assert ad.image_path == "generated/ads/ad.png"
    assert ad.is_favorite is True
    assert ad.headline == "Fresh Coffee"
    assert ad.call_to_action == "Visit Us"
    assert ad.social_caption == "Fresh coffee daily. #Cafe"
    assert project_asset.file_path == "uploads/projects/logo.png"
    assert project_asset.asset_category == "logo"
    assert project_asset.file_size == 128
    assert kit.assets and kit.assets[0].brand_kit is kit

    # Update.
    project.name = "Harbor Café Updated"
    project.status = "completed"
    ad.copy = {**ad.copy, "headline": "New Headline"}
    user.full_name = "Updated Owner"
    session.commit()
    session.expire_all()

    refreshed = session.get(Project, ids["project_id"])
    assert refreshed is not None
    assert refreshed.name == "Harbor Café Updated"
    assert refreshed.status == "completed"
    assert refreshed.ads[0].headline == "New Headline"
    assert session.get(User, ids["user_id"]).display_name == "Updated Owner"

    # Delete a single asset.
    session.delete(project_asset)
    session.commit()
    assert session.get(UploadedAsset, project_asset.id) is None


def test_foreign_keys_and_cascade_behavior(isolated_db):
    session, _engine, _factory = isolated_db

    # A project cannot reference a missing user.
    invalid_project = Project(owner_id="missing-user", name="Invalid", status="draft")
    session.add(invalid_project)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()

    ids = _seed(session)
    project = session.get(Project, ids["project_id"])
    ad = session.get(Ad, ids["ad_id"])

    # Deleting an ad removes its versions and history rows.
    session.delete(ad)
    session.commit()
    assert session.get(Ad, ids["ad_id"]) is None
    assert session.get(AdVersion, ids["version_id"]) is None
    assert session.get(GenerationHistory, ids["history_id"]) is None

    # Deleting a project cascades profile and project assets.
    session.delete(project)
    session.commit()
    assert session.get(BusinessProfile, ids["profile_id"]) is None
    assert session.scalar(
        select(UploadedAsset).where(UploadedAsset.project_id == ids["project_id"])
    ) is None

    # Deleting the user cascades brand kits and their assets.
    user = session.get(User, ids["user_id"])
    session.delete(user)
    session.commit()
    assert session.get(BrandKit, ids["brand_kit_id"]) is None
    assert session.scalars(select(UploadedAsset)).all() == []


def test_data_persists_after_engine_restart(tmp_path):
    database_file = tmp_path / "persistent.db"
    first_engine = _engine_for(database_file)
    Base.metadata.create_all(bind=first_engine)
    first_factory = sessionmaker(bind=first_engine, expire_on_commit=False, future=True)
    with first_factory() as session:
        user = User(id="persistent-user", display_name="Persistent Owner", plan="free")
        session.add(user)
        session.flush()
        session.add(
            Project(
                id="persistent-project",
                owner_id=user.id,
                name="Persistent Project",
                status="draft",
            )
        )
        session.commit()
    first_engine.dispose()

    second_engine = _engine_for(database_file)
    second_factory = sessionmaker(bind=second_engine, expire_on_commit=False, future=True)
    try:
        with second_factory() as session:
            user = session.get(User, "persistent-user")
            project = session.get(Project, "persistent-project")
            assert user is not None and user.display_name == "Persistent Owner"
            assert project is not None and project.name == "Persistent Project"
            assert project.owner_id == "persistent-user"
    finally:
        second_engine.dispose()
