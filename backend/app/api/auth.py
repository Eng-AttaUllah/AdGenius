"""Authentication API endpoints: email/username password login, sessions and Google OAuth."""

from __future__ import annotations

import ipaddress
from datetime import timedelta

from fastapi import APIRouter, Body, Depends, File, Query, Request, Response, UploadFile
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_auth, get_optional_auth
from app.config import get_settings
from app.database import get_db
from app.models import User
from app.services import auth_service, email_service, file_storage
from app.schemas.auth import (
    AuthConfigOut,
    ChangePasswordRequest,
    DevOutboxMessageOut,
    DevOutboxResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    ResendVerificationRequest,
    ResendVerificationResponse,
    ResetPasswordRequest,
    UserOut,
    VerifyEmailRequest,
)
from app.services.auth_service import AuthContext
from app.utils.errors import AppError
from app.utils.rate_limit import auth_rate_limit
from app.utils.security import PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, normalize_email

router = APIRouter(prefix="/auth", tags=["auth"])

OAUTH_STATE_COOKIE = "adgenius_oauth_state"
OAUTH_COOKIE_PATH = "/api/auth/google"


def _cookie_secure(request: Request) -> bool:
    settings = get_settings()
    if settings.session_cookie_secure is not None:
        return bool(settings.session_cookie_secure)
    forwarded_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
    return settings.is_production or request.url.scheme == "https" or forwarded_proto == "https"


def _set_session_cookie(
    response: Response,
    request: Request,
    raw_token: str,
    *,
    remember_me: bool,
) -> None:
    settings = get_settings()
    max_age = int(auth_service.session_ttl(remember_me=remember_me).total_seconds())
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        max_age=max_age,
        httponly=True,
        secure=_cookie_secure(request),
        samesite="lax",
        path="/",
    )


def _clear_session_cookie(response: Response, request: Request) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        secure=_cookie_secure(request),
        httponly=True,
        samesite="lax",
    )


def _issue_authenticated_session(
    db: Session,
    request: Request,
    response: Response,
    user: User,
    *,
    remember_me: bool,
) -> None:
    existing = auth_service.resolve_current_auth(db, request)
    if existing is not None:
        auth_service.revoke_session(db, existing.session)
    raw_token, _session = auth_service.create_session(
        db, user, remember_me=remember_me
    )
    _set_session_cookie(response, request, raw_token, remember_me=remember_me)


def _email_warning() -> str | None:
    if get_settings().email_delivery_configured:
        return None
    return (
        "Email delivery is not configured on this server. Set SMTP_HOST, "
        "SMTP_FROM_EMAIL and related SMTP variables in the backend environment "
        "to send verification and password-reset emails. For local testing only, "
        "set EMAIL_OUTBOX_ENABLED=true to use the local file outbox."
    )


def _is_loopback_host(host: str) -> bool:
    normalized = host.strip().strip("[]").lower()
    if normalized in {"localhost", "testclient"}:
        return True
    try:
        address = ipaddress.ip_address(normalized)
    except ValueError:
        return False
    if getattr(address, "ipv4_mapped", None) is not None:
        address = address.ipv4_mapped
    return address.is_loopback


def _is_local_outbox_request(request: Request) -> bool:
    hosts: list[str] = []
    if request.client and request.client.host:
        hosts.append(request.client.host)
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        hosts.append(forwarded.split(",", 1)[0].strip())
    return bool(hosts) and all(_is_loopback_host(host) for host in hosts)


@router.get("/config", response_model=AuthConfigOut)
def auth_config() -> AuthConfigOut:
    settings = get_settings()
    return AuthConfigOut(
        google_oauth_configured=settings.google_oauth_configured,
        email_delivery_configured=settings.email_delivery_configured,
        email_delivery_mode=settings.email_delivery_mode,
        password_min_length=PASSWORD_MIN_LENGTH,
        password_max_length=PASSWORD_MAX_LENGTH,
        session_cookie_name=settings.session_cookie_name,
    )


