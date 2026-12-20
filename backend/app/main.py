"""AdGenius AI FastAPI application entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import __version__
from app.api import account, ads, business, favorites, feedback, health, projects, trash, uploads
from app.config import get_settings
from app.database import init_db
from app.services.file_storage import ensure_storage_dirs, storage_root
from app.utils.errors import AppError

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

settings = get_settings()
ensure_storage_dirs()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    ensure_storage_dirs()
    yield


app = FastAPI(
    title=settings.app_name,
    version=__version__,
    description="AI-powered advertising platform backend.",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

_origins = []
for origin in (
    settings.frontend_url.rstrip("/"),
    "http://localhost:3000",
    "http://127.0.0.1:3000",
):
    if origin and origin not in _origins:
        _origins.append(origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _error_response(status_code: int, code: str, message: str, fields: list | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detail": {"code": code, "message": message, "fields": fields or []}},
    )


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    return _error_response(exc.status_code, exc.code, exc.message, exc.fields)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    fields = []
    for error in exc.errors():
        location = [str(part) for part in error.get("loc", ()) if part not in {"body", "query", "path"}]
        message = str(error.get("msg", "Invalid value")).removeprefix("Value error, ")
        fields.append({"field": ".".join(location) or "request", "message": message})
    first = fields[0]["message"] if fields else "Please check the submitted information and try again."
    return _error_response(422, "VALIDATION_ERROR", first, fields)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, dict):
        message = str(detail.get("message") or "Request failed.")
        code = str(detail.get("code") or "HTTP_ERROR")
    else:
        message = str(detail or "Request failed.")
        code = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "METHOD_NOT_ALLOWED",
            409: "CONFLICT",
            413: "PAYLOAD_TOO_LARGE",
            422: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
        }.get(exc.status_code, "HTTP_ERROR")
        if exc.status_code == 404 and message == "Not Found":
            message = "The requested resource could not be found."
        elif exc.status_code == 405:
            message = "That action is not supported for this endpoint."
    return _error_response(exc.status_code, code, message)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled server error: %s", exc)
    return _error_response(
        500,
        "INTERNAL_ERROR",
        "Something went wrong on the server. Please try again.",
    )


@app.get("/", include_in_schema=False)
def root() -> dict[str, str]:
    return {
        "name": settings.app_name,
        "version": __version__,
        "docs": "/api/docs",
        "health": "/api/health",
    }


app.include_router(health.router, prefix="/api")
app.include_router(projects.router, prefix="/api")
app.include_router(uploads.router, prefix="/api")
app.include_router(business.router, prefix="/api")
app.include_router(ads.router, prefix="/api")
app.include_router(favorites.router, prefix="/api")
app.include_router(trash.router, prefix="/api")
app.include_router(account.router, prefix="/api")
app.include_router(feedback.router, prefix="/api")

# Serve uploaded and generated media. Paths are random ids and validated on
# write; the frontend references them via the Next.js /media rewrite.
app.mount("/media", StaticFiles(directory=str(storage_root())), name="media")
