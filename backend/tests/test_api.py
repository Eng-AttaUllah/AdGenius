"""API integration tests covering uploads, profiles, generation, editing and export."""

from __future__ import annotations

import io

from PIL import Image

from app.services.website_fetcher import FetchedPage, WebsiteContent
from app.utils.errors import WebsiteError
from app.utils.rate_limit import _limiter


def _upload(client, data: bytes, kind: str, filename: str = "image.png"):
    return client.post(
        "/api/uploads",
        files=[("files", (filename, data, "image/png"))],
        data={"kind": kind},
    )


def _create_manual_project(client, logo_bytes, product_bytes, variations: int = 3):
    logo = _upload(client, logo_bytes, "logo", "logo.png")
    product = _upload(client, product_bytes, "product", "product.png")
    assert logo.status_code == 200, logo.text
    assert product.status_code == 200, product.text

    response = client.post(
        "/api/business/create-profile",
        json={
            "business_name": "Harbor & Hearth",
            "category": "Restaurant / Café",
            "description": "A neighbourhood café serving freshly roasted coffee and seasonal brunch.",
            "products": ["Single-origin coffee"],
            "services": ["Café seating"],
            "target_audience": ["Local coffee lovers"],
            "brand_colors": ["#0B1F3A", "#E0A45B"],
            "unique_selling_points": ["Freshly roasted coffee"],
            "brand_tone": "Warm",
            "asset_ids": [logo.json()["assets"][0]["id"], product.json()["assets"][0]["id"]],
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["project_id"]


def _generate(client, project_id: str, variations: int = 3, width: int = 1200, height: int = 627):
    return client.post(
        "/api/ads/generate",
        json={
            "project_id": project_id,
            "ad_type": "Promotional Poster",
            "platform": "Instagram",
            "width": width,
            "height": height,
            "visual_style": "Modern",
            "marketing_objective": "Brand awareness",
            "target_audience": "Local coffee lovers",
            "language": "English",
            "number_of_variations": variations,
        },
    )


def test_health_reports_missing_ai_configuration(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    body = response.json()
    assert body["status"] == "ok"
    assert body["ai_configured"] is False
    assert "OPENAI_API_KEY" in body["message"]
    assert "sk-" not in response.text
    assert "secret" not in response.text.lower()


def test_project_crud_and_not_found_errors(client):
    created = client.post("/api/projects", json={"source": "manual", "name": "Draft Project"})
    assert created.status_code == 201, created.text
    project = created.json()
    assert project["name"] == "Draft Project"
    assert project["status"] == "draft"
    assert project["profile"] is None

    fetched = client.get(f"/api/projects/{project['id']}")
    assert fetched.status_code == 200
    listed = client.get("/api/projects").json()
    assert any(item["id"] == project["id"] for item in listed)

    deleted = client.delete(f"/api/projects/{project['id']}")
    assert deleted.status_code == 200
    missing = client.get(f"/api/projects/{project['id']}")
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "NOT_FOUND"


def test_invalid_urls_and_validation_errors_are_friendly(client):
    unsafe = client.post("/api/business/analyze-url", json={"url": "http://localhost:8000/admin"})
    assert unsafe.status_code == 422
    assert unsafe.json()["detail"]["code"] == "UNSAFE_URL"

    invalid = client.post("/api/business/analyze-url", json={"url": "not a url"})
    assert invalid.status_code == 422
    assert invalid.json()["detail"]["code"] in {"INVALID_URL", "WEBSITE_UNREACHABLE"}

    validation = client.post("/api/business/create-profile", json={"business_name": "X", "description": "short"})
    assert validation.status_code == 422
    assert validation.json()["detail"]["code"] == "VALIDATION_ERROR"
    assert validation.json()["detail"]["fields"]


def test_manual_profile_requires_ai_configuration(client, logo_png, png_bytes):
    logo = _upload(client, logo_png, "logo")
    assert logo.status_code == 200
    response = client.post(
        "/api/business/create-profile",
        json={
            "business_name": "No Key Café",
            "category": "Restaurant / Café",
            "description": "A café without an API key configured on the backend.",
            "asset_ids": [logo.json()["assets"][0]["id"]],
        },
    )
    assert response.status_code == 503
    detail = response.json()["detail"]
    assert detail["code"] == "AI_NOT_CONFIGURED"
    assert "OPENAI_API_KEY" in detail["message"]
    # No half-created project should exist.
    assert client.get("/api/projects").json() == []


def test_upload_validation_and_media_serving(client, png_bytes, logo_png):
    ok = _upload(client, logo_png, "logo", "logo.png")
    assert ok.status_code == 200, ok.text
    asset = ok.json()["assets"][0]
    assert asset["kind"] == "logo"
    assert asset["width"] == 360
    assert asset["height"] == 160
    media = client.get(asset["url"])
    assert media.status_code == 200
    assert media.content.startswith(b"\x89PNG")

    bad_kind = _upload(client, png_bytes(), "banner")
    assert bad_kind.status_code == 422
    assert bad_kind.json()["detail"]["code"] == "INVALID_UPLOAD_KIND"

    not_image = client.post(
        "/api/uploads",
        files=[("files", ("notes.txt", b"this is not an image", "text/plain"))],
        data={"kind": "other"},
    )
    assert not_image.status_code == 422
    assert not_image.json()["detail"]["code"] == "UNSUPPORTED_IMAGE"


def test_full_manual_generation_edit_export_and_version_flow(client, fake_text, fake_image, logo_png, png_bytes):
    project_id = _create_manual_project(client, logo_png, png_bytes())

    detail = client.get(f"/api/projects/{project_id}").json()
    assert detail["profile"]["business_name"] == "Harbor & Hearth"
    assert detail["profile"]["strategy"]["main_message"]
    assert detail["profile"]["suggested_advertising_strategy"]
    assert len(detail["assets"]) == 2
    assert {asset["kind"] for asset in detail["assets"]} == {"logo", "product"}
    assert detail["status"] == "profile_ready"

    # Editing the profile persists changes and refreshes the strategy.
    updated = client.put(
        "/api/business/update-profile",
        json={
            "project_id": project_id,
            "business_name": "Harbor & Hearth Café",
            "description": "A warm neighbourhood café with in-house roasted coffee and seasonal plates.",
            "regenerate_strategy": True,
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["profile"]["business_name"] == "Harbor & Hearth Café"
    assert updated.json()["warning"] is None

    copy_preview = client.post(
        "/api/ads/generate-copy",
        json={
            "project_id": project_id,
            "ad_type": "Promotional Poster",
            "platform": "Instagram",
            "visual_style": "Modern",
            "number_of_variations": 2,
        },
    )
    assert copy_preview.status_code == 200, copy_preview.text
    assert len(copy_preview.json()["variations"]) == 2
    assert copy_preview.json()["strategy"]["marketing_objective"]

    generated = _generate(client, project_id, variations=3)
    assert generated.status_code == 202, generated.text
    assert len(generated.json()["ads"]) == 3

    # TestClient waits for background tasks, so the ads should now be complete.
    detail = client.get(f"/api/projects/{project_id}").json()
    ads = detail["ads"]
    assert len(ads) == 3
    assert all(ad["status"] == "completed" for ad in ads), [(ad["status"], ad["error"]) for ad in ads]
    assert all(ad["image_url"] for ad in ads)
    assert len({ad["copy"]["headline"] for ad in ads}) == 3
    assert fake_image.calls and all(call["refs"] for call in fake_image.calls)
    assert all("NO text" in call["prompt"] for call in fake_image.calls)
    assert fake_image.calls[0]["width"] == 1200
    assert fake_image.calls[0]["height"] == 627

    ad = ads[0]
    image_response = client.get(ad["image_url"])
    assert image_response.status_code == 200
    assert image_response.content.startswith(b"\x89PNG")
    original_headline = ad["copy"]["headline"]

    # Edit copy, colours, layout and dimensions -> a version of the old ad is saved.
    edited = client.put(
        f"/api/ads/{ad['id']}",
        json={
            "headline": "Edited Headline For Morning Guests",
            "cta": "Order Ahead",
            "text_color": "#FFF7E8",
            "accent_color": "#E0A45B",
            "layout": "minimal",
            "width": 1080,
            "height": 1080,
            "background_mode": "gradient",
        },
    )
    assert edited.status_code == 200, edited.text
    edited_ad = edited.json()
    assert edited_ad["copy"]["headline"] == "Edited Headline For Morning Guests"
    assert edited_ad["copy"]["cta"] == "Order Ahead"
    assert edited_ad["settings"]["layout"] == "minimal"
    assert edited_ad["width"] == 1080 and edited_ad["height"] == 1080
    assert edited_ad["versions_count"] == 1

    with Image.open(io.BytesIO(client.get(edited_ad["image_url"]).content)) as rendered:
        assert rendered.size == (1080, 1080)

    versions = client.get(f"/api/ads/{ad['id']}/versions").json()
    assert len(versions) == 1
    assert versions[0]["version_number"] == 1
    assert versions[0]["copy"]["headline"] == original_headline
    assert versions[0]["image_url"]

    # Export PNG and JPG.
    png_download = client.get(f"/api/ads/{ad['id']}/download?format=png")
    assert png_download.status_code == 200
    assert png_download.headers["content-type"].startswith("image/png")
    assert png_download.content.startswith(b"\x89PNG")
    assert "attachment" in png_download.headers["content-disposition"]

    jpg_download = client.get(f"/api/ads/{ad['id']}/download?format=jpg")
    assert jpg_download.status_code == 200
    assert jpg_download.headers["content-type"].startswith("image/jpeg")
    assert jpg_download.content.startswith(b"\xff\xd8")

    bad_format = client.get(f"/api/ads/{ad['id']}/download?format=gif")
    assert bad_format.status_code == 422

    # Save / unsave.
    saved = client.post(f"/api/ads/{ad['id']}/save", json={"saved": True})
    assert saved.status_code == 200
    assert saved.json()["is_saved"] is True

    # Regenerate creates a new background and snapshots the previous version.
    calls_before = len(fake_image.calls)
    regen = client.post(f"/api/ads/{ad['id']}/regenerate")
    assert regen.status_code == 202, regen.text
    refreshed = client.get(f"/api/ads/{ad['id']}").json()
    assert refreshed["status"] == "completed", refreshed["error"]
    assert refreshed["versions_count"] == 2
    assert len(fake_image.calls) == calls_before + 1
    assert fake_image.calls[-1]["width"] == 1080

    # Restore the first version (original copy and dimensions).
    restored = client.post(f"/api/ads/{ad['id']}/versions/{versions[0]['id']}/restore")
    assert restored.status_code == 200, restored.text
    restored_ad = restored.json()
    assert restored_ad["copy"]["headline"] == original_headline
    assert restored_ad["width"] == 1200 and restored_ad["height"] == 627
    assert restored_ad["versions_count"] == 3

    # Delete ad and project.
    assert client.delete(f"/api/ads/{ad['id']}").status_code == 200
    assert client.delete(f"/api/projects/{project_id}").status_code == 200
    assert client.get(f"/api/projects/{project_id}").status_code == 404


def test_selected_copywriter_copy_is_used_verbatim(client, fake_text, fake_image, logo_png, png_bytes):
    project_id = _create_manual_project(client, logo_png, png_bytes())
    selected_copy = {
        "headline": "Selected Copywriter Headline",
        "secondary_headline": "Kept exactly as chosen",
        "description": "This copy was selected in Copywriter and should not be rewritten.",
        "tagline": "Selected in studio",
        "cta": "Reserve a table",
        "caption": "Selected caption ready to paste. #Coffee",
        "hashtags": ["#Coffee", "#LocalCafe", "#Brunch"],
    }
    calls_before = len(fake_text.calls)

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
            "copy_override": selected_copy,
        },
    )
    assert response.status_code == 202, response.text
    assert len(fake_text.calls) == calls_before
    assert len(response.json()["ads"]) == 1
    ad = response.json()["ads"][0]
    assert ad["copy"] == selected_copy

    completed = client.get(f"/api/ads/{ad['id']}").json()
    assert completed["status"] == "completed", completed["error"]
    assert completed["copy"] == selected_copy
    assert fake_image.calls[-1]["width"] == 1080

    # Selected copy is for one ad at a time; remove it to request multiple variations.
    multiple = client.post(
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
            "number_of_variations": 2,
            "copy_override": selected_copy,
        },
    )
    assert multiple.status_code == 422
    assert len(client.get(f"/api/projects/{project_id}").json()["ads"]) == 1

    blank = client.post(
        "/api/ads/generate",
        json={
            "project_id": project_id,
            "ad_type": "Promotional Poster",
            "platform": "Instagram",
            "width": 1080,
            "height": 1080,
            "visual_style": "Modern",
            "marketing_objective": "Brand awareness",
            "language": "English",
            "number_of_variations": 1,
            "copy_override": {**selected_copy, "headline": "   "},
        },
    )
    assert blank.status_code == 422


def test_image_generation_failure_is_reported_and_can_be_retried(client, fake_text, fake_image, logo_png, png_bytes):
    project_id = _create_manual_project(client, logo_png, png_bytes())
    fake_image.fail = True

    generated = _generate(client, project_id, variations=1, width=1080, height=1080)
    assert generated.status_code == 202, generated.text
    ad_id = generated.json()["ads"][0]["id"]

    failed = client.get(f"/api/ads/{ad_id}").json()
    assert failed["status"] == "failed"
    assert failed["error"]
    assert "temporarily unavailable" in failed["error"]
    assert client.get(f"/api/projects/{project_id}").json()["status"] == "failed"

    download = client.get(f"/api/ads/{ad_id}/download")
    assert download.status_code == 409
    edit = client.put(f"/api/ads/{ad_id}", json={"headline": "Too Early"})
    assert edit.status_code == 409

    # Retry succeeds once the provider is available again.
    fake_image.fail = False
    retry = client.post(f"/api/ads/{ad_id}/regenerate")
    assert retry.status_code == 202, retry.text
    recovered = client.get(f"/api/ads/{ad_id}").json()
    assert recovered["status"] == "completed"
    assert recovered["error"] is None
    assert client.get(f"/api/projects/{project_id}").json()["status"] == "completed"


class _FakeWebsiteAnalyzer:
    def analyze(self, url: str) -> WebsiteContent:
        page = FetchedPage(
            url=url,
            title="Example Bakery | Fresh Bread Daily",
            description="A local bakery making sourdough and pastries every morning.",
            headings=["Fresh bread daily"],
            text="Example Bakery bakes sourdough loaves and pastries every morning in the neighbourhood.",
            image_urls=["https://example.com/cake.jpg"],
            logo_candidates=["https://example.com/logo.png"],
            colors=["#0B1F3A", "#E0A45B"],
            social_links={"instagram": "https://instagram.com/examplebakery"},
            emails=["hello@example.com"],
            phones=[],
            contact_url=None,
        )
        return WebsiteContent(
            url=url,
            final_url=url,
            site_name="Example Bakery",
            meta_description=page.description,
            pages=[page],
            logo_candidates=["https://example.com/logo.png"],
            imagery_candidates=["https://example.com/cake.jpg"],
            brand_colors=["#0B1F3A", "#E0A45B"],
            social_links=page.social_links,
            emails=page.emails,
            notes=["Respected the website's robots.txt rules."],
        )

    def download_image(self, url: str):
        if "logo" in url:
            image = Image.new("RGBA", (240, 80), (0, 0, 0, 0))
            image.paste((11, 31, 58, 255), (0, 0, 240, 80))
        else:
            image = Image.new("RGB", (400, 300), (224, 164, 91))
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return buffer.getvalue(), "PNG", "image/png"


def test_website_analysis_flow_with_fake_analyzer(client, fake_text, monkeypatch, logo_png):
    import app.services.business_service as business_service

    monkeypatch.setattr(business_service, "WebsiteAnalyzer", _FakeWebsiteAnalyzer)
    response = client.post("/api/business/analyze-url", json={"url": "https://example.com/"})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["project_id"]
    profile = body["profile"]
    assert profile["category"] == "Restaurant / Café"
    assert profile["brand_colors"]
    assert profile["strategy"]["main_message"]

    project = client.get(f"/api/projects/{body['project_id']}").json()
    assert project["source"] == "url"
    assert project["website_url"] == "https://example.com/"
    assert project["status"] == "profile_ready"
    kinds = {asset["kind"] for asset in project["assets"]}
    assert "logo" in kinds and "other" in kinds
    assert project["profile"]["brand_identity"].get("logo_url")


def test_website_error_is_surfaced(client, fake_text, monkeypatch):
    import app.services.business_service as business_service

    class FailingAnalyzer:
        def analyze(self, url: str):
            raise WebsiteError(
                "WEBSITE_INSUFFICIENT_CONTENT",
                "We could not find enough readable information on this website.",
                422,
            )

    monkeypatch.setattr(business_service, "WebsiteAnalyzer", FailingAnalyzer)
    response = client.post("/api/business/analyze-url", json={"url": "https://example.com/"})
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "WEBSITE_INSUFFICIENT_CONTENT"
    assert client.get("/api/projects").json() == []


def test_rate_limiting_returns_friendly_error(client, monkeypatch):
    monkeypatch.setattr(_limiter, "limit", 1)
    _limiter.reset()
    first = client.post("/api/business/analyze-url", json={"url": "http://localhost/"})
    assert first.status_code == 422
    second = client.post("/api/business/analyze-url", json={"url": "http://localhost/"})
    assert second.status_code == 429
    assert second.json()["detail"]["code"] == "RATE_LIMITED"
