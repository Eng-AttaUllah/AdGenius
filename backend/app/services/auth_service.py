"""Authentication, sessions, email tokens and Google OAuth workflows."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuthSession, AuthToken, User, utcnow
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    UserOut,
)
from app.services import email_service
from app.utils.errors import AppError
from app.utils.rate_limit import (
    assert_login_not_limited,
    clear_login_failures,
    record_login_failure,
)
from app.utils.security import (
    normalize_email,
    normalize_login_identifier,
    normalize_username,
    validate_password_strength,
)
from app.utils.text import clean_text

logger = logging.getLogger(__name__)

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}

TOKEN_EMAIL_VERIFICATION = "email_verification"
TOKEN_PASSWORD_RESET = "password_reset"

# Argon2id with memory-hard settings. Only hashes are ever persisted or returned.
_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
)
_DUMMY_HASH = _password_hasher.hash("adgenius-timing-equalizer-not-a-real-password")
_EPHEMERAL_SESSION_SECRET = secrets.token_urlsafe(48)


@dataclass(frozen=True)
class AuthContext:
    user: User
    session: AuthSession


# ---------------------------------------------------------------------------
# Password and token primitives
# ---------------------------------------------------------------------------


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    if not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError, ValueError):
        return False
    except Exception:  # noqa: BLE001
        logger.exception("Unexpected password verification failure")
        return False


def _dummy_password_check(password: str) -> None:
    """Spend comparable hashing work when an email has no account/password."""
    try:
        _password_hasher.verify(_DUMMY_HASH, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError, ValueError):
        pass
    except Exception:  # noqa: BLE001
        pass


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _new_token() -> str:
    return secrets.token_urlsafe(32)


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _is_expired(value: datetime | None, *, now: datetime | None = None) -> bool:
    if value is None:
        return True
    current = now or utcnow()
    return (_as_utc(value) or current) <= current


# ---------------------------------------------------------------------------
# Serialization
# ---------------------------------------------------------------------------


def linked_providers(user: User) -> list[str]:
    providers: list[str] = []
    if user.password_hash:
        providers.append("email")
    if user.google_id:
        providers.append("google")
    return providers


def profile_image_url(value: str | None) -> str | None:
    if not value:
        return None
    if value.startswith(("http://", "https://", "/")):
        return value
    return f"/media/{value.lstrip('/')}"


def serialize_user(user: User) -> UserOut:
    name = user.display_name or user.email or "Account"
    return UserOut(
        id=user.id,
        email=user.email or "",
        full_name=name,
        display_name=name,
        username=user.username,
        profile_image=profile_image_url(user.profile_image),
        auth_provider=user.auth_provider or "email",
        is_verified=bool(user.is_verified),
        is_active=bool(user.is_active),
        subscription_plan=user.plan or "free",
        linked_providers=linked_providers(user),
        google_linked=bool(user.google_id),
        has_password=bool(user.password_hash),
        created_at=user.created_at,
        updated_at=user.updated_at or user.created_at,
    )


# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------


def session_ttl(*, remember_me: bool) -> timedelta:
    settings = get_settings()
    if remember_me:
        return timedelta(days=max(1, settings.remember_me_ttl_days))
    return timedelta(hours=max(1, settings.session_ttl_hours))


def create_session(
    db: Session, user: User, *, remember_me: bool = False
) -> tuple[str, AuthSession]:
    raw_token = _new_token()
    now = utcnow()
    session = AuthSession(
        user_id=user.id,
        token_hash=_hash_token(raw_token),
        remember_me=bool(remember_me),
        expires_at=now + session_ttl(remember_me=remember_me),
        created_at=now,
        last_seen_at=now,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return raw_token, session


def resolve_current_auth(db: Session, request: Request) -> AuthContext | None:
    cookie_name = get_settings().session_cookie_name
    raw_token = request.cookies.get(cookie_name)
    if not raw_token or len(raw_token) > 512:
        return None
    session = db.scalar(
        select(AuthSession).where(AuthSession.token_hash == _hash_token(raw_token))
    )
    if session is None or session.revoked_at is not None or _is_expired(session.expires_at):
        return None
    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        return None
    return AuthContext(user=user, session=session)


def revoke_session(db: Session, session: AuthSession) -> None:
    if session.revoked_at is None:
        session.revoked_at = utcnow()
        db.commit()


def revoke_request_session(db: Session, request: Request) -> None:
    context = resolve_current_auth(db, request)
    if context is not None:
        revoke_session(db, context.session)


def revoke_all_user_sessions(
    db: Session, user_id: str, *, except_session_id: str | None = None
) -> None:
    now = utcnow()
    sessions = db.scalars(
        select(AuthSession).where(
            AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None)
        )
    ).all()
    changed = False
    for session in sessions:
        if except_session_id and session.id == except_session_id:
            continue
        session.revoked_at = now
        changed = True
    if changed:
        db.commit()


# ---------------------------------------------------------------------------
# Email verification / password reset tokens
# ---------------------------------------------------------------------------


def _issue_token(
    db: Session, user: User, token_type: str, ttl: timedelta
) -> str:
    now = utcnow()
    previous = db.scalars(
        select(AuthToken).where(
            AuthToken.user_id == user.id,
            AuthToken.token_type == token_type,
            AuthToken.consumed_at.is_(None),
        )
    ).all()
    for item in previous:
        item.consumed_at = now
    raw_token = _new_token()
    db.add(
        AuthToken(
            user_id=user.id,
            token_hash=_hash_token(raw_token),
            token_type=token_type,
            expires_at=now + ttl,
            created_at=now,
        )
    )
    db.flush()
    return raw_token


def _deliver_verification_email(user: User, raw_token: str) -> None:
    if not get_settings().email_delivery_configured or not user.email:
        return
    try:
        email_service.send_verification_email(
            to_email=user.email,
            full_name=user.display_name or "",
            token=raw_token,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "Verification email could not be sent for user %s: %s",
            user.id,
            type(exc).__name__,
        )


def _deliver_password_reset_email(user: User, raw_token: str) -> None:
    if not get_settings().email_delivery_configured or not user.email:
        return
    try:
        email_service.send_password_reset_email(
            to_email=user.email,
            full_name=user.display_name or "",
            token=raw_token,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "Password reset email could not be sent for user %s: %s",
            user.id,
            type(exc).__name__,
        )


def _find_user_by_email(db: Session, email: str) -> User | None:
    normalized = normalize_email(email)
    return db.scalar(select(User).where(func.lower(User.email) == normalized))


def _find_user_by_identifier(db: Session, identifier: str) -> User | None:
    if "@" in identifier:
        return _find_user_by_email(db, identifier)
    return db.scalar(select(User).where(func.lower(User.username) == identifier))


def register_user(db: Session, payload: RegisterRequest) -> User:
    email = normalize_email(payload.email)
    username = normalize_username(payload.username)
    if payload.password != payload.confirm_password:
        raise AppError("PASSWORD_MISMATCH", "Passwords do not match.", 422)
    validate_password_strength(payload.password)

    if db.scalar(select(User.id).where(func.lower(User.email) == email)) is not None:
        raise AppError(
            "EMAIL_IN_USE",
            "An account with this email already exists. Sign in instead.",
            409,
            [{"field": "email", "message": "An account with this email already exists."}],
        )
    if username and db.scalar(
        select(User.id).where(func.lower(User.username) == username)
    ) is not None:
        raise AppError(
            "USERNAME_IN_USE",
            "That username is already taken. Please try another one.",
            409,
            [{"field": "username", "message": "That username is already taken."}],
        )

    user = User(
        email=email,
        username=username,
        display_name=payload.full_name.strip()[:120],
        password_hash=hash_password(payload.password),
        auth_provider="email",
        is_verified=False,
        is_active=True,
        plan="free",
    )
    db.add(user)
    db.flush()

    settings = get_settings()
    raw_token = _issue_token(
        db,
        user,
        TOKEN_EMAIL_VERIFICATION,
        timedelta(hours=max(1, settings.email_verification_ttl_hours)),
    )
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AppError(
            "EMAIL_IN_USE",
            "An account with this email already exists. Sign in instead.",
            409,
        ) from exc
    db.refresh(user)
    _deliver_verification_email(user, raw_token)
    return user


def authenticate_user(db: Session, request: Request, payload: LoginRequest) -> User:
    identifier = normalize_login_identifier(payload.identifier)
    assert_login_not_limited(request, identifier)
    user = _find_user_by_identifier(db, identifier)

    if user is None or not user.password_hash:
        _dummy_password_check(payload.password)
        record_login_failure(request, identifier)
        raise AppError(
            "INVALID_CREDENTIALS",
            "Incorrect email or username, or password.",
            401,
        )

    if not verify_password(user.password_hash, payload.password):
        record_login_failure(request, identifier)
        raise AppError(
            "INVALID_CREDENTIALS",
            "Incorrect email or username, or password.",
            401,
        )

    if not user.is_active:
        record_login_failure(request, identifier)
        raise AppError(
            "ACCOUNT_DISABLED",
            "This account is disabled. Please contact support.",
            403,
        )

    clear_login_failures(request, identifier)
    return user


def verify_email_token(db: Session, raw_token: str) -> User:
    token = db.scalar(
        select(AuthToken).where(
            AuthToken.token_hash == _hash_token(raw_token.strip()),
            AuthToken.token_type == TOKEN_EMAIL_VERIFICATION,
        )
    )
    if token is None or token.consumed_at is not None or _is_expired(token.expires_at):
        raise AppError(
            "INVALID_OR_EXPIRED_TOKEN",
            "This verification link is invalid or has expired. Request a new one.",
            400,
        )
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise AppError(
            "INVALID_OR_EXPIRED_TOKEN",
            "This verification link is invalid or has expired. Request a new one.",
            400,
        )
    now = utcnow()
    user.is_verified = True
    all_tokens = db.scalars(
        select(AuthToken).where(
            AuthToken.user_id == user.id,
            AuthToken.token_type == TOKEN_EMAIL_VERIFICATION,
            AuthToken.consumed_at.is_(None),
        )
    ).all()
    for item in all_tokens:
        item.consumed_at = now
    db.commit()
    db.refresh(user)
    return user


def resend_verification(
    db: Session, *, user: User | None = None, email: str | None = None
) -> str:
    """Issue a fresh verification token when appropriate.

    Returns one of: ``already_verified``, ``sent``, ``ignored``. Callers must
    keep unauthenticated responses generic so account existence is not leaked.
    """
    target: User | None = user
    if target is None and email:
        try:
            target = _find_user_by_email(db, email)
        except ValueError:
            target = None
    if target is None or not target.is_active:
        return "ignored"
    if target.is_verified:
        return "already_verified"

    settings = get_settings()
    raw_token = _issue_token(
        db,
        target,
        TOKEN_EMAIL_VERIFICATION,
        timedelta(hours=max(1, settings.email_verification_ttl_hours)),
    )
    db.commit()
    _deliver_verification_email(target, raw_token)
    return "sent"


def request_password_reset(db: Session, email: str) -> None:
    """Generate and send a single-use reset token without revealing account existence."""
    try:
        normalized = normalize_email(email)
    except ValueError:
        return
    user = db.scalar(select(User).where(func.lower(User.email) == normalized))
    if user is None or not user.is_active:
        return
    settings = get_settings()
    raw_token = _issue_token(
        db,
        user,
        TOKEN_PASSWORD_RESET,
        timedelta(minutes=max(5, settings.password_reset_ttl_minutes)),
    )
    db.commit()
    _deliver_password_reset_email(user, raw_token)


def reset_password(db: Session, *, raw_token: str, new_password: str) -> User:
    token = db.scalar(
        select(AuthToken).where(
            AuthToken.token_hash == _hash_token(raw_token.strip()),
            AuthToken.token_type == TOKEN_PASSWORD_RESET,
        )
    )
    if token is None or token.consumed_at is not None or _is_expired(token.expires_at):
        raise AppError(
            "INVALID_OR_EXPIRED_TOKEN",
            "This password reset link is invalid or has expired. Request a new one.",
            400,
        )
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise AppError(
            "INVALID_OR_EXPIRED_TOKEN",
            "This password reset link is invalid or has expired. Request a new one.",
            400,
        )
    validate_password_strength(new_password)

    now = utcnow()
    user.password_hash = hash_password(new_password)
    user.auth_provider = "both" if user.google_id else "email"
    tokens = db.scalars(
        select(AuthToken).where(
            AuthToken.user_id == user.id,
            AuthToken.token_type == TOKEN_PASSWORD_RESET,
            AuthToken.consumed_at.is_(None),
        )
    ).all()
    for item in tokens:
        item.consumed_at = now
    db.commit()
    revoke_all_user_sessions(db, user.id)
    db.refresh(user)
    return user


def change_password(
    db: Session, user: User, session: AuthSession, payload: ChangePasswordRequest
) -> None:
    if user.password_hash:
        if not payload.current_password or not verify_password(
            user.password_hash, payload.current_password
        ):
            raise AppError(
                "INVALID_CURRENT_PASSWORD",
                "Your current password is incorrect.",
                400,
                [{"field": "current_password", "message": "Your current password is incorrect."}],
            )
    validate_password_strength(payload.new_password)
    if payload.new_password != payload.confirm_new_password:
        raise AppError("PASSWORD_MISMATCH", "New passwords do not match.", 422)
    if user.password_hash and verify_password(user.password_hash, payload.new_password):
        raise AppError(
            "PASSWORD_REUSED",
            "Choose a new password that is different from your current password.",
            422,
        )
    user.password_hash = hash_password(payload.new_password)
    user.auth_provider = "both" if user.google_id else "email"
    db.commit()
    revoke_all_user_sessions(db, user.id, except_session_id=session.id)
    db.refresh(user)


# ---------------------------------------------------------------------------
# Google OAuth 2.0 / OpenID Connect
# ---------------------------------------------------------------------------


def _session_secret_bytes() -> bytes:
    settings = get_settings()
    configured = settings.session_secret.strip()
    if configured:
        return configured.encode("utf-8")
    if settings.is_production:
        raise AppError(
            "SESSION_SECRET_MISSING",
            "SESSION_SECRET must be configured before Google sign-in can be used.",
            503,
        )
    return _EPHEMERAL_SESSION_SECRET.encode("utf-8")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(f"{value}{padding}")


def safe_next_path(value: str | None) -> str:
    if not value:
        return "/dashboard"
    candidate = value.strip()
    if (
        not candidate.startswith("/")
        or candidate.startswith("//")
        or "\\" in candidate
        or "\r" in candidate
        or "\n" in candidate
        or "://" in candidate
        or len(candidate) > 512
        or candidate.startswith("/api/")
    ):
        return "/dashboard"
    return candidate


def _sign_state(payload: dict) -> str:
    raw = _b64url_encode(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    )
    signature = hmac.new(
        _session_secret_bytes(), raw.encode("ascii"), hashlib.sha256
    ).digest()
    return f"{raw}.{_b64url_encode(signature)}"


def verify_oauth_state_value(raw_cookie: str | None, state: str | None) -> dict:
    failure = AppError(
        "OAUTH_STATE_INVALID",
        "Your Google sign-in session expired or was invalid. Please try again.",
        400,
    )
    if not raw_cookie or not state or "." not in raw_cookie:
        raise failure
    try:
        encoded, signature = raw_cookie.split(".", 1)
        expected = hmac.new(
            _session_secret_bytes(), encoded.encode("ascii"), hashlib.sha256
        ).digest()
        if not hmac.compare_digest(_b64url_decode(signature), expected):
            raise failure
        payload = json.loads(_b64url_decode(encoded).decode("utf-8"))
        if not isinstance(payload, dict):
            raise failure
        if not hmac.compare_digest(str(payload.get("state", "")), state):
            raise failure
        if int(payload.get("exp", 0)) <= int(time.time()):
            raise failure
        for key in ("nonce", "code_verifier", "next", "intent"):
            if not payload.get(key):
                raise failure
        return payload
    except AppError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise failure from exc


def start_google_oauth(
    *,
    intent: str = "login",
    next_path: str | None = "/dashboard",
    link_user_id: str | None = None,
) -> tuple[str, str]:
    """Return the Google authorization URL and the signed state cookie value."""
    settings = get_settings()
    if not settings.google_oauth_configured:
        raise AppError(
            "GOOGLE_OAUTH_NOT_CONFIGURED",
            "Google sign-in is not configured on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the backend environment.",
            503,
        )
    state = _new_token()
    nonce = _new_token()
    code_verifier = secrets.token_urlsafe(64)
    code_challenge = _b64url_encode(
        hashlib.sha256(code_verifier.encode("ascii")).digest()
    )
    normalized_intent = "link" if intent == "link" else "login"
    payload = {
        "v": 1,
        "state": state,
        "nonce": nonce,
        "code_verifier": code_verifier,
        "next": safe_next_path(next_path),
        "intent": normalized_intent,
        "link_user_id": link_user_id,
        "exp": int(time.time()) + max(1, settings.oauth_state_ttl_minutes) * 60,
    }
    params = {
        "client_id": settings.google_client_id.strip(),
        "redirect_uri": settings.resolved_google_redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}", _sign_state(payload)


def exchange_google_code(code: str, code_verifier: str) -> dict:
    settings = get_settings()
    if not settings.google_oauth_configured:
        raise AppError(
            "GOOGLE_OAUTH_NOT_CONFIGURED",
            "Google sign-in is not configured on this server.",
            503,
        )
    try:
        response = httpx.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id.strip(),
                "client_secret": settings.google_client_secret.strip(),
                "redirect_uri": settings.resolved_google_redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": code_verifier,
            },
            headers={"Accept": "application/json"},
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        logger.warning("Google token exchange request failed: %s", type(exc).__name__)
        raise AppError(
            "GOOGLE_AUTH_FAILED",
            "Google sign-in couldn't be completed. Please try again.",
            502,
        ) from exc
    if response.status_code != 200:
        logger.warning("Google token exchange rejected with status %s", response.status_code)
        raise AppError(
            "GOOGLE_AUTH_FAILED",
            "Google sign-in couldn't be completed. Please try again.",
            502,
        )
    try:
        body = response.json()
    except ValueError as exc:
        raise AppError(
            "GOOGLE_AUTH_FAILED",
            "Google sign-in couldn't be completed. Please try again.",
            502,
        ) from exc
    if not isinstance(body, dict):
        raise AppError(
            "GOOGLE_AUTH_FAILED",
            "Google sign-in couldn't be completed. Please try again.",
            502,
        )
    return body


def verify_google_id_token(raw_id_token: str, expected_nonce: str) -> dict:
    """Validate Google ID token signature, issuer, audience, expiry and nonce."""
    settings = get_settings()
    try:
        claims = google_id_token.verify_oauth2_token(
            raw_id_token,
            google_requests.Request(),
            audience=settings.google_client_id.strip(),
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("Google ID token rejected: %s", type(exc).__name__)
        raise AppError(
            "GOOGLE_AUTH_FAILED",
            "Google sign-in couldn't be verified. Please try again.",
            401,
        ) from exc

    if not isinstance(claims, dict):
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)
    issuer = str(claims.get("iss", ""))
    audience = claims.get("aud")
    expiration = claims.get("exp")
    nonce = str(claims.get("nonce", ""))
    if issuer not in GOOGLE_ISSUERS:
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)
    if audience != settings.google_client_id.strip():
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)
    if not isinstance(expiration, (int, float)) or expiration <= time.time():
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)
    if not hmac.compare_digest(nonce, expected_nonce):
        raise AppError("OAUTH_STATE_INVALID", "Google sign-in session verification failed. Please try again.", 401)
    if not claims.get("sub") or not claims.get("email"):
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)

    verified = claims.get("email_verified")
    if verified is not True and str(verified).lower() not in {"true", "1"}:
        raise AppError(
            "GOOGLE_EMAIL_UNVERIFIED",
            "Google hasn't verified this email address. Verify it with Google and try again.",
            403,
        )
    return claims


def exchange_and_verify_google_code(
    code: str, code_verifier: str, expected_nonce: str
) -> dict:
    token_body = exchange_google_code(code, code_verifier)
    raw_id_token = token_body.get("id_token")
    if not raw_id_token or not isinstance(raw_id_token, str):
        raise AppError(
            "GOOGLE_AUTH_FAILED",
            "Google didn't return an identity token. Please try again.",
            401,
        )
    return verify_google_id_token(raw_id_token, expected_nonce)


def _google_picture(claims: dict) -> str | None:
    picture = claims.get("picture")
    if isinstance(picture, str) and picture.startswith(("https://", "http://")):
        return picture[:2000]
    return None


def authenticate_google_claims(db: Session, claims: dict) -> User:
    sub = str(claims.get("sub", "")).strip()
    email = normalize_email(str(claims.get("email", "")))
    if not sub:
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)

    user = db.scalar(select(User).where(User.google_id == sub))
    if user is not None:
        if not user.is_active:
            raise AppError(
                "ACCOUNT_DISABLED",
                "This account is disabled. Please contact support.",
                403,
            )
        changed = False
        if not user.is_verified:
            user.is_verified = True
            changed = True
        picture = _google_picture(claims)
        if picture and not user.profile_image:
            user.profile_image = picture
            changed = True
        if changed:
            db.commit()
            db.refresh(user)
        return user

    # Never silently merge by email. Existing email/password accounts must sign
    # in and explicitly link Google from Account Settings.
    existing = db.scalar(select(User).where(func.lower(User.email) == email))
    if existing is not None:
        raise AppError(
            "ACCOUNT_LINK_REQUIRED",
            "An account with this email already exists. Sign in with your password, then connect Google in Account Settings.",
            409,
        )

    display_name = clean_text(str(claims.get("name") or ""))[:120] or email.split("@", 1)[0]
    new_user = User(
        email=email,
        display_name=display_name,
        username=None,
        password_hash=None,
        google_id=sub,
        auth_provider="google",
        profile_image=_google_picture(claims),
        is_verified=True,
        is_active=True,
        plan="free",
    )
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        existing_google = db.scalar(select(User).where(User.google_id == sub))
        if existing_google is not None:
            return existing_google
        raise AppError(
            "GOOGLE_ACCOUNT_CONFLICT",
            "This Google account couldn't be linked. Please try again.",
            409,
        ) from exc
    db.refresh(new_user)
    return new_user


def link_google_account(db: Session, user: User, claims: dict) -> User:
    sub = str(claims.get("sub", "")).strip()
    google_email = normalize_email(str(claims.get("email", "")))
    if not sub:
        raise AppError("GOOGLE_AUTH_FAILED", "Google sign-in couldn't be verified. Please try again.", 401)
    if not user.email or normalize_email(user.email) != google_email:
        raise AppError(
            "GOOGLE_EMAIL_MISMATCH",
            "Sign in with the Google account that uses this account's email address to link it.",
            409,
        )
    other = db.scalar(
        select(User).where(User.google_id == sub, User.id != user.id)
    )
    if other is not None:
        raise AppError(
            "GOOGLE_ACCOUNT_IN_USE",
            "That Google account is already linked to another AdGenius account.",
            409,
        )
    if user.google_id and user.google_id != sub:
        raise AppError(
            "GOOGLE_ACCOUNT_CONFLICT",
            "A different Google account is already linked. Unlink it before connecting another.",
            409,
        )
    changed = False
    if user.google_id != sub:
        user.google_id = sub
        changed = True
    if not user.is_verified:
        user.is_verified = True
        changed = True
    picture = _google_picture(claims)
    if picture and not user.profile_image:
        user.profile_image = picture
        changed = True
    user.auth_provider = "both" if user.password_hash else "google"
    changed = True
    if changed:
        db.commit()
        db.refresh(user)
    return user


def unlink_google_account(db: Session, user: User) -> User:
    if not user.google_id:
        raise AppError("GOOGLE_NOT_LINKED", "Google isn't linked to this account.", 400)
    if not user.password_hash:
        raise AppError(
            "LAST_AUTH_METHOD",
            "Set a password before unlinking Google so you don't lose access to your account. Use Forgot Password to set one.",
            409,
        )
    user.google_id = None
    user.auth_provider = "email"
    db.commit()
    db.refresh(user)
    return user
