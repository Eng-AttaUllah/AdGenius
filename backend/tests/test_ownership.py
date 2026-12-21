"""Authentication boundaries and per-user ownership isolation tests."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.database import SessionLocal
from app.main import app
from app.models import Project, UploadedAsset, User
from app.services import file_storage

PASSWORD = "CorrectHorse123"
PROFILE_PAYLOAD = {
    "business_name": "Harbor & Hearth",
    "category": "Restaurant / Café",
    "description": "A neighbourhood café serving freshly roasted coffee and seasonal brunch.",
    "products": ["Single-origin coffee"],
    "services": ["Café seating"],
    "target_audience": ["Local coffee lovers"],
    "brand_colors": ["#0B1F3A", "#E0A45B"],
    "unique_selling_points": ["Freshly roasted coffee"],
    "brand_tone": "Warm",
    "brand_fonts": [],
    "asset_ids": [],
}


def _register(client: TestClient, email: str, username: str):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Second User",
            "username": username,
            "email": email,
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "accept_terms": True,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _create_project(client: TestClient, name: str = "Harbor & Hearth") -> str:
    response = client.post(
        "/api/business/create-profile",
        json={**PROFILE_PAYLOAD, "business_name": name},
    )
    assert response.status_code == 200, response.text
    return response.json()["project_id"]


def _generate_ad(client: TestClient, project_id: str) -> dict:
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
            "number_of_variations": 1,
        },
    )
    assert response.status_code == 202, response.text
    created = response.json()["ads"][0]
    detail = client.get(f"/api/projects/{project_id}")
    assert detail.status_code == 200, detail.text
    ad = next(item for item in detail.json()["ads"] if item["id"] == created["id"])
    assert ad["status"] == "completed", ad
    assert ad["image_url"]
    return ad


def _upload(client: TestClient, png: bytes, *, project_id: str | None = None, kind: str = "logo") -> dict:
    data = {"kind": kind}
    if project_id:
        data["project_id"] = project_id
    response = client.post(
        "/api/uploads",
        data=data,
        files=[("files", ("image.png", png, "image/png"))],
    )
    assert response.status_code == 200, response.text
    return response.json()["assets"][0]


def test_protected_routes_and_media_require_authentication(anon_client, png_bytes):
    with TestClient(app, raise_server_exceptions=False) as anonymous:
        for path in (
            "/api/auth/me",
            "/api/account",
            "/api/projects",
            "/api/favorites",
            "/api/trash",
        ):
            response = anonymous.get(path)
            assert response.status_code == 401, path
            assert response.json()["detail"]["code"] == "UNAUTHENTICATED", path

        protected_posts = [
            ("/api/projects", {"name": "Nope", "source": "manual"}, None),
            (
                "/api/business/create-profile",
                {**PROFILE_PAYLOAD, "business_name": "Nope"},
                None,
            ),
            (
                "/api/ads/generate-copy",
                {
                    "project_id": "missing",
                    "number_of_variations": 1,
                },
                None,
            ),
            ("/api/feedback", {"category": "General feedback", "message": "hello there"}, None),
        ]
        for path, payload, _files in protected_posts:
            response = anonymous.post(path, json=payload)
            assert response.status_code == 401, (path, response.text)

        upload = anonymous.post(
            "/api/uploads",
            data={"kind": "logo"},
            files=[("files", ("image.png", png_bytes(), "image/png"))],
        )
        assert upload.status_code == 401

        assert anonymous.get("/media/uploads/missing/file.png").status_code == 401
        assert anonymous.post("/api/auth/avatar", files={"file": ("a.png", png_bytes(), "image/png")}).status_code == 401


def test_projects_ads_assets_favorites_trash_and_media_are_owner_isolated(
    client, fake_text, fake_image, logo_png, png_bytes
):
    # Owner A builds a complete workspace: project, logo asset and completed ad.
    project_id = _create_project(client)
    asset = _upload(client, logo_png, project_id=project_id)
    ad = _generate_ad(client, project_id)
    a_user = client.get("/api/auth/me").json()
    assert asset["url"].startswith("/media/")
    assert client.get(asset["url"]).status_code == 200
    assert client.get(ad["image_url"]).status_code == 200
    assert client.get(f"/api/projects/{project_id}").status_code == 200

    with TestClient(app, raise_server_exceptions=False) as other:
        b_user = _register(other, "second.user@example.com", "second.user")
        assert b_user["id"] != a_user["id"]

        # B's workspace is empty and does not include A's records.
        assert other.get("/api/projects").json() == []
        usage = other.get("/api/account").json()["usage"]
        assert usage == {
            "projects": 0,
            "ads": 0,
            "favorite_projects": 0,
            "saved_ads": 0,
            "trashed_items": 0,
        }
        assert other.get("/api/favorites").json() == {"projects": [], "ads": []}
        assert other.get("/api/trash").json() == {"projects": [], "ads": []}

        # Project access and every project-derived workflow return 404.
        assert other.get(f"/api/projects/{project_id}").status_code == 404
        assert other.delete(f"/api/projects/{project_id}").status_code == 404
        assert (
            other.post(
                f"/api/favorites/projects/{project_id}", json={"favorite": True}
            ).status_code
            == 404
        )
        assert (
            other.put(
                "/api/business/update-profile",
                json={"project_id": project_id, "business_name": "Hijacked"},
            ).status_code
            == 404
        )
        assert (
            other.post(
                "/api/business/analyze-url",
                json={"url": "https://example.com", "project_id": project_id},
            ).status_code
            == 404
        )
        assert other.post(f"/api/business/{project_id}/strategy").status_code == 404
        assert (
            other.post(
                "/api/uploads",
                data={"kind": "logo", "project_id": project_id},
                files=[("files", ("other.png", png_bytes(), "image/png"))],
            ).status_code
            == 404
        )
        assert other.post(f"/api/trash/projects/{project_id}/restore").status_code == 404
        assert other.delete(f"/api/trash/projects/{project_id}").status_code == 404

        # A's uploaded asset cannot be attached to B's own profile.
        rejected_asset = other.post(
            "/api/business/create-profile",
            json={**PROFILE_PAYLOAD, "business_name": "Borrowed", "asset_ids": [asset["id"]]},
        )
        assert rejected_asset.status_code == 422
        assert rejected_asset.json()["detail"]["code"] == "ASSET_NOT_FOUND"

        # Advertisement access, editing, versioning, downloads and generation are
        # all scoped through the owned project.
        assert other.get(f"/api/ads/{ad['id']}").status_code == 404
        assert other.put(f"/api/ads/{ad['id']}", json={"headline": "Hijacked"}).status_code == 404
        assert other.post(f"/api/ads/{ad['id']}/save", json={"saved": True}).status_code == 404
        assert other.delete(f"/api/ads/{ad['id']}").status_code == 404
        assert other.get(f"/api/ads/{ad['id']}/download").status_code == 404
        assert other.get(f"/api/ads/{ad['id']}/versions").status_code == 404
        assert (
            other.post(
                f"/api/ads/{ad['id']}/versions/not-a-version/restore"
            ).status_code
            == 404
        )
        assert other.post(f"/api/ads/{ad['id']}/regenerate").status_code == 404
        assert (
            other.post(
                "/api/ads/generate-image", json={"ad_id": ad["id"]}
            ).status_code
            == 404
        )
        assert other.post(f"/api/trash/ads/{ad['id']}/restore").status_code == 404
        assert other.delete(f"/api/trash/ads/{ad['id']}").status_code == 404

        # Media is protected by cookie auth and ownership.
        assert other.get(asset["url"]).status_code == 404
        assert other.get(ad["image_url"]).status_code == 404
        with TestClient(app, raise_server_exceptions=False) as anonymous:
            assert anonymous.get(asset["url"]).status_code == 401
            assert anonymous.get(ad["image_url"]).status_code == 401

        # B can still create and access their own records; client-provided
        # owner/user identifiers are ignored.
        b_project = other.post(
            "/api/projects",
            json={
                "name": "B private project",
                "source": "manual",
                "owner_id": a_user["id"],
                "user_id": a_user["id"],
            },
        )
        assert b_project.status_code == 201, b_project.text
        b_project_id = b_project.json()["id"]
        assert other.get(f"/api/projects/{b_project_id}").status_code == 200
        assert client.get(f"/api/projects/{b_project_id}").status_code == 404
        assert [item["id"] for item in other.get("/api/projects").json()] == [b_project_id]
        assert [item["id"] for item in client.get("/api/projects").json()] == [project_id]
        with SessionLocal() as db:
            stored = db.get(Project, b_project_id)
            assert stored is not None
            assert stored.owner_id == b_user["id"]
            assert stored.owner_id != a_user["id"]

        # B's own unassigned asset is accessible to B but not A.
        b_asset = _upload(other, png_bytes(), kind="other")
        assert other.get(b_asset["url"]).status_code == 200
        assert client.get(b_asset["url"]).status_code == 404

    # A's records remain intact and accessible.
    assert client.get(f"/api/projects/{project_id}").status_code == 200
    assert client.get(f"/api/ads/{ad['id']}").status_code == 200
    assert client.get(asset["url"]).status_code == 200


def test_avatar_upload_media_ownership_and_removal(
    client, logo_png, png_bytes
):
    uploaded = client.post(
        "/api/auth/avatar",
        files={"file": ("avatar.png", logo_png, "image/png")},
    )
    assert uploaded.status_code == 200, uploaded.text
    profile_image = uploaded.json()["profile_image"]
    assert profile_image and profile_image.startswith("/media/profiles/")
    assert client.get(profile_image).status_code == 200
    assert client.get("/api/account").json()["profile_image"] == profile_image

    with TestClient(app, raise_server_exceptions=False) as other:
        _register(other, "avatar.other@example.com", "avatar.other")
        assert other.get(profile_image).status_code == 404

        other_avatar = other.post(
            "/api/auth/avatar",
            files={"file": ("avatar.png", png_bytes(), "image/png")},
        )
        assert other_avatar.status_code == 200, other_avatar.text
        other_profile_image = other_avatar.json()["profile_image"]
        assert other_profile_image != profile_image
        assert other.get(other_profile_image).status_code == 200
        assert client.get(other_profile_image).status_code == 404

    invalid = client.post(
        "/api/auth/avatar",
        files={"file": ("not-image.txt", b"this is not an image", "text/plain")},
    )
    assert invalid.status_code == 422
    assert invalid.json()["detail"]["code"] == "UNSUPPORTED_IMAGE"

    removed = client.delete("/api/auth/avatar")
    assert removed.status_code == 200, removed.text
    assert removed.json()["profile_image"] is None
    assert client.get(profile_image).status_code == 404
    assert client.get("/api/account").json()["profile_image"] is None


def test_legacy_unowned_records_are_hidden_from_authenticated_users(
    client, png_bytes
):
    rel_path = "uploads/legacy/secret.png"
    file_storage.save_bytes(rel_path, png_bytes())
    with SessionLocal() as db:
        owner = db.scalar(select(User).where(User.email == "test.user@example.com"))
        assert owner is not None
        legacy_project = Project(
            owner_id=None,
            name="Legacy unowned project",
            source="manual",
            status="draft",
        )
        legacy_asset = UploadedAsset(
            owner_id=None,
            project_id=None,
            brand_kit_id=None,
            kind="other",
            original_name="secret.png",
            rel_path=rel_path,
            content_type="image/png",
            size_bytes=Path(file_storage.resolve_media_path(rel_path)).stat().st_size,
        )
        db.add_all([legacy_project, legacy_asset])
        db.commit()
        db.refresh(legacy_project)
        project_id = legacy_project.id

    assert client.get(f"/api/projects/{project_id}").status_code == 404
    assert all(item["id"] != project_id for item in client.get("/api/projects").json())
    assert client.post(f"/api/business/{project_id}/strategy").status_code == 404
    assert client.get(f"/media/{rel_path}").status_code == 404
    assert client.post(f"/api/favorites/projects/{project_id}", json={"favorite": True}).status_code == 404
    assert client.delete(f"/api/projects/{project_id}").status_code == 404
