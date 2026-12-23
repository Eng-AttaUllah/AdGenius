"""Background generation persistence, startup recovery and retry behavior."""

from __future__ import annotations

from sqlalchemy import select

from app.database.session import SessionLocal
from app.models import Ad, GenerationHistory, Project, utcnow
from app.services import jobs


def _upload(client, data: bytes, kind: str, filename: str = "image.png"):
    return client.post(
        "/api/uploads",
        files=[("files", (filename, data, "image/png"))],
        data={"kind": kind},
    )


def _create_manual_project(client, logo_bytes, product_bytes):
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


def _generate(client, project_id: str, variations: int = 1):
    return client.post(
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


def _histories(ad_id: str) -> list[GenerationHistory]:
    with SessionLocal() as db:
        return list(
            db.scalars(
                select(GenerationHistory)
                .where(GenerationHistory.advertisement_id == ad_id)
                .order_by(GenerationHistory.created_at)
            )
        )


def test_generation_history_records_success_failure_and_retry(
    client, fake_text, fake_image, logo_png, png_bytes
):
    project_id = _create_manual_project(client, logo_png, png_bytes())
    generated = _generate(client, project_id)
    assert generated.status_code == 202, generated.text
    ad_id = generated.json()["ads"][0]["id"]

    ready = client.get(f"/api/ads/{ad_id}").json()
    assert ready["status"] == "completed", ready["error"]
    histories = _histories(ad_id)
    assert len(histories) == 1
    assert histories[0].project_id == project_id
    assert histories[0].generation_type == "ad_generation"
    assert histories[0].generation_status == "completed"
    assert histories[0].error_message is None
    assert histories[0].completed_at is not None

    fake_image.fail = True
    failed_retry = client.post(f"/api/ads/{ad_id}/regenerate")
    assert failed_retry.status_code == 202, failed_retry.text
    failed = client.get(f"/api/ads/{ad_id}").json()
    assert failed["status"] == "failed"
    histories = _histories(ad_id)
    failed_attempts = [item for item in histories if item.generation_type == "ad_regeneration"]
    assert len(failed_attempts) == 1
    assert failed_attempts[0].generation_status == "failed"
    assert failed_attempts[0].error_message == failed["error"]
    assert failed_attempts[0].completed_at is not None

    fake_image.fail = False
    retry = client.post(f"/api/ads/{ad_id}/regenerate")
    assert retry.status_code == 202, retry.text
    recovered = client.get(f"/api/ads/{ad_id}").json()
    assert recovered["status"] == "completed", recovered["error"]
    histories = _histories(ad_id)
    regeneration_attempts = [
        item for item in histories if item.generation_type == "ad_regeneration"
    ]
    assert len(regeneration_attempts) == 2
    assert {item.generation_status for item in regeneration_attempts} == {"failed", "completed"}
    assert all(item.completed_at is not None for item in regeneration_attempts)


def test_startup_recovery_marks_interrupted_ad_failed_and_retry_completes(
    client, fake_text, fake_image, logo_png, png_bytes
):
    project_id = _create_manual_project(client, logo_png, png_bytes())
    generated = _generate(client, project_id)
    assert generated.status_code == 202, generated.text
    ad_id = generated.json()["ads"][0]["id"]
    assert client.get(f"/api/ads/{ad_id}").json()["status"] == "completed"

    with SessionLocal() as db:
        ad = db.get(Ad, ad_id)
        project = db.get(Project, project_id)
        assert ad is not None and project is not None
        ad.status = "composing"
        ad.progress = 82
        ad.status_message = "Finishing ad"
        ad.error = None
        project.status = "generating"
        project.error = None
        interrupted = GenerationHistory(
            project_id=project_id,
            advertisement_id=ad_id,
            generation_type="ad_regeneration",
            generation_status="running",
        )
        db.add(interrupted)
        db.commit()
        interrupted_id = interrupted.id

    assert jobs.recover_interrupted_generations() == 1

    detail = client.get(f"/api/projects/{project_id}").json()
    assert detail["status"] == "failed"
    assert detail["error"] == jobs.INTERRUPTED_MESSAGE
    interrupted_ad = next(item for item in detail["ads"] if item["id"] == ad_id)
    assert interrupted_ad["status"] == "failed"
    assert interrupted_ad["progress"] == 0
    assert interrupted_ad["status_message"] == "Generation interrupted"
    assert interrupted_ad["error"] == jobs.INTERRUPTED_MESSAGE

    with SessionLocal() as db:
        history = db.get(GenerationHistory, interrupted_id)
        assert history is not None
        assert history.generation_status == "failed"
        assert history.error_message == jobs.INTERRUPTED_MESSAGE
        assert history.completed_at is not None
        original = db.scalar(
            select(GenerationHistory).where(
                GenerationHistory.advertisement_id == ad_id,
                GenerationHistory.generation_type == "ad_generation",
            )
        )
        assert original is not None and original.generation_status == "completed"

    retry = client.post(f"/api/ads/{ad_id}/regenerate")
    assert retry.status_code == 202, retry.text
    recovered = client.get(f"/api/ads/{ad_id}").json()
    assert recovered["status"] == "completed", recovered["error"]
    assert recovered["error"] is None
    assert client.get(f"/api/projects/{project_id}").json()["status"] == "completed"
    latest_history = _histories(ad_id)[-1]
    assert latest_history.generation_type == "ad_regeneration"
    assert latest_history.generation_status == "completed"
    assert latest_history.completed_at is not None


def test_recovery_repairs_stale_project_without_active_ads(client, fake_text, logo_png, png_bytes):
    project_id = _create_manual_project(client, logo_png, png_bytes())
    with SessionLocal() as db:
        project = db.get(Project, project_id)
        assert project is not None
        project.status = "generating"
        project.error = None
        stale = GenerationHistory(
            project_id=project_id,
            advertisement_id=None,
            generation_type="ad_generation",
            generation_status="queued",
            created_at=utcnow(),
        )
        db.add(stale)
        db.commit()
        stale_id = stale.id

    assert jobs.recover_interrupted_generations() == 0
    detail = client.get(f"/api/projects/{project_id}").json()
    assert detail["status"] == "profile_ready"
    assert detail["error"] is None

    with SessionLocal() as db:
        history = db.get(GenerationHistory, stale_id)
        assert history is not None
        assert history.generation_status == "failed"
        assert "server restarted" in (history.error_message or "")
        assert history.completed_at is not None
