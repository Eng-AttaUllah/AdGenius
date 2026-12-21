"""Project listing, creation, retrieval and deletion."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database import get_db
from app.models import Project, User, utcnow
from app.schemas.ad import ProjectCreate, ProjectDetail, ProjectSummary
from app.services.serializers import serialize_project_detail, serialize_project_summary
from app.utils.errors import AppError, NotFoundError
from app.utils.text import clean_text, title_from_url
from app.utils.url_safety import validate_public_url

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=list[ProjectSummary])
def list_projects(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ProjectSummary]:
    projects = db.scalars(
        select(Project)
        .where(
            Project.owner_id == user.id,
            Project.deleted_at.is_(None),
        )
        .order_by(Project.updated_at.desc())
    ).all()
    return [serialize_project_summary(project) for project in projects]


@router.post("", response_model=ProjectDetail, status_code=201)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectDetail:
    website_url = None
    if payload.source == "url":
        if not payload.website_url:
            raise AppError("INVALID_URL", "Enter a website URL to create a website project.", 422)
        website_url = validate_public_url(payload.website_url)
    name = clean_text(payload.name or "")
    if not name:
        name = title_from_url(website_url) if website_url else "New project"
    project = Project(
        owner_id=user.id,
        name=name[:200],
        source=payload.source,
        website_url=website_url,
        status="draft",
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return serialize_project_detail(project)


@router.get("/{project_id}", response_model=ProjectDetail)
def get_project(
    project_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ProjectDetail:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == user.id)
    )
    if not project or project.deleted_at is not None:
        raise NotFoundError("That project could not be found.")
    return serialize_project_detail(project)


@router.delete("/{project_id}")
def delete_project(
    project_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    project = db.scalar(
        select(Project).where(Project.id == project_id, Project.owner_id == user.id)
    )
    if not project or project.deleted_at is not None:
        raise NotFoundError("That project could not be found.")
    project.deleted_at = utcnow()
    db.commit()
    return {"message": "Project moved to Trash. You can restore it from Trash."}
