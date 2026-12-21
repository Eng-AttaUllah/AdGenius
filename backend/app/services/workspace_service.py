"""Workspace features shared by the sidebar: favorites, trash, account and feedback."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Ad, Feedback, Project, User
from app.schemas.workspace import (
    AccountOut,
    AccountPlanOut,
    AccountUpdateRequest,
    AccountUsageOut,
    FavoriteAdOut,
    FavoritesOut,
    FeedbackCreateRequest,
    FeedbackReceiptOut,
    ProjectFavoriteRequest,
    TrashOut,
    TrashedAdOut,
)
from app.services import file_storage
from app.services.jobs import refresh_project_status
from app.services.serializers import (
    serialize_ad,
    serialize_project_detail,
    serialize_project_summary,
    serialize_trashed_project,
)
from app.utils.errors import AppError, NotFoundError
from app.services.auth_service import profile_image_url

_FREE_PLAN = AccountPlanOut(
    key="free",
    name="Free Plan",
    price="$0",
    cadence="forever",
    description="Create business profiles, generate ads and manage your ad library.",
    features=[
        "Business profiles",
        "AI ad plans, copy and designs",
        "Image editor and version history",
        "Favorites, Trash and downloads",
    ],
    billing_enabled=False,
)


def _active_project(db: Session, project_id: str, user_id: str) -> Project:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    if not project or project.deleted_at is not None:
        raise NotFoundError("That project could not be found.")
    return project


# ---------------------------------------------------------------------------
# Favorites
# ---------------------------------------------------------------------------


def list_favorites(db: Session, user_id: str) -> FavoritesOut:
    projects = list(
        db.scalars(
            select(Project)
            .where(
                Project.owner_id == user_id,
                Project.deleted_at.is_(None),
                Project.is_favorite.is_(True),
            )
            .order_by(Project.updated_at.desc())
        )
    )
    rows = db.execute(
        select(Ad, Project)
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
            Ad.deleted_at.is_(None),
            Ad.is_saved.is_(True),
        )
        .order_by(Ad.updated_at.desc())
    ).all()
    ads = [
        FavoriteAdOut(
            ad=serialize_ad(ad),
            project_id=project.id,
            project_name=project.name,
            business_name=project.profile.business_name if project.profile else None,
        )
        for ad, project in rows
    ]
    return FavoritesOut(
        projects=[serialize_project_summary(project) for project in projects],
        ads=ads,
    )


def set_project_favorite(
    db: Session, project_id: str, payload: ProjectFavoriteRequest, user_id: str
) -> Project:
    project = _active_project(db, project_id, user_id)
    project.is_favorite = payload.favorite
    db.commit()
    db.refresh(project)
    return project


# ---------------------------------------------------------------------------
# Trash (soft delete, restore and permanent removal)
# ---------------------------------------------------------------------------


def list_trash(db: Session, user_id: str) -> TrashOut:
    projects = list(
        db.scalars(
            select(Project)
            .where(
                Project.owner_id == user_id,
                Project.deleted_at.is_not(None),
            )
            .order_by(Project.deleted_at.desc())
        )
    )
    rows = db.execute(
        select(Ad, Project)
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
            Ad.deleted_at.is_not(None),
        )
        .order_by(Ad.deleted_at.desc())
    ).all()
    trashed_ads = [
        TrashedAdOut(
            ad=serialize_ad(ad),
            project_id=project.id,
            project_name=project.name,
            business_name=project.profile.business_name if project.profile else None,
            deleted_at=ad.deleted_at,
        )
        for ad, project in rows
    ]
    return TrashOut(
        projects=[serialize_trashed_project(project) for project in projects],
        ads=trashed_ads,
    )


def restore_project(db: Session, project_id: str, user_id: str) -> Project:
    if db.get(Project, project_id) is None:
        raise AppError(
            "NOT_IN_TRASH",
            "That project isn't in Trash. It may already be restored.",
            404,
        )
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    if not project:
        raise NotFoundError("That project could not be found.")
    if project.deleted_at is None:
        raise AppError("NOT_IN_TRASH", "That project isn't in Trash. It may already be restored.", 404)
    project.deleted_at = None
    db.flush()
    refresh_project_status(db, project.id)
    db.commit()
    db.refresh(project)
    return project


def restore_ad(db: Session, ad_id: str, user_id: str) -> Ad:
    if db.get(Ad, ad_id) is None:
        raise AppError(
            "NOT_IN_TRASH",
            "That advertisement isn't in Trash. It may already be restored.",
            404,
        )
    ad = db.scalar(
        select(Ad)
        .join(Project, Ad.project_id == Project.id)
        .where(Ad.id == ad_id, Project.owner_id == user_id)
    )
    if not ad:
        raise NotFoundError("That advertisement could not be found.")
    if ad.deleted_at is None:
        raise AppError("NOT_IN_TRASH", "That advertisement isn't in Trash. It may already be restored.", 404)
    if ad.project is None or ad.project.deleted_at is not None:
        raise AppError(
            "PROJECT_IN_TRASH",
            "Restore the project first, then restore its advertisements.",
            409,
        )
    ad.deleted_at = None
    db.flush()
    refresh_project_status(db, ad.project_id)
    db.commit()
    db.refresh(ad)
    return ad


def permanently_delete_project(db: Session, project_id: str, user_id: str) -> None:
    if db.get(Project, project_id) is None:
        raise AppError(
            "NOT_IN_TRASH",
            "Move this project to Trash before deleting it permanently.",
            409,
        )
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == user_id)
    )
    if not project:
        raise NotFoundError("That project could not be found.")
    if project.deleted_at is None:
        raise AppError(
            "NOT_IN_TRASH",
            "Move this project to Trash before deleting it permanently.",
            409,
        )
    ad_ids = [ad.id for ad in project.ads]
    db.delete(project)
    db.commit()
    file_storage.delete_folder(f"uploads/{project_id}")
    for ad_id in ad_ids:
        file_storage.delete_folder(file_storage.ad_generated_folder(ad_id))


def permanently_delete_ad(db: Session, ad_id: str, user_id: str) -> None:
    if db.get(Ad, ad_id) is None:
        raise AppError(
            "NOT_IN_TRASH",
            "Move this advertisement to Trash before deleting it permanently.",
            409,
        )
    ad = db.scalar(
        select(Ad)
        .join(Project, Ad.project_id == Project.id)
        .where(Ad.id == ad_id, Project.owner_id == user_id)
    )
    if not ad:
        raise NotFoundError("That advertisement could not be found.")
    if ad.deleted_at is None:
        raise AppError(
            "NOT_IN_TRASH",
            "Move this advertisement to Trash before deleting it permanently.",
            409,
        )
    project_id = ad.project_id
    db.delete(ad)
    db.commit()
    file_storage.delete_folder(file_storage.ad_generated_folder(ad_id))
    refresh_project_status(db, project_id)
    db.commit()


# ---------------------------------------------------------------------------
# Account and usage information
# ---------------------------------------------------------------------------


def account_usage(db: Session, user_id: str) -> AccountUsageOut:
    projects_count = db.scalar(
        select(func.count(Project.id)).where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
        )
    ) or 0
    ads_count = db.scalar(
        select(func.count(Ad.id))
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
            Ad.deleted_at.is_(None),
        )
    ) or 0
    favorite_projects = db.scalar(
        select(func.count(Project.id)).where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
            Project.is_favorite.is_(True),
        )
    ) or 0
    saved_ads = db.scalar(
        select(func.count(Ad.id))
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
            Ad.deleted_at.is_(None),
            Ad.is_saved.is_(True),
        )
    ) or 0
    trashed_projects = db.scalar(
        select(func.count(Project.id)).where(
            Project.owner_id == user_id,
            Project.deleted_at.is_not(None),
        )
    ) or 0
    trashed_ads = db.scalar(
        select(func.count(Ad.id))
        .join(Project, Ad.project_id == Project.id)
        .where(
            Project.owner_id == user_id,
            Project.deleted_at.is_(None),
            Ad.deleted_at.is_not(None),
        )
    ) or 0
    return AccountUsageOut(
        projects=int(projects_count),
        ads=int(ads_count),
        favorite_projects=int(favorite_projects),
        saved_ads=int(saved_ads),
        trashed_items=int(trashed_projects + trashed_ads),
    )


def _linked_providers(account: User) -> list[str]:
    providers: list[str] = []
    if account.password_hash:
        providers.append("email")
    if account.google_id:
        providers.append("google")
    return providers


def serialize_account(account: User, db: Session) -> AccountOut:
    display_name = account.display_name or account.email or "Account"
    return AccountOut(
        id=account.id,
        display_name=display_name,
        full_name=account.display_name,
        username=account.username,
        email=account.email,
        profile_image=profile_image_url(account.profile_image),
        auth_provider=account.auth_provider or "email",
        is_verified=bool(account.is_verified),
        google_linked=bool(account.google_id),
        has_password=bool(account.password_hash),
        linked_providers=_linked_providers(account),
        plan=_plan_for(account),
        usage=account_usage(db, account.id),
        created_at=account.created_at,
        updated_at=account.updated_at or account.created_at,
    )


def _plan_for(_account: User) -> AccountPlanOut:
    # Every account starts on Free Plan. A payment provider can later persist
    # plan changes here without changing the API contract.
    return _FREE_PLAN


def update_account(db: Session, account: User, payload: AccountUpdateRequest) -> User:
    provided = payload.model_fields_set
    if "display_name" in provided and payload.display_name is not None:
        account.display_name = payload.display_name
    if "username" in provided:
        username = payload.username
        if username:
            existing = db.scalar(
                select(User.id).where(
                    func.lower(User.username) == username,
                    User.id != account.id,
                )
            )
            if existing is not None:
                raise AppError(
                    "USERNAME_IN_USE",
                    "That username is already taken. Please try another one.",
                    409,
                    [{"field": "username", "message": "That username is already taken."}],
                )
        account.username = username
    if "email" in provided:
        requested_email = payload.email
        if requested_email != account.email:
            raise AppError(
                "EMAIL_CHANGE_REQUIRES_VERIFICATION",
                "Changing your sign-in email requires verification, so it can't be changed here. Your current email is unchanged.",
                409,
                [
                    {
                        "field": "email",
                        "message": "Changing email requires verification.",
                    }
                ],
            )
    db.commit()
    db.refresh(account)
    return account


# ---------------------------------------------------------------------------
# Feedback
# ---------------------------------------------------------------------------


def create_feedback(db: Session, payload: FeedbackCreateRequest) -> FeedbackReceiptOut:
    feedback = Feedback(
        name=payload.name,
        email=payload.email,
        category=payload.category,
        message=payload.message,
        page_path=payload.page_path,
        status="new",
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return FeedbackReceiptOut(
        id=feedback.id,
        category=feedback.category,
        message=feedback.message,
        status=feedback.status,
        created_at=feedback.created_at,
    )
