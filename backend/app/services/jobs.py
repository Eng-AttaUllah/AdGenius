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
from app.models import Ad, GenerationHistory, Project, utcnow
from app.utils.errors import AppError

logger = logging.getLogger(__name__)

ACTIVE_AD_STATUSES = frozenset({"queued", "generating_background", "composing"})
ACTIVE_HISTORY_STATUSES = frozenset({"queued", "running"})
INTERRUPTED_MESSAGE = (
    "Generation was interrupted when the server restarted. Your copy is safe — "
    "choose Try again to create the visual."
)


def _finish_history(
    history: GenerationHistory | None,
    status: str,
    error_message: str | None = None,
) -> None:
    if history is None:
        return
    history.generation_status = status
    history.error_message = error_message
    history.completed_at = utcnow()


def _resolve_history(
    db, ad: Ad | None, history_id: str | None = None
) -> GenerationHistory | None:
    history = db.get(GenerationHistory, history_id) if history_id else None
    if history is not None or ad is None:
        return history
    history = db.scalar(
        select(GenerationHistory)
        .where(
            GenerationHistory.advertisement_id == ad.id,
            GenerationHistory.generation_status.in_(ACTIVE_HISTORY_STATUSES),
        )
        .order_by(GenerationHistory.created_at.desc())
    )
    if history is None:
        history = GenerationHistory(
            project_id=ad.project_id,
            advertisement_id=ad.id,
            generation_type="ad_generation",
            generation_status="queued",
        )
        db.add(history)
    return history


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


def _run_one(db, ad_id: str, history_id: str | None = None) -> None:
    ad = db.get(Ad, ad_id)
    history = _resolve_history(db, ad, history_id)
    if not ad:
        _finish_history(history, "failed", "The advertisement was deleted before generation could start.")
        db.commit()
        return
    project = ad.project
    if project is None or project.profile is None:
        message = "The project is missing a business profile."
        ad.status = "failed"
        ad.progress = 0
        ad.status_message = "Generation failed"
        ad.error = message
        _finish_history(history, "failed", message)
        db.flush()
        if project is not None:
            refresh_project_status(db, project.id)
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
        if history is not None:
            history.generation_status = "running"
            history.error_message = None
            history.completed_at = None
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
        _finish_history(history, "completed")
        db.commit()
    except AppError as exc:
        logger.info("Ad generation failed for %s: %s", ad_id, exc.message)
        ad.status = "failed"
        ad.progress = 0
        ad.status_message = "Generation failed"
        ad.error = exc.message
        _finish_history(history, "failed", exc.message)
        db.commit()
    except Exception as exc:  # noqa: BLE001
        logger.exception("Unexpected ad generation failure for %s", ad_id)
        message = "The advertisement could not be generated. Please try again."
        ad.status = "failed"
        ad.progress = 0
        ad.status_message = "Generation failed"
        ad.error = message
        _finish_history(history, "failed", message)
        db.commit()
    finally:
        refresh_project_status(db, project.id)
        db.commit()


def run_ads_generation(ad_ids: list[str], history_ids: list[str] | None = None) -> None:
    db = SessionLocal()
    try:
        supplied_history_ids = history_ids or []
        for index, ad_id in enumerate(ad_ids):
            history_id = supplied_history_ids[index] if index < len(supplied_history_ids) else None
            _run_one(db, ad_id, history_id)
    finally:
        db.close()


def run_single_ad_generation(ad_id: str, history_id: str | None = None) -> None:
    run_ads_generation([ad_id], [history_id] if history_id else None)


def recover_interrupted_generations() -> int:
    """Mark work left active by a previous process as failed and retryable."""
    db = SessionLocal()
    try:
        now = utcnow()
        active_ads = list(
            db.scalars(select(Ad).where(Ad.status.in_(ACTIVE_AD_STATUSES)))
        )
        active_ad_ids = {ad.id for ad in active_ads}
        project_ids = {ad.project_id for ad in active_ads}
        for ad in active_ads:
            ad.status = "failed"
            ad.progress = 0
            ad.status_message = "Generation interrupted"
            ad.error = INTERRUPTED_MESSAGE

        open_histories = list(
            db.scalars(
                select(GenerationHistory).where(
                    GenerationHistory.generation_status.in_(ACTIVE_HISTORY_STATUSES)
                )
            )
        )
        for history in open_histories:
            history.generation_status = "failed"
            history.error_message = (
                INTERRUPTED_MESSAGE
                if history.advertisement_id in active_ad_ids
                else "Generation was interrupted when the server restarted."
            )
            history.completed_at = now
            project_ids.add(history.project_id)

        project_ids.update(
            db.scalars(select(Project.id).where(Project.status == "generating")).all()
        )
        db.flush()
        for project_id in project_ids:
            refresh_project_status(db, project_id)
        db.commit()
        if active_ads or open_histories:
            logger.warning(
                "Recovered %d interrupted advertisement(s) and closed %d unfinished generation record(s).",
                len(active_ads),
                len(open_histories),
            )
        return len(active_ads)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def mark_generation_started(db, project_id: str) -> None:
    project = db.get(Project, project_id)
    if project:
        project.status = "generating"
        project.error = None
        db.commit()
