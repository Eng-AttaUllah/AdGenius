"""Tests for sidebar workspace features: favorites, trash, brand fonts, account and feedback."""

from __future__ import annotations

from sqlalchemy import create_engine, inspect, text

from app.database import session as db_session
from app.models import Feedback


def _create_project(client, *, name: str = "Harbor & Hearth", brand_fonts: list[str] | None = None) -> str:
    response = client.post(
        "/api/business/create-profile",
        json={
            "business_name": name,
            "category": "Restaurant / Café",
            "description": "A neighbourhood café serving freshly roasted coffee and seasonal brunch.",
            "products": ["Single-origin coffee"],
            "services": ["Café seating"],
            "target_audience": ["Local coffee lovers"],
            "brand_colors": ["#0B1F3A", "#E0A45B"],
            "unique_selling_points": ["Freshly roasted coffee"],
            "brand_tone": "Warm",
            "brand_fonts": brand_fonts or [],
            "asset_ids": [],
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["project_id"]


def _generate(client, project_id: str, variations: int = 2):
    response = client.post(
        "/api/ads/generate",
        json={
            "project_id": project_id,
            "ad_type": "Promotional Poster",
            "platform": "Instagram",
            "width": 1080,
            "height": 1080,
            "visual_style": "Modern",
            "marketing_objective": "Brand awareness",
            "target_audience": "Local coffee lovers",
            "language": "English",
            "number_of_variations": variations,
        },
    )
    assert response.status_code == 202, response.text
    created_ids = {ad["id"] for ad in response.json()["ads"]}
    # TestClient runs background tasks before returning, so the ads are finished.
    detail = client.get(f"/api/projects/{project_id}")
    assert detail.status_code == 200, detail.text
    detail_body = detail.json()
    ads = [ad for ad in detail_body["ads"] if ad["id"] in created_ids]
    assert len(ads) == variations
    assert all(ad["status"] == "completed" for ad in ads), [(ad["status"], ad["error"]) for ad in ads]
    return {**detail_body, "ads": ads}


def test_account_profile_update_and_usage(client):
    initial = client.get("/api/account")
    assert initial.status_code == 200, initial.text
    account = initial.json()
    assert account["id"] != "local-workspace"
    assert account["display_name"] == "Test User"
    assert account["email"] == "test.user@example.com"
    assert account["username"] is None
    assert account["is_verified"] is False
    assert account["linked_providers"] == ["email"]
    assert account["has_password"] is True
    assert account["google_linked"] is False
    assert account["plan"]["name"] == "Free Plan"
    assert account["plan"]["key"] == "free"
    assert account["plan"]["billing_enabled"] is False
    assert account["usage"] == {
        "projects": 0,
        "ads": 0,
        "favorite_projects": 0,
        "saved_ads": 0,
        "trashed_items": 0,
    }

    updated = client.patch(
        "/api/account",
        json={"display_name": "  Ada Lovelace  ", "username": "Ada.Lovelace"},
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["display_name"] == "Ada Lovelace"
    assert body["username"] == "ada.lovelace"
    assert body["email"] == "test.user@example.com"
    assert body["plan"]["name"] == "Free Plan"
    assert body["updated_at"]

    # Keeping the same email is allowed; changing it needs verification.
    same_email = client.patch(
        "/api/account",
        json={"email": "TEST.USER@example.com"},
    )
    assert same_email.status_code == 200, same_email.text
    assert same_email.json()["email"] == "test.user@example.com"

    changed_email = client.patch("/api/account", json={"email": "new@example.com"})
    assert changed_email.status_code == 409
    assert changed_email.json()["detail"]["code"] == "EMAIL_CHANGE_REQUIRES_VERIFICATION"
    assert client.get("/api/account").json()["email"] == "test.user@example.com"

    invalid_email = client.patch("/api/account", json={"email": "not-an-email"})
    assert invalid_email.status_code == 422
    empty_name = client.patch("/api/account", json={"display_name": "   "})
    assert empty_name.status_code == 422
    invalid_username = client.patch("/api/account", json={"username": "a"})
    assert invalid_username.status_code == 422

    cleared = client.patch("/api/account", json={"username": ""})
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["username"] is None
    assert cleared.json()["display_name"] == "Ada Lovelace"


def test_feedback_is_persisted_and_validated(client):
    too_short = client.post(
        "/api/feedback",
        json={"category": "Bug report", "message": "no"},
    )
    assert too_short.status_code == 422

    bad_category = client.post(
        "/api/feedback",
        json={"category": "Complaint", "message": "Something went wrong on the dashboard."},
    )
    assert bad_category.status_code == 422

    bad_email = client.post(
        "/api/feedback",
        json={
            "category": "General feedback",
            "email": "not-an-email",
            "message": "The sidebar looks great overall.",
        },
    )
    assert bad_email.status_code == 422

    created = client.post(
        "/api/feedback",
        json={
            "name": "Ada Lovelace",
            "email": "ada@example.com",
            "category": "Bug report",
            "message": "The save button did not respond on the advertisements page.",
            "page_path": "/advertisements",
        },
    )
    assert created.status_code == 201, created.text
    receipt = created.json()
    assert receipt["category"] == "Bug report"
    assert receipt["status"] == "new"
    assert receipt["message"] == "The save button did not respond on the advertisements page."
    assert receipt["note"] == "Thanks. Your feedback has been saved for review."
    assert receipt["id"]
    assert receipt["created_at"]

    with db_session.SessionLocal() as db:
        row = db.get(Feedback, receipt["id"])
        assert row is not None
        assert row.name == "Ada Lovelace"
        assert row.email == "ada@example.com"
        assert row.category == "Bug report"
        assert row.page_path == "/advertisements"
        assert row.status == "new"


def test_favorites_for_projects_and_saved_ads(client, fake_text, fake_image):
    project_id = _create_project(client)

    missing = client.post("/api/favorites/projects/does-not-exist", json={"favorite": True})
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "NOT_FOUND"

    favorited = client.post(f"/api/favorites/projects/{project_id}", json={"favorite": True})
    assert favorited.status_code == 200, favorited.text
    assert favorited.json()["is_favorite"] is True

    favorites = client.get("/api/favorites")
    assert favorites.status_code == 200
    data = favorites.json()
    assert [item["id"] for item in data["projects"]] == [project_id]
    assert data["ads"] == []

    detail = _generate(client, project_id, variations=2)
    ad = detail["ads"][0]
    saved = client.post(f"/api/ads/{ad['id']}/save", json={"saved": True})
    assert saved.status_code == 200, saved.text
    assert saved.json()["is_saved"] is True

    favorites = client.get("/api/favorites").json()
    assert len(favorites["ads"]) == 1
    favorite_ad = favorites["ads"][0]
    assert favorite_ad["ad"]["id"] == ad["id"]
    assert favorite_ad["project_id"] == project_id
    assert favorite_ad["project_name"] == "Harbor & Hearth"
    assert favorite_ad["business_name"] == "Harbor & Hearth"

    account = client.get("/api/account").json()
    assert account["usage"]["projects"] == 1
    assert account["usage"]["ads"] == 2
    assert account["usage"]["favorite_projects"] == 1
    assert account["usage"]["saved_ads"] == 1

    unfavorited = client.post(f"/api/favorites/projects/{project_id}", json={"favorite": False})
    assert unfavorited.status_code == 200
    assert unfavorited.json()["is_favorite"] is False
    favorites = client.get("/api/favorites").json()
    assert favorites["projects"] == []
    assert [item["ad"]["id"] for item in favorites["ads"]] == [ad["id"]]

    unsaved = client.post(f"/api/ads/{ad['id']}/save", json={"saved": False})
    assert unsaved.status_code == 200
    assert unsaved.json()["is_saved"] is False
    assert client.get("/api/favorites").json()["ads"] == []


def test_trash_soft_delete_restore_and_permanent_delete(client, fake_text, fake_image):
    project_id = _create_project(client)
    detail = _generate(client, project_id, variations=2)
    first, second = detail["ads"]
    assert client.post(f"/api/favorites/projects/{project_id}", json={"favorite": True}).status_code == 200
    assert client.post(f"/api/ads/{first['id']}/save", json={"saved": True}).status_code == 200

    # Soft-delete an ad: hidden from projects/favorites, visible in Trash.
    deleted_ad = client.delete(f"/api/ads/{first['id']}")
    assert deleted_ad.status_code == 200, deleted_ad.text
    assert "Trash" in deleted_ad.json()["message"]
    assert client.get(f"/api/ads/{first['id']}").status_code == 404

    active_detail = client.get(f"/api/projects/{project_id}").json()
    assert [ad["id"] for ad in active_detail["ads"]] == [second["id"]]
    assert active_detail["ad_count"] == 1
    assert client.get("/api/favorites").json()["ads"] == []

    trash = client.get("/api/trash").json()
    assert trash["projects"] == []
    assert [item["ad"]["id"] for item in trash["ads"]] == [first["id"]]
    assert trash["ads"][0]["project_id"] == project_id
    assert trash["ads"][0]["project_name"] == "Harbor & Hearth"
    assert trash["ads"][0]["deleted_at"]

    usage = client.get("/api/account").json()["usage"]
    assert usage == {
        "projects": 1,
        "ads": 1,
        "favorite_projects": 1,
        "saved_ads": 0,
        "trashed_items": 1,
    }

    # Restore the ad; its saved state and image survive.
    restored_ad = client.post(f"/api/trash/ads/{first['id']}/restore")
    assert restored_ad.status_code == 200, restored_ad.text
    assert restored_ad.json()["id"] == first["id"]
    assert restored_ad.json()["is_saved"] is True
    assert len(client.get(f"/api/projects/{project_id}").json()["ads"]) == 2
    assert client.get("/api/trash").json()["ads"] == []
    assert client.get(f"/api/ads/{first['id']}").status_code == 200
    assert [item["ad"]["id"] for item in client.get("/api/favorites").json()["ads"]] == [first["id"]]
    assert client.get(first["image_url"]).status_code == 200

    restored_again = client.post(f"/api/trash/ads/{first['id']}/restore")
    assert restored_again.status_code == 404
    assert restored_again.json()["detail"]["code"] == "NOT_IN_TRASH"

    # Soft-delete a project, then another ad inside it.
    assert client.delete(f"/api/ads/{second['id']}").status_code == 200
    deleted_project = client.delete(f"/api/projects/{project_id}")
    assert deleted_project.status_code == 200, deleted_project.text
    assert "Trash" in deleted_project.json()["message"]
    assert client.get(f"/api/projects/{project_id}").status_code == 404
    assert client.get("/api/projects").json() == []
    assert client.get("/api/favorites").json() == {"projects": [], "ads": []}

    trash = client.get("/api/trash").json()
    assert [item["id"] for item in trash["projects"]] == [project_id]
    assert trash["projects"][0]["deleted_at"]
    # Ads inside a trashed project are represented by the project, not listed twice.
    assert trash["ads"] == []

    usage = client.get("/api/account").json()["usage"]
    assert usage == {
        "projects": 0,
        "ads": 0,
        "favorite_projects": 0,
        "saved_ads": 0,
        "trashed_items": 1,
    }

    # Restoring the project brings back its active ad and leaves the separately
    # trashed ad in Trash.
    restored_project = client.post(f"/api/trash/projects/{project_id}/restore")
    assert restored_project.status_code == 200, restored_project.text
    project_body = restored_project.json()
    assert project_body["id"] == project_id
    assert project_body["is_favorite"] is True
    assert [ad["id"] for ad in project_body["ads"]] == [first["id"]]
    assert project_body["profile"]["business_name"] == "Harbor & Hearth"
    trash = client.get("/api/trash").json()
    assert trash["projects"] == []
    assert [item["ad"]["id"] for item in trash["ads"]] == [second["id"]]
    assert [item["id"] for item in client.get("/api/favorites").json()["projects"]] == [project_id]

    restored_second = client.post(f"/api/trash/ads/{second['id']}/restore")
    assert restored_second.status_code == 200, restored_second.text
    assert len(client.get(f"/api/projects/{project_id}").json()["ads"]) == 2

    # Permanent delete requires the ad to be in Trash first.
    active_delete = client.delete(f"/api/trash/ads/{second['id']}")
    assert active_delete.status_code == 409
    assert active_delete.json()["detail"]["code"] == "NOT_IN_TRASH"

    assert client.delete(f"/api/ads/{second['id']}").status_code == 200
    permanent_ad = client.delete(f"/api/trash/ads/{second['id']}")
    assert permanent_ad.status_code == 200, permanent_ad.text
    assert client.get("/api/trash").json()["ads"] == []
    remaining_detail = client.get(f"/api/projects/{project_id}").json()
    assert [ad["id"] for ad in remaining_detail["ads"]] == [first["id"]]
    assert client.get(second["image_url"]).status_code == 404

    # Repeat permanent delete of an already removed ad.
    repeat_delete = client.delete(f"/api/trash/ads/{second['id']}")
    assert repeat_delete.status_code == 409
    assert repeat_delete.json()["detail"]["code"] == "NOT_IN_TRASH"

    # Permanent project delete requires Trash first.
    active_project_delete = client.delete(f"/api/trash/projects/{project_id}")
    assert active_project_delete.status_code == 409
    assert active_project_delete.json()["detail"]["code"] == "NOT_IN_TRASH"

    assert client.delete(f"/api/projects/{project_id}").status_code == 200
    permanent_project = client.delete(f"/api/trash/projects/{project_id}")
    assert permanent_project.status_code == 200, permanent_project.text
    assert client.get(f"/api/projects/{project_id}").status_code == 404
    assert client.get("/api/projects").json() == []
    assert client.get("/api/trash").json() == {"projects": [], "ads": []}
    assert client.get(first["image_url"]).status_code == 404
    usage = client.get("/api/account").json()["usage"]
    assert usage == {
        "projects": 0,
        "ads": 0,
        "favorite_projects": 0,
        "saved_ads": 0,
        "trashed_items": 0,
    }


def test_brand_fonts_persist_and_become_default_for_new_ads(client, fake_text, fake_image):
    project_id = _create_project(client, brand_fonts=["serif", "display"])
    detail = client.get(f"/api/projects/{project_id}").json()
    assert detail["profile"]["brand_fonts"] == ["serif", "display"]

    updated = client.put(
        "/api/business/update-profile",
        json={
            "project_id": project_id,
            "brand_fonts": ["display", "serif"],
            "regenerate_strategy": False,
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["profile"]["brand_fonts"] == ["display", "serif"]

    # Duplicate font selections are removed while preserving order.
    deduped = client.put(
        "/api/business/update-profile",
        json={
            "project_id": project_id,
            "brand_fonts": ["sans", "serif", "sans"],
            "regenerate_strategy": False,
        },
    )
    assert deduped.status_code == 200, deduped.text
    assert deduped.json()["profile"]["brand_fonts"] == ["sans", "serif"]

    invalid = client.put(
        "/api/business/update-profile",
        json={
            "project_id": project_id,
            "brand_fonts": ["comic-sans"],
            "regenerate_strategy": False,
        },
    )
    assert invalid.status_code == 422

    generated = _generate(client, project_id, variations=1)
    assert generated["ads"][0]["settings"]["font_family"] == "sans"

    # Rerunning with a different primary font uses the new first selection.
    changed = client.put(
        "/api/business/update-profile",
        json={
            "project_id": project_id,
            "brand_fonts": ["serif", "sans"],
            "regenerate_strategy": False,
        },
    )
    assert changed.status_code == 200, changed.text
    regenerated = _generate(client, project_id, variations=1)
    assert regenerated["ads"][0]["settings"]["font_family"] == "serif"


def test_additive_migrations_preserve_legacy_sqlite_database(tmp_path, monkeypatch):
    legacy_engine = create_engine(f"sqlite:///{tmp_path / 'legacy.db'}", future=True)
    with legacy_engine.begin() as connection:
        connection.execute(
            text(
                "CREATE TABLE users (id VARCHAR(36) PRIMARY KEY, email VARCHAR(320), "
                "display_name VARCHAR(120), created_at TIMESTAMP)"
            )
        )
        connection.execute(
            text(
                "CREATE TABLE projects (id VARCHAR(36) PRIMARY KEY, owner_id VARCHAR(36), "
                "name VARCHAR(200), source VARCHAR(20), website_url TEXT, status VARCHAR(30), "
                "error TEXT, analysis_notes JSON, created_at TIMESTAMP, updated_at TIMESTAMP)"
            )
        )
        connection.execute(
            text(
                "CREATE TABLE business_profiles (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), "
                "business_name VARCHAR(200), category VARCHAR(120), description TEXT, "
                "products JSON, services JSON, target_audience JSON, brand_colors JSON, "
                "unique_selling_points JSON, brand_tone VARCHAR(120), "
                "marketing_opportunities JSON, suggested_advertising_strategy TEXT, "
                "brand_identity JSON, strategy JSON, source_notes JSON, updated_at TIMESTAMP)"
            )
        )
        connection.execute(
            text(
                "CREATE TABLE ads (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), "
                "title VARCHAR(240))"
            )
        )
        connection.execute(
            text(
                "INSERT INTO users (id, email, display_name) "
                "VALUES ('legacy-user', 'legacy@example.com', 'Legacy Owner')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO projects (id, name, source, status) "
                "VALUES ('legacy-project', 'Legacy Project', 'manual', 'draft')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO business_profiles (id, project_id, business_name) "
                "VALUES ('legacy-profile', 'legacy-project', 'Legacy Biz')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO ads (id, project_id, title) "
                "VALUES ('legacy-ad', 'legacy-project', 'Legacy Ad')"
            )
        )

    monkeypatch.setattr(db_session, "engine", legacy_engine)
    db_session._apply_sqlite_additive_migrations()
    # Running again is idempotent.
    db_session._apply_sqlite_additive_migrations()

    inspector = inspect(legacy_engine)
    assert {"plan", "updated_at"} <= {column["name"] for column in inspector.get_columns("users")}
    assert {"is_favorite", "deleted_at"} <= {
        column["name"] for column in inspector.get_columns("projects")
    }
    assert "brand_fonts" in {column["name"] for column in inspector.get_columns("business_profiles")}
    assert "deleted_at" in {column["name"] for column in inspector.get_columns("ads")}
    assert "ix_projects_deleted_at" in {index["name"] for index in inspector.get_indexes("projects")}
    assert "ix_ads_deleted_at" in {index["name"] for index in inspector.get_indexes("ads")}

    with legacy_engine.connect() as connection:
        user = connection.execute(
            text("SELECT display_name, plan FROM users WHERE id = 'legacy-user'")
        ).one()
        assert user.display_name == "Legacy Owner"
        assert user.plan == "free"

        project = connection.execute(
            text("SELECT name, is_favorite, deleted_at FROM projects WHERE id = 'legacy-project'")
        ).one()
        assert project.name == "Legacy Project"
        assert project.is_favorite in (0, False)
        assert project.deleted_at is None

        profile = connection.execute(
            text("SELECT business_name, brand_fonts FROM business_profiles WHERE id = 'legacy-profile'")
        ).one()
        assert profile.business_name == "Legacy Biz"
        assert profile.brand_fonts in ("[]", [])

        ad = connection.execute(
            text("SELECT title, deleted_at FROM ads WHERE id = 'legacy-ad'")
        ).one()
        assert ad.title == "Legacy Ad"
        assert ad.deleted_at is None