@router.get("/dev/email-outbox", response_model=DevOutboxResponse)
def dev_email_outbox(
    request: Request,
    email: str = Query(min_length=3, max_length=320),
) -> DevOutboxResponse:
    settings = get_settings()
    if not settings.local_email_outbox_enabled or not _is_local_outbox_request(request):
        raise AppError("NOT_FOUND", "The requested resource could not be found.", 404)
    try:
        normalized = normalize_email(email)
    except ValueError as exc:
        raise AppError(
            "VALIDATION_ERROR",
            "Enter a valid email address.",
            422,
            [{"field": "email", "message": "Enter a valid email address."}],
        ) from exc
    messages = email_service.get_outbox_messages(to_email=normalized, limit=5)
    return DevOutboxResponse(
        messages=[DevOutboxMessageOut(**message) for message in messages]
    )


@router.post("/register", response_model=UserOut, status_code=201)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    _rate: None = Depends(auth_rate_limit),
) -> UserOut:
    user = auth_service.register_user(db, payload)
    _issue_authenticated_session(db, request, response, user, remember_me=False)
    return auth_service.serialize_user(user)


@router.post("/login", response_model=UserOut)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    _rate: None = Depends(auth_rate_limit),
) -> UserOut:
    user = auth_service.authenticate_user(db, request, payload)
    _issue_authenticated_session(
        db, request, response, user, remember_me=payload.remember_me
    )
    return auth_service.serialize_user(user)


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    auth: AuthContext | None = Depends(get_optional_auth),
) -> MessageResponse:
    if auth is not None:
        auth_service.revoke_session(db, auth.session)
    _clear_session_cookie(response, request)
    return MessageResponse(message="You have been signed out.")


@router.get("/me", response_model=UserOut)
def me(auth: AuthContext = Depends(get_current_auth)) -> UserOut:
    return auth_service.serialize_user(auth.user)


@router.get("/google/login")
def google_login(
    request: Request,
    next: str = Query(default="/dashboard"),
    intent: str = Query(default="login"),
    db: Session = Depends(get_db),
    auth: AuthContext | None = Depends(get_optional_auth),
) -> RedirectResponse:
    normalized_intent = "link" if intent == "link" else "login"
    link_user_id: str | None = None
    if normalized_intent == "link":
        if auth is None:
            raise AppError(
                "UNAUTHENTICATED",
                "Sign in before linking a Google account.",
                401,
            )
        link_user_id = auth.user.id
    url, state_cookie = auth_service.start_google_oauth(
        intent=normalized_intent,
        next_path=next,
        link_user_id=link_user_id,
    )
    response = RedirectResponse(url=url, status_code=302)
    settings = get_settings()
    response.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=state_cookie,
        max_age=max(60, settings.oauth_state_ttl_minutes * 60),
        httponly=True,
        secure=_cookie_secure(request),
        samesite="lax",
        path=OAUTH_COOKIE_PATH,
    )
    return response


@router.get("/google/link")
def google_link(
    request: Request,
    next: str = Query(default="/settings"),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_current_auth),
) -> RedirectResponse:
    url, state_cookie = auth_service.start_google_oauth(
        intent="link",
        next_path=next,
        link_user_id=auth.user.id,
    )
    response = RedirectResponse(url=url, status_code=302)
    settings = get_settings()
    response.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=state_cookie,
        max_age=max(60, settings.oauth_state_ttl_minutes * 60),
        httponly=True,
        secure=_cookie_secure(request),
        samesite="lax",
        path=OAUTH_COOKIE_PATH,
    )
    return response


