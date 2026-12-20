"""Background advertisement generation jobs.

For this local-first version, jobs run in FastAPI's thread pool. The public
functions are intentionally small so a Celery/RQ worker can replace them later
without touching the API layer.
"""

from __future__ import annotations

import logging

from sqlalchemy import select

from app.agents.image_generator import ImageGeneratorAgent
from app.database.session import SessionLocal
from app.models import Ad, Project
from app.utils.errors import AppError

logger = logging.getLogger(__name__)


def refresh_project_status(db, project_id: str) -> None:
    project = db.get(Project, project_id)
    if not project or project.deleted_at is not None:
        return
    ads = list(
        db.scalars(
            select(Ad).where(Ad.project_id == project_id, Ad.deleted_at.is_(None))
        )
    )
    if any(ad.status in {"queued", "generating_background", "composing"} for ad in ads):
        project.status = "generating"
        project.error = None
    elif any(ad.status == "completed" for ad in ads):
        project.status = "completed"
        project.error = None
    elif ads:
        project.status = "failed"
        project.error = next((ad.error for ad in ads if ad.error), "Advertisement generation failed.")
    else:
        project.status = "profile_ready"


def _run_one(db, ad_id: str) -> None:
    ad = db.get(Ad, ad_id)
    if not ad:
        return
    project = ad.project
    if project is None or project.profile is None:
        ad.status = "failed"
        ad.error = "The project is missing a business profile."
        db.commit()
        return

    def progress_cb(progress: int, message: str) -> None:
        ad.progress = max(0, min(99, progress))
        ad.status_message = message
        if progress < 70:
            ad.status = "generating_background"
        else:
            ad.status = "composing"
        db.commit()

    try:
        ad.status = "generating_background"
        ad.progress = 12
        ad.status_message = "Preparing the creative direction"
        ad.error = None
        db.commit()

        agent = ImageGeneratorAgent()
        background_rel, image_rel, prompt = agent.generate_for_ad(
            ad=ad,
            project=project,
            profile=project.profile,
            assets=list(project.assets),
            progress_cb=progress_cb,
        )
        ad.background_rel_path = background_rel
        ad.image_rel_path = image_rel
        ad.background_prompt = prompt
        ad.status = "completed"
        ad.progress = 100
        ad.status_message = "Ready"
        ad.error = None
        db.commit()
    except AppError as exc:
        logger.info("Ad generation failed for %s: %s", ad_id, exc.message)
        ad.status = "failed"
        ad.progress = 0
        ad.status_message = "Generation failed"
        ad.error = exc.message
        db.commit()
    except Exception as exc:  # noqa: BLE001
        logger.exception("Unexpected ad generation failure for %s", ad_id)
        ad.status = "failed"
        ad.progress = 0
        ad.status_message = "Generation failed"
        ad.error = "The advertisement could not be generated. Please try again."
        db.commit()
    finally:
        refresh_project_status(db, project.id)
        db.commit()


def run_ads_generation(ad_ids: list[str]) -> None:
    db = SessionLocal()
    try:
        for ad_id in ad_ids:
            _run_one(db, ad_id)
    finally:
        db.close()


def run_single_ad_generation(ad_id: str) -> None:
    run_ads_generation([ad_id])


def mark_generation_started(db, project_id: str) -> None:
    project = db.get(Project, project_id)
    if project:
        project.status = "generating"
        project.error = None
        db.commit()