def _oauth_error_code(exc: AppError) -> str:
    mapping = {
        "GOOGLE_OAUTH_NOT_CONFIGURED": "google_not_configured",
        "ACCOUNT_LINK_REQUIRED": "account_link_required",
        "GOOGLE_EMAIL_UNVERIFIED": "google_email_unverified",
        "GOOGLE_ACCOUNT_CONFLICT": "google_account_conflict",
        "GOOGLE_ACCOUNT_IN_USE": "google_account_conflict",
        "GOOGLE_EMAIL_MISMATCH": "google_email_mismatch",
        "OAUTH_STATE_INVALID": "google_state_invalid",
        "GOOGLE_LINK_SESSION_MISMATCH": "google_link_session_mismatch",
        "GOOGLE_AUTH_FAILED": "google_auth_failed",
        "SESSION_SECRET_MISSING": "google_server_not_configured",
        "ACCOUNT_DISABLED": "account_disabled",
    }
    return mapping.get(exc.code, "google_auth_failed")


@router.get("/google/callback")
def google_callback(
    request: Request,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    settings = get_settings()
    frontend = settings.frontend_url.rstrip("/")
    response: RedirectResponse
    intent = "login"
    try:
        if not settings.google_oauth_configured:
            raise AppError(
                "GOOGLE_OAUTH_NOT_CONFIGURED",
                "Google sign-in is not configured on this server.",
                503,
            )
        raw_cookie = request.cookies.get(OAUTH_STATE_COOKIE)
        state_data = auth_service.verify_oauth_state_value(raw_cookie, state)
        intent = "link" if state_data.get("intent") == "link" else "login"
        if error:
            raise AppError(
                "GOOGLE_AUTH_CANCELLED",
                "Google sign-in was cancelled. Please try again.",
                400,
            )
        if not code:
            raise AppError(
                "GOOGLE_AUTH_FAILED",
                "Google didn't return an authorization code. Please try again.",
                400,
            )
        claims = auth_service.exchange_and_verify_google_code(
            code,
            str(state_data["code_verifier"]),
            str(state_data["nonce"]),
        )
        if intent == "link":
            current = auth_service.resolve_current_auth(db, request)
            expected_user_id = str(state_data.get("link_user_id") or "")
            if current is None or not expected_user_id or current.user.id != expected_user_id:
                raise AppError(
                    "GOOGLE_LINK_SESSION_MISMATCH",
                    "Your sign-in changed before Google linking finished. Sign in again and retry.",
                    401,
                )
            user = auth_service.link_google_account(db, current.user, claims)
            auth_service.revoke_session(db, current.session)
            raw_session, _session = auth_service.create_session(db, user, remember_me=False)
            response = RedirectResponse(
                url=f"{frontend}/settings?google_linked=1#account", status_code=302
            )
            _set_session_cookie(response, request, raw_session, remember_me=False)
        else:
            user = auth_service.authenticate_google_claims(db, claims)
            existing = auth_service.resolve_current_auth(db, request)
            if existing is not None:
                auth_service.revoke_session(db, existing.session)
            raw_session, _session = auth_service.create_session(db, user, remember_me=False)
            next_path = auth_service.safe_next_path(str(state_data.get("next") or "/dashboard"))
            response = RedirectResponse(url=f"{frontend}{next_path}", status_code=302)
            _set_session_cookie(response, request, raw_session, remember_me=False)
    except AppError as exc:
        code_value = (
            "google_cancelled"
            if exc.code == "GOOGLE_AUTH_CANCELLED"
            else _oauth_error_code(exc)
        )
        if intent == "link":
            response = RedirectResponse(
                url=f"{frontend}/settings?google_error={code_value}#account",
                status_code=302,
            )
        else:
            response = RedirectResponse(
                url=f"{frontend}/login?error={code_value}", status_code=302
            )
    except Exception:  # noqa: BLE001
        response = RedirectResponse(
            url=f"{frontend}/login?error=google_auth_failed", status_code=302
        )

    response.delete_cookie(
        key=OAUTH_STATE_COOKIE,
        path=OAUTH_COOKIE_PATH,
        secure=_cookie_secure(request),
        httponly=True,
        samesite="lax",
    )
    return response


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
    _rate: None = Depends(auth_rate_limit),
) -> ForgotPasswordResponse:
    auth_service.request_password_reset(db, payload.email)
    settings = get_settings()
    return ForgotPasswordResponse(
        message="If an account exists for that email, password reset instructions will be sent.",
        delivery_configured=settings.email_delivery_configured,
        warning=_email_warning(),
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
    _rate: None = Depends(auth_rate_limit),
) -> MessageResponse:
    auth_service.reset_password(
        db, raw_token=payload.token, new_password=payload.password
    )
    return MessageResponse(
        message="Your password has been reset. Sign in with your new password."
    )


@router.post("/verify-email", response_model=MessageResponse)
def verify_email(
    payload: VerifyEmailRequest,
    db: Session = Depends(get_db),
    _rate: None = Depends(auth_rate_limit),
) -> MessageResponse:
    auth_service.verify_email_token(db, payload.token)
    return MessageResponse(message="Your email address has been verified.")


@router.post("/resend-verification", response_model=ResendVerificationResponse)
def resend_verification(
    request: Request,
    payload: ResendVerificationRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    auth: AuthContext | None = Depends(get_optional_auth),
    _rate: None = Depends(auth_rate_limit),
) -> ResendVerificationResponse:
    settings = get_settings()
    if auth is not None:
        result = auth_service.resend_verification(db, user=auth.user)
        if result == "already_verified":
            return ResendVerificationResponse(
                message="Your email address is already verified.",
                delivery_configured=settings.email_delivery_configured,
            )
        if result == "sent":
            if settings.email_delivery_mode == "outbox":
                message = "Verification email captured in the local email outbox."
                warning = None
            elif settings.email_delivery_configured:
                message = "Verification email sent. Check your inbox."
                warning = None
            else:
                message = "A verification link was created, but email delivery is not configured."
                warning = _email_warning()
            return ResendVerificationResponse(
                message=message,
                delivery_configured=settings.email_delivery_configured,
                warning=warning,
            )
        return ResendVerificationResponse(
            message="We couldn't issue a verification email for this account.",
            delivery_configured=settings.email_delivery_configured,
            warning=_email_warning(),
        )

    if payload is None or not payload.email:
        raise AppError(
            "EMAIL_REQUIRED",
            "Enter the email address to resend verification.",
            422,
        )
    auth_service.resend_verification(db, email=payload.email)
    return ResendVerificationResponse(
        message="If an account with that email needs verification, a new verification link has been issued.",
        delivery_configured=settings.email_delivery_configured,
        warning=_email_warning(),
    )


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> MessageResponse:
    auth_service.change_password(db, auth.user, auth.session, payload)
    return MessageResponse(
        message="Your password has been changed. Other sessions have been signed out."
    )


@router.post("/google/unlink", response_model=UserOut)
def google_unlink(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> UserOut:
    user = auth_service.unlink_google_account(db, auth.user)
    return auth_service.serialize_user(user)


@router.post("/avatar", response_model=UserOut)
def upload_avatar(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> UserOut:
    previous = auth.user.profile_image
    rel_path = file_storage.save_profile_image(file, user_id=auth.user.id)
    try:
        auth.user.profile_image = rel_path
        db.commit()
        db.refresh(auth.user)
    except Exception:
        db.rollback()
        file_storage.delete_media(rel_path)
        raise
    if previous and previous != rel_path and previous.startswith("profiles/"):
        file_storage.delete_media(previous)
    return auth_service.serialize_user(auth.user)


@router.delete("/avatar", response_model=UserOut)
def delete_avatar(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
) -> UserOut:
    previous = auth.user.profile_image
    auth.user.profile_image = None
    db.commit()
    db.refresh(auth.user)
    if previous and previous.startswith("profiles/"):
        file_storage.delete_media(previous)
    return auth_service.serialize_user(auth.user)
