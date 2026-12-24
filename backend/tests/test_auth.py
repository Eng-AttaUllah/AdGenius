"""End-to-end backend authentication security tests.

Uses the isolated temporary SQLite database from conftest.py and mocks Google
token exchange and SMTP delivery; no network calls or real email are made.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.config import get_settings
from app.database import SessionLocal
from app.main import app
from app.models import AuthSession, AuthToken, User, utcnow
from app.services import auth_service, email_service
from app.utils import rate_limit as rate_limit_module
from app.utils.errors import AppError

PASSWORD = "CorrectHorse123"
EMAIL = "ada@example.com"


def _register(
    client: TestClient,
    *,
    email: str = EMAIL,
    password: str = PASSWORD,
    name: str = "Ada Lovelace",
    username: str | None = "ada",
    accept_terms: bool = True,
):
    payload = {
        "full_name": name,
        "email": email,
        "password": password,
        "confirm_password": password,
        "accept_terms": accept_terms,
    }
    if username is not None:
        payload["username"] = username
    return client.post("/api/auth/register", json=payload)


def _login(client: TestClient, *, email: str = EMAIL, password: str = PASSWORD, **extra):
    return client.post(
        "/api/auth/login",
        json={"email": email, "password": password, **extra},
    )


def _login_identifier(
    client: TestClient, *, identifier: str, password: str = PASSWORD, **extra
):
    return client.post(
        "/api/auth/login",
        json={"identifier": identifier, "password": password, **extra},
    )


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


@pytest.fixture()
def email_capture(monkeypatch):
    """Configure fake SMTP and capture verification/reset emails."""
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.test.local")
    monkeypatch.setattr(settings, "smtp_port", 2525)
    monkeypatch.setattr(settings, "smtp_from_email", "no-reply@test.local")
    captured: list[dict] = []

    def send_verification_email(*, to_email: str, full_name: str, token: str) -> None:
        captured.append(
            {"kind": "verify", "to": to_email, "full_name": full_name, "token": token}
        )

    def send_password_reset_email(*, to_email: str, full_name: str, token: str) -> None:
        captured.append(
            {"kind": "reset", "to": to_email, "full_name": full_name, "token": token}
        )

    monkeypatch.setattr(email_service, "send_verification_email", send_verification_email)
    monkeypatch.setattr(email_service, "send_password_reset_email", send_password_reset_email)
    return captured


# ---------------------------------------------------------------------------
# Registration, validation, hashing and cookies
# ---------------------------------------------------------------------------


def test_registration_validation_duplicates_and_safe_storage(anon_client):
    # Weak/mismatched passwords, missing terms and malformed email are rejected.
    weak = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Ada",
            "email": EMAIL,
            "password": "short1",
            "confirm_password": "short1",
            "accept_terms": True,
        },
    )
    assert weak.status_code == 422
    no_digit = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Ada",
            "email": EMAIL,
            "password": "OnlyLettersHere",
            "confirm_password": "OnlyLettersHere",
            "accept_terms": True,
        },
    )
    assert no_digit.status_code == 422
    mismatch = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Ada",
            "email": EMAIL,
            "password": PASSWORD,
            "confirm_password": "DifferentPass123",
            "accept_terms": True,
        },
    )
    assert mismatch.status_code == 422
    no_terms = _register(anon_client, accept_terms=False)
    assert no_terms.status_code == 422
    bad_email = _register(anon_client, email="not-an-email")
    assert bad_email.status_code == 422

    # Legacy-compatible request aliases are accepted.
    created = anon_client.post(
        "/api/auth/register",
        json={
            "display_name": "  Ada   Lovelace ",
            "username": "Ada.Lovelace",
            "email": "  ADA@Example.COM ",
            "password": PASSWORD,
            "password_confirmation": PASSWORD,
            "terms_accepted": True,
        },
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["email"] == "ada@example.com"
    assert body["display_name"] == "Ada Lovelace"
    assert body["username"] == "ada.lovelace"
    assert body["subscription_plan"] == "free"
    assert body["is_verified"] is False
    assert body["has_password"] is True
    assert body["google_linked"] is False
    assert body["linked_providers"] == ["email"]
    assert "password" not in body and "password_hash" not in body

    cookie = created.headers.get("set-cookie", "")
    assert "adgenius_session=" in cookie
    assert "httponly" in cookie.lower()
    assert "samesite=lax" in cookie.lower()
    assert "path=/" in cookie.lower()

    raw_session = anon_client.cookies.get("adgenius_session")
    assert raw_session and len(raw_session) > 30
    with SessionLocal() as db:
        user = db.scalar(select(User).where(func.lower(User.email) == "ada@example.com"))
        assert user is not None
        assert user.password_hash and user.password_hash.startswith("$argon2id$")
        assert PASSWORD not in user.password_hash
        assert user.auth_provider == "email"
        assert user.plan == "free"

        sessions = db.scalars(select(AuthSession).where(AuthSession.user_id == user.id)).all()
        assert len(sessions) == 1
        assert sessions[0].token_hash == _sha256(raw_session)
        assert sessions[0].token_hash != raw_session
        assert len(sessions[0].token_hash) == 64

        tokens = db.scalars(select(AuthToken).where(AuthToken.user_id == user.id)).all()
        assert len(tokens) == 1
        assert tokens[0].token_type == "email_verification"
        assert tokens[0].consumed_at is None
        assert len(tokens[0].token_hash) == 64

    # Duplicate email is case-insensitive and duplicate username is rejected.
    duplicate_email = _register(anon_client, email="ada@EXAMPLE.com", username="other")
    assert duplicate_email.status_code == 409
    assert duplicate_email.json()["detail"]["code"] == "EMAIL_IN_USE"
    duplicate_username = _register(
        anon_client, email="new@example.com", username="ADA.LOVELACE"
    )
    assert duplicate_username.status_code == 409
    assert duplicate_username.json()["detail"]["code"] == "USERNAME_IN_USE"

    # Same account can be registered without a username too.
    second = _register(
        anon_client,
        email="nouser@example.com",
        name="No Username",
        username=None,
    )
    assert second.status_code == 201, second.text
    assert second.json()["username"] is None


# ---------------------------------------------------------------------------
# Login, sessions, logout, throttling and generic errors
# ---------------------------------------------------------------------------


def test_login_logout_session_persistence_expiry_and_generic_errors(anon_client):
    assert _register(anon_client).status_code == 201
    assert anon_client.post("/api/auth/logout").status_code == 200
    assert anon_client.get("/api/auth/me").status_code == 401

    # Unknown email and wrong password produce the same generic error.
    unknown = _login(anon_client, email="nobody@example.com", password="SomePassword123")
    wrong = _login(anon_client, password="WrongPassword123")
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json()["detail"]["code"] == "INVALID_CREDENTIALS"
    assert wrong.json()["detail"]["code"] == "INVALID_CREDENTIALS"
    assert unknown.json()["detail"]["message"] == wrong.json()["detail"]["message"]

    # Email is normalized; session persists across requests.
    logged_in = _login(anon_client, email="  ADA@Example.com ", password=PASSWORD)
    assert logged_in.status_code == 200, logged_in.text
    assert logged_in.json()["email"] == EMAIL
    me = anon_client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == EMAIL
    raw_session = anon_client.cookies.get("adgenius_session")

    # New login rotates/revokes the previous session.
    second_login = _login(anon_client, remember_me=True)
    assert second_login.status_code == 200
    new_session = anon_client.cookies.get("adgenius_session")
    assert new_session != raw_session
    with SessionLocal() as db:
        old = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == _sha256(raw_session))
        )
        assert old is not None and old.revoked_at is not None
        current = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == _sha256(new_session))
        )
        assert current is not None and current.remember_me is True
        assert current.expires_at - current.created_at > timedelta(days=20)

    cookie_header = second_login.headers.get("set-cookie", "")
    assert "max-age=2592000" in cookie_header.lower()

    # Tampered cookie is rejected.
    anon_client.cookies.clear()
    anon_client.cookies.set("adgenius_session", "tampered-token")
    assert anon_client.get("/api/auth/me").status_code == 401
    anon_client.cookies.clear()
    anon_client.cookies.set("adgenius_session", new_session)

    # Expired sessions no longer authenticate.
    with SessionLocal() as db:
        session = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == _sha256(new_session))
        )
        session.expires_at = utcnow() - timedelta(seconds=5)
        db.commit()
    assert anon_client.get("/api/auth/me").status_code == 401

    # Fresh login, then logout revokes the DB session and clears the cookie.
    anon_client.cookies.clear()
    assert _login(anon_client).status_code == 200
    raw = anon_client.cookies.get("adgenius_session")
    logged_out = anon_client.post("/api/auth/logout")
    assert logged_out.status_code == 200
    assert "adgenius_session=" in logged_out.headers.get("set-cookie", "")
    assert anon_client.get("/api/auth/me").status_code == 401
    with SessionLocal() as db:
        revoked = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == _sha256(raw))
        )
        assert revoked is not None and revoked.revoked_at is not None

    # Disabled accounts cannot sign in.
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == EMAIL))
        user.is_active = False
        db.commit()
    disabled = _login(anon_client)
    assert disabled.status_code == 403
    assert disabled.json()["detail"]["code"] == "ACCOUNT_DISABLED"


def test_login_with_email_or_username(anon_client):
    assert _register(anon_client, username="ada").status_code == 201
    assert anon_client.post("/api/auth/logout").status_code == 200

    # Username login is normalized and case-insensitive.
    by_username = _login_identifier(
        anon_client, identifier="  ADA  ", password=PASSWORD
    )
    assert by_username.status_code == 200, by_username.text
    assert by_username.json()["email"] == EMAIL
    assert anon_client.post("/api/auth/logout").status_code == 200

    # Email login continues to work through the same identifier field.
    by_email = _login_identifier(
        anon_client, identifier="  ADA@Example.com ", password=PASSWORD
    )
    assert by_email.status_code == 200, by_email.text
    assert anon_client.post("/api/auth/logout").status_code == 200

    # The legacy email field remains accepted for compatibility.
    legacy = _login(anon_client, email="ada@example.com", password=PASSWORD)
    assert legacy.status_code == 200, legacy.text
    assert anon_client.post("/api/auth/logout").status_code == 200

    # Unknown usernames and emails produce the same generic error.
    unknown_username = _login_identifier(
        anon_client, identifier="missing_user", password="SomePassword123"
    )
    unknown_email = _login_identifier(
        anon_client, identifier="missing@example.com", password="SomePassword123"
    )
    assert unknown_username.status_code == unknown_email.status_code == 401
    assert unknown_username.json()["detail"]["code"] == "INVALID_CREDENTIALS"
    assert (
        unknown_username.json()["detail"]["message"]
        == unknown_email.json()["detail"]["message"]
    )

    invalid_identifier = _login_identifier(
        anon_client, identifier="not a username", password=PASSWORD
    )
    assert invalid_identifier.status_code == 422


def test_login_failure_throttle_and_auth_endpoint_rate_limit(anon_client, monkeypatch):
    assert _register(anon_client).status_code == 201
    assert anon_client.post("/api/auth/logout").status_code == 200

    for _ in range(5):
        failure = _login(anon_client, password="WrongPassword999")
        assert failure.status_code == 401
    blocked = _login(anon_client, password=PASSWORD)
    assert blocked.status_code == 429
    assert blocked.json()["detail"]["code"] == "RATE_LIMITED"

    # Coarse per-IP auth limiter blocks repeated endpoint attempts.
    monkeypatch.setattr(rate_limit_module._auth_limiter, "limit", 3)
    rate_limit_module.reset_auth_limits()
    for _ in range(3):
        assert anon_client.post(
            "/api/auth/forgot-password", json={"email": "someone@example.com"}
        ).status_code == 200
    limited = anon_client.post(
        "/api/auth/forgot-password", json={"email": "someone@example.com"}
    )
    assert limited.status_code == 429


# ---------------------------------------------------------------------------
# CSRF/origin protection, production cookies and secret requirements
# ---------------------------------------------------------------------------


def test_csrf_origin_protection_allows_trusted_and_blocks_untrusted(anon_client):
    payload = {"email": "someone@example.com"}
    no_headers = anon_client.post("/api/auth/forgot-password", json=payload)
    assert no_headers.status_code == 200

    trusted = anon_client.post(
        "/api/auth/forgot-password",
        json=payload,
        headers={"Origin": "http://localhost:3000"},
    )
    assert trusted.status_code == 200

    evil_origin = anon_client.post(
        "/api/auth/forgot-password",
        json=payload,
        headers={"Origin": "https://evil.example"},
    )
    assert evil_origin.status_code == 403
    assert evil_origin.json()["detail"]["code"] == "CSRF_ORIGIN_REJECTED"

    evil_referer = anon_client.post(
        "/api/auth/forgot-password",
        json=payload,
        headers={"Referer": "https://evil.example/steal"},
    )
    assert evil_referer.status_code == 403

    cross_site = anon_client.post(
        "/api/auth/forgot-password",
        json=payload,
        headers={"Sec-Fetch-Site": "cross-site"},
    )
    assert cross_site.status_code == 403

    # Safe methods are not blocked by the unsafe-method CSRF middleware.
    read_with_evil_origin = anon_client.get(
        "/api/auth/config", headers={"Origin": "https://evil.example"}
    )
    assert read_with_evil_origin.status_code == 200


def test_csrf_allows_configured_production_frontend_origin(anon_client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "frontend_url", "https://adgenius-blond.vercel.app/")
    monkeypatch.delenv("VERCEL_PROJECT_PRODUCTION_URL", raising=False)
    monkeypatch.delenv("VERCEL_BRANCH_URL", raising=False)
    monkeypatch.delenv("VERCEL_URL", raising=False)

    headers = {
        "Origin": "https://adgenius-blond.vercel.app",
        "X-Forwarded-Proto": "https",
    }
    payload = {"email": "someone@example.com"}
    trusted = anon_client.post(
        "/api/auth/forgot-password",
        json=payload,
        headers=headers,
    )
    assert trusted.status_code == 200

    evil = anon_client.post(
        "/api/auth/forgot-password",
        json=payload,
        headers={"Origin": "https://evil.example"},
    )
    assert evil.status_code == 403
    assert evil.json()["detail"]["code"] == "CSRF_ORIGIN_REJECTED"


def test_production_frontend_origin_can_register_and_login(anon_client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "frontend_url", "https://adgenius-blond.vercel.app")
    monkeypatch.setattr(settings, "session_secret", "test-session-secret")
    monkeypatch.delenv("VERCEL_PROJECT_PRODUCTION_URL", raising=False)
    monkeypatch.delenv("VERCEL_BRANCH_URL", raising=False)
    monkeypatch.delenv("VERCEL_URL", raising=False)

    headers = {
        "Origin": "https://adgenius-blond.vercel.app",
        "X-Forwarded-Proto": "https",
    }
    created = anon_client.post(
        "/api/auth/register",
        json={
            "full_name": "Production User",
            "username": "production_user",
            "email": "production.user@example.com",
            "password": PASSWORD,
            "confirm_password": PASSWORD,
            "accept_terms": True,
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text

    logged_in = anon_client.post(
        "/api/auth/login",
        json={"email": "production.user@example.com", "password": PASSWORD},
        headers=headers,
    )
    assert logged_in.status_code == 200, logged_in.text
    assert logged_in.json()["email"] == "production.user@example.com"


def test_allowed_frontend_origins_include_vercel_hosts(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "frontend_url", "https://adgenius-blond.vercel.app/")
    monkeypatch.setenv("VERCEL_PROJECT_PRODUCTION_URL", "adgenius-blond.vercel.app")
    monkeypatch.setenv("VERCEL_BRANCH_URL", "adgenius-git-main.vercel.app")
    monkeypatch.setenv("VERCEL_URL", "adgenius-preview-123.vercel.app")

    origins = settings.allowed_frontend_origins
    assert "https://adgenius-blond.vercel.app" in origins
    assert "https://adgenius-git-main.vercel.app" in origins
    assert "https://adgenius-preview-123.vercel.app" in origins
    assert "http://localhost:3000" not in origins
    assert "http://127.0.0.1:3000" not in origins


def test_production_secure_cookie_and_session_secret_requirement(anon_client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "session_secret", "")
    monkeypatch.setattr(settings, "google_client_id", "cid.apps.googleusercontent.com")
    monkeypatch.setattr(settings, "google_client_secret", "secret-value")

    created = _register(anon_client)
    assert created.status_code == 201, created.text
    cookie = created.headers.get("set-cookie", "").lower()
    assert "secure" in cookie
    assert "httponly" in cookie
    assert "samesite=lax" in cookie

    # Google state signing refuses to fall back to an ephemeral key in production.
    missing_secret = anon_client.get("/api/auth/google/login", follow_redirects=False)
    assert missing_secret.status_code == 503
    assert missing_secret.json()["detail"]["code"] == "SESSION_SECRET_MISSING"


# ---------------------------------------------------------------------------
# Email verification and password reset
# ---------------------------------------------------------------------------


def test_email_verification_hashed_single_use_resend_and_missing_smtp(anon_client):
    # Without SMTP configuration, resend clearly reports it was not delivered.
    assert _register(anon_client).status_code == 201
    config = anon_client.get("/api/auth/config").json()
    assert config["email_delivery_configured"] is False
    undelivered = anon_client.post("/api/auth/resend-verification")
    assert undelivered.status_code == 200
    assert undelivered.json()["delivery_configured"] is False
    assert undelivered.json()["warning"]

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == EMAIL))
        tokens = db.scalars(select(AuthToken).where(AuthToken.user_id == user.id)).all()
        assert user.is_verified is False
        # Register + resend each invalidated the prior token; only the latest is open.
        assert sum(1 for token in tokens if token.consumed_at is None) == 1
        assert all(len(token.token_hash) == 64 for token in tokens)


def test_local_email_outbox_verification_reset_and_dev_mailbox(
    anon_client, monkeypatch, tmp_path
):
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "smtp_from_email", "")
    monkeypatch.setattr(settings, "email_outbox_enabled", True)
    monkeypatch.setattr(settings, "email_outbox_dir", str(tmp_path / "outbox"))

    created = _register(anon_client)
    assert created.status_code == 201, created.text
    config = anon_client.get("/api/auth/config").json()
    assert config["email_delivery_configured"] is True
    assert config["email_delivery_mode"] == "outbox"

    outbox = anon_client.get("/api/auth/dev/email-outbox", params={"email": EMAIL})
    assert outbox.status_code == 200, outbox.text
    messages = outbox.json()["messages"]
    assert len(messages) == 1
    verification = messages[0]
    assert verification["to_email"] == EMAIL
    assert "Verify your AdGenius AI email address" in verification["subject"]
    verification_link = next(
        link for link in verification["links"] if "/verify-email?token=" in link
    )
    verification_token = parse_qs(urlsplit(verification_link).query)["token"][0]
    assert verification_token in verification["body"]

    files = list((tmp_path / "outbox").glob("*.json"))
    assert len(files) == 1
    assert os.stat(files[0]).st_mode & 0o777 == 0o600
    with SessionLocal() as db:
        token_row = db.scalar(
            select(AuthToken).where(AuthToken.token_hash == _sha256(verification_token))
        )
        assert token_row is not None
        assert token_row.token_hash != verification_token

    # The dev mailbox is not reachable through a non-local forwarded address.
    remote = anon_client.get(
        "/api/auth/dev/email-outbox",
        params={"email": EMAIL},
        headers={"x-forwarded-for": "203.0.113.10"},
    )
    assert remote.status_code == 404

    verified = anon_client.post(
        "/api/auth/verify-email", json={"token": verification_token}
    )
    assert verified.status_code == 200, verified.text
    assert anon_client.get("/api/auth/me").json()["is_verified"] is True

    forgot = anon_client.post("/api/auth/forgot-password", json={"email": EMAIL})
    assert forgot.status_code == 200, forgot.text
    assert forgot.json()["delivery_configured"] is True
    assert forgot.json()["warning"] is None
    outbox = anon_client.get("/api/auth/dev/email-outbox", params={"email": EMAIL})
    messages = outbox.json()["messages"]
    assert len(messages) == 2
    reset_message = messages[0]
    assert "Reset your AdGenius AI password" in reset_message["subject"]
    reset_link = next(
        link for link in reset_message["links"] if "/reset-password?token=" in link
    )
    reset_token = parse_qs(urlsplit(reset_link).query)["token"][0]

    new_password = "LocalOutboxReset456"
    reset = anon_client.post(
        "/api/auth/reset-password",
        json={
            "token": reset_token,
            "password": new_password,
            "confirm_password": new_password,
        },
    )
    assert reset.status_code == 200, reset.text
    assert anon_client.get("/api/auth/me").status_code == 401
    login = _login(anon_client, email=EMAIL, password=new_password)
    assert login.status_code == 200, login.text


def test_local_email_outbox_is_disabled_in_production(anon_client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "smtp_host", "")
    monkeypatch.setattr(settings, "smtp_from_email", "")
    monkeypatch.setattr(settings, "email_outbox_enabled", True)

    config = anon_client.get("/api/auth/config").json()
    assert settings.local_email_outbox_enabled is False
    assert config["email_delivery_configured"] is False
    assert config["email_delivery_mode"] == "none"
    response = anon_client.get("/api/auth/dev/email-outbox", params={"email": EMAIL})
    assert response.status_code == 404


def test_email_verification_delivery_mock_single_use_and_expiry(
    anon_client, email_capture, monkeypatch
):
    settings = get_settings()
    assert _register(anon_client).status_code == 201
    assert len(email_capture) == 1
    first_token = email_capture[0]["token"]
    assert email_capture[0]["to"] == EMAIL

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == EMAIL))
        token_row = db.scalar(
            select(AuthToken).where(AuthToken.token_hash == _sha256(first_token))
        )
        assert token_row is not None
        assert token_row.token_hash != first_token
        assert first_token not in token_row.token_hash

    # Resend invalidates the old token and sends a fresh one.
    resent = anon_client.post("/api/auth/resend-verification")
    assert resent.status_code == 200
    assert resent.json()["delivery_configured"] is True
    assert len(email_capture) == 2
    fresh_token = email_capture[1]["token"]
    assert fresh_token != first_token

    old_attempt = anon_client.post("/api/auth/verify-email", json={"token": first_token})
    assert old_attempt.status_code == 400
    assert old_attempt.json()["detail"]["code"] == "INVALID_OR_EXPIRED_TOKEN"

    verified = anon_client.post("/api/auth/verify-email", json={"token": fresh_token})
    assert verified.status_code == 200
    assert anon_client.get("/api/auth/me").json()["is_verified"] is True

    # Single-use: replaying the same token fails.
    replay = anon_client.post("/api/auth/verify-email", json={"token": fresh_token})
    assert replay.status_code == 400
    already = anon_client.post("/api/auth/resend-verification")
    assert already.status_code == 200
    assert "already verified" in already.json()["message"].lower()

    # Expired verification tokens are rejected.
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == EMAIL))
        raw = "expired-verification-token-value"
        db.add(
            AuthToken(
                user_id=user.id,
                token_hash=_sha256(raw),
                token_type="email_verification",
                expires_at=utcnow() - timedelta(minutes=1),
                created_at=utcnow(),
            )
        )
        user.is_verified = False
        db.commit()
    expired = anon_client.post("/api/auth/verify-email", json={"token": raw})
    assert expired.status_code == 400
    assert expired.json()["detail"]["code"] == "INVALID_OR_EXPIRED_TOKEN"


def test_password_reset_generic_response_hashed_single_use_revokes_sessions(
    anon_client, email_capture
):
    assert _register(anon_client).status_code == 201
    old_session = anon_client.cookies.get("adgenius_session")
    assert anon_client.get("/api/auth/me").status_code == 200

    unknown = anon_client.post(
        "/api/auth/forgot-password", json={"email": "missing@example.com"}
    )
    known = anon_client.post("/api/auth/forgot-password", json={"email": "ADA@EXAMPLE.COM"})
    assert unknown.status_code == known.status_code == 200
    assert unknown.json() == known.json()
    assert known.json()["delivery_configured"] is True

    reset_emails = [item for item in email_capture if item["kind"] == "reset"]
    assert len(reset_emails) == 1
    raw_reset = reset_emails[0]["token"]
    with SessionLocal() as db:
        token_row = db.scalar(
            select(AuthToken).where(AuthToken.token_hash == _sha256(raw_reset))
        )
        assert token_row is not None
        assert token_row.token_type == "password_reset"
        assert token_row.token_hash != raw_reset

    weak = anon_client.post(
        "/api/auth/reset-password",
        json={"token": raw_reset, "password": "weak1", "confirm_password": "weak1"},
    )
    assert weak.status_code == 422
    mismatch = anon_client.post(
        "/api/auth/reset-password",
        json={
            "token": raw_reset,
            "password": "NewPassword456",
            "confirm_password": "DifferentPass789",
        },
    )
    assert mismatch.status_code == 422

    new_password = "BrandNewPassword456"
    reset = anon_client.post(
        "/api/auth/reset-password",
        json={
            "token": raw_reset,
            "password": new_password,
            "confirm_password": new_password,
        },
    )
    assert reset.status_code == 200, reset.text

    # All existing sessions were revoked; old session cookie is now invalid.
    assert anon_client.get("/api/auth/me").status_code == 401
    with SessionLocal() as db:
        session = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == _sha256(old_session))
        )
        assert session is not None and session.revoked_at is not None

    # Single use.
    reuse = anon_client.post(
        "/api/auth/reset-password",
        json={
            "token": raw_reset,
            "password": "AnotherPassword789",
            "confirm_password": "AnotherPassword789",
        },
    )
    assert reuse.status_code == 400
    assert reuse.json()["detail"]["code"] == "INVALID_OR_EXPIRED_TOKEN"

    # New password works, old password does not.
    assert _login(anon_client, password=PASSWORD).status_code == 401
    assert _login(anon_client, password=new_password).status_code == 200


def test_password_reset_reports_missing_email_config(anon_client):
    assert _register(anon_client).status_code == 201
    response = anon_client.post("/api/auth/forgot-password", json={"email": EMAIL})
    assert response.status_code == 200
    body = response.json()
    assert body["delivery_configured"] is False
    assert body["warning"] and "SMTP" in body["warning"]


def test_change_password_requires_current_and_revokes_other_sessions(client):
    email = client.get("/api/auth/me").json()["email"]
    fixture_password = "TestPassword123"
    with TestClient(app, raise_server_exceptions=False) as other:
        assert _login(other, email=email, password=fixture_password).status_code == 200
        assert other.get("/api/auth/me").status_code == 200

        wrong_current = client.post(
            "/api/auth/change-password",
            json={
                "current_password": "WrongPassword123",
                "new_password": "UpdatedPassword456",
                "confirm_new_password": "UpdatedPassword456",
            },
        )
        assert wrong_current.status_code == 400
        assert wrong_current.json()["detail"]["code"] == "INVALID_CURRENT_PASSWORD"

        reused = client.post(
            "/api/auth/change-password",
            json={
                "current_password": fixture_password,
                "new_password": fixture_password,
                "confirm_new_password": fixture_password,
            },
        )
        assert reused.status_code == 422
        assert reused.json()["detail"]["code"] == "PASSWORD_REUSED"

        changed = client.post(
            "/api/auth/change-password",
            json={
                "current_password": fixture_password,
                "new_password": "UpdatedPassword456",
                "confirm_new_password": "UpdatedPassword456",
            },
        )
        assert changed.status_code == 200, changed.text

        # Current session remains valid; other session is revoked.
        assert client.get("/api/auth/me").status_code == 200
        assert other.get("/api/auth/me").status_code == 401
        assert _login(client, email=email, password="UpdatedPassword456").status_code == 200


def test_passwords_and_raw_tokens_are_not_logged(
    anon_client, email_capture, caplog
):
    caplog.set_level(logging.DEBUG)
    register_password = "VerySecretPass123"
    assert _register(anon_client, password=register_password).status_code == 201
    verify_token = next(item["token"] for item in email_capture if item["kind"] == "verify")
    assert anon_client.post(
        "/api/auth/forgot-password", json={"email": EMAIL}
    ).status_code == 200
    reset_token = next(item["token"] for item in email_capture if item["kind"] == "reset")
    log_text = "\n".join(record.getMessage() for record in caplog.records)
    assert register_password not in log_text
    assert verify_token not in log_text
    assert reset_token not in log_text


# ---------------------------------------------------------------------------
# Google OAuth 2.0 / OIDC (mocked token exchange/verification)
# ---------------------------------------------------------------------------


def _configure_google(monkeypatch, *, client_id: str = "cid.apps.googleusercontent.com"):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", client_id)
    monkeypatch.setattr(settings, "google_client_secret", "google-client-secret")
    monkeypatch.setattr(settings, "google_redirect_uri", "http://localhost:3000/api/auth/google/callback")
    monkeypatch.setattr(settings, "session_secret", "test-session-secret-for-signing-state")
    return settings


def _start_google(client: TestClient, *, next_path: str = "/dashboard", intent: str = "login"):
    response = client.get(
        "/api/auth/google/login",
        params={"next": next_path, "intent": intent},
        follow_redirects=False,
    )
    if response.status_code != 302:
        return response, {}, response.cookies.get("adgenius_oauth_state")
    location = response.headers["location"]
    query = parse_qs(urlsplit(location).query)
    return response, query, response.cookies.get("adgenius_oauth_state")


def _google_claims(**overrides):
    claims = {
        "sub": "google-sub-123",
        "email": "google.user@example.com",
        "email_verified": True,
        "name": "Google User",
        "picture": "https://lh3.googleusercontent.com/avatar.png",
        "iss": "https://accounts.google.com",
        "aud": "cid.apps.googleusercontent.com",
        "exp": 9999999999,
        "nonce": "unused-by-fake",
    }
    claims.update(overrides)
    return claims


def test_google_oauth_missing_configuration_is_reported(anon_client):
    config = anon_client.get("/api/auth/config").json()
    assert config["google_oauth_configured"] is False
    start = anon_client.get("/api/auth/google/login", follow_redirects=False)
    assert start.status_code == 503
    assert start.json()["detail"]["code"] == "GOOGLE_OAUTH_NOT_CONFIGURED"
    callback = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "abc", "state": "xyz"},
        follow_redirects=False,
    )
    assert callback.status_code == 302
    assert "error=google_not_configured" in callback.headers["location"]


def test_google_oauth_login_creates_account_with_state_pkce_nonce_and_safe_next(
    anon_client, monkeypatch
):
    _configure_google(monkeypatch)
    assert anon_client.get("/api/auth/config").json()["google_oauth_configured"] is True

    start, query, state_cookie = _start_google(anon_client, next_path="https://evil.example")
    assert start.status_code == 302
    location = urlsplit(start.headers["location"])
    assert location.netloc == "accounts.google.com"
    assert location.path == "/o/oauth2/v2/auth"
    for key in ("state", "nonce", "code_challenge"):
        assert key in query
        assert len(query[key][0]) >= 20
    # The PKCE verifier stays server-side inside the signed state cookie.
    assert "code_verifier" not in query
    assert query["client_id"][0] == "cid.apps.googleusercontent.com"
    assert query["redirect_uri"][0] == "http://localhost:3000/api/auth/google/callback"
    assert query["response_type"][0] == "code"
    assert query["scope"][0] == "openid email profile"
    assert query["code_challenge_method"][0] == "S256"
    assert "adgenius_oauth_state" in start.headers.get("set-cookie", "")
    state_cookie_header = start.headers.get("set-cookie", "").lower()
    assert "httponly" in state_cookie_header
    assert "path=/api/auth/google" in state_cookie_header
    assert state_cookie and "." in state_cookie
    assert query["state"][0] != query["nonce"][0]

    captured: dict[str, str] = {}

    def fake_exchange(code: str, code_verifier: str, nonce: str) -> dict:
        captured.update(code=code, verifier=code_verifier, nonce=nonce)
        return _google_claims()

    monkeypatch.setattr(auth_service, "exchange_and_verify_google_code", fake_exchange)

    callback = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "auth-code-123", "state": query["state"][0]},
        follow_redirects=False,
    )
    assert callback.status_code == 302
    # Open redirects in next are neutralized.
    assert callback.headers["location"] == "http://localhost:3000/dashboard"
    assert "adgenius_session=" in callback.headers.get("set-cookie", "")

    assert captured["code"] == "auth-code-123"
    assert len(captured["verifier"]) >= 43
    assert captured["nonce"] == query["nonce"][0]
    expected_challenge = (
        base64.urlsafe_b64encode(
            hashlib.sha256(captured["verifier"].encode("ascii")).digest()
        )
        .rstrip(b"=")
        .decode("ascii")
    )
    assert expected_challenge == query["code_challenge"][0]

    me = anon_client.get("/api/auth/me")
    assert me.status_code == 200
    user = me.json()
    assert user["email"] == "google.user@example.com"
    assert user["auth_provider"] == "google"
    assert user["linked_providers"] == ["google"]
    assert user["has_password"] is False
    assert user["google_linked"] is True
    assert user["is_verified"] is True
    assert user["subscription_plan"] == "free"

    with SessionLocal() as db:
        row = db.scalar(select(User).where(User.email == "google.user@example.com"))
        assert row is not None
        assert row.google_id == "google-sub-123"
        assert row.password_hash is None
        assert row.is_verified is True

    # Signing in again with the same Google sub reuses the same account.
    assert anon_client.post("/api/auth/logout").status_code == 200
    start2, query2, _cookie2 = _start_google(anon_client)
    callback2 = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "auth-code-456", "state": query2["state"][0]},
        follow_redirects=False,
    )
    assert callback2.status_code == 302
    assert anon_client.get("/api/auth/me").json()["id"] == user["id"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count(User.id))) == 1


def test_google_oauth_does_not_silently_merge_existing_email_or_unverified(
    anon_client, monkeypatch
):
    _configure_google(monkeypatch)
    assert _register(anon_client, email="existing@example.com", username="existing").status_code == 201
    assert anon_client.post("/api/auth/logout").status_code == 200

    start, query, _cookie = _start_google(anon_client)
    assert start.status_code == 302

    def fake_exchange(code: str, code_verifier: str, nonce: str) -> dict:
        return _google_claims(sub="different-google-sub", email="existing@example.com")

    monkeypatch.setattr(auth_service, "exchange_and_verify_google_code", fake_exchange)
    callback = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": query["state"][0]},
        follow_redirects=False,
    )
    assert callback.status_code == 302
    assert callback.headers["location"].endswith("login?error=account_link_required")
    assert anon_client.get("/api/auth/me").status_code == 401

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == "existing@example.com"))
        assert existing.google_id is None
        assert db.scalar(select(func.count(User.id))) == 1

    # Unverified Google email is mapped to a clear login error.
    start2, query2, _cookie2 = _start_google(anon_client)

    def fake_unverified(code: str, code_verifier: str, nonce: str) -> dict:
        raise AppError(
            "GOOGLE_EMAIL_UNVERIFIED",
            "Google hasn't verified this email address.",
            403,
        )

    monkeypatch.setattr(auth_service, "exchange_and_verify_google_code", fake_unverified)
    callback2 = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": query2["state"][0]},
        follow_redirects=False,
    )
    assert callback2.status_code == 302
    assert callback2.headers["location"].endswith("login?error=google_email_unverified")


def test_google_oauth_rejects_tampered_invalid_expired_state_and_cancel(
    anon_client, monkeypatch
):
    _configure_google(monkeypatch)
    start, query, state_cookie = _start_google(anon_client)
    assert start.status_code == 302

    # Tampered signed cookie.
    anon_client.cookies.clear()
    anon_client.cookies.set(
        "adgenius_oauth_state",
        state_cookie[:-3] + "bad",
        path="/api/auth/google",
    )
    tampered = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": query["state"][0]},
        follow_redirects=False,
    )
    assert tampered.status_code == 302
    assert tampered.headers["location"].endswith("login?error=google_state_invalid")
    anon_client.cookies.clear()

    # State mismatch.
    start2, query2, _cookie2 = _start_google(anon_client)
    assert start2.status_code == 302
    wrong_state = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": "not-the-state"},
        follow_redirects=False,
    )
    assert wrong_state.headers["location"].endswith("login?error=google_state_invalid")

    # Expired signed state.
    start3, query3, cookie3 = _start_google(anon_client)
    assert start3.status_code == 302
    encoded, signature = cookie3.split(".", 1)
    payload = json.loads(
        base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)).decode("utf-8")
    )
    expired_cookie = auth_service._sign_state({**payload, "exp": 1})
    anon_client.cookies.clear()
    anon_client.cookies.set(
        "adgenius_oauth_state", expired_cookie, path="/api/auth/google"
    )
    expired = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": query3["state"][0]},
        follow_redirects=False,
    )
    assert expired.headers["location"].endswith("login?error=google_state_invalid")
    anon_client.cookies.clear()

    # User cancels at Google.
    start4, query4, _cookie4 = _start_google(anon_client)
    assert start4.status_code == 302
    cancelled = anon_client.get(
        "/api/auth/google/callback",
        params={"error": "access_denied", "state": query4["state"][0]},
        follow_redirects=False,
    )
    assert cancelled.status_code == 302
    assert cancelled.headers["location"].endswith("login?error=google_cancelled")
    assert cancelled.headers["location"] == "http://localhost:3000/login?error=google_cancelled"


def test_google_account_link_and_unlink_rules(anon_client, monkeypatch):
    _configure_google(monkeypatch)
    assert _register(anon_client, email="link@example.com", username="linked").status_code == 201
    old_session = anon_client.cookies.get("adgenius_session")
    user_id = anon_client.get("/api/auth/me").json()["id"]

    # Email mismatch: don't link.
    start_bad, query_bad, _cookie_bad = _start_google(anon_client, intent="link")

    def fake_mismatch(code: str, code_verifier: str, nonce: str) -> dict:
        return _google_claims(sub="sub-link", email="someone.else@example.com")

    monkeypatch.setattr(auth_service, "exchange_and_verify_google_code", fake_mismatch)
    bad_callback = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": query_bad["state"][0]},
        follow_redirects=False,
    )
    assert bad_callback.status_code == 302
    assert "google_error=google_email_mismatch" in bad_callback.headers["location"]
    with SessionLocal() as db:
        assert db.get(User, user_id).google_id is None

    # Matching verified Google email links while authenticated.
    start, query, _cookie = _start_google(anon_client, intent="link")

    def fake_match(code: str, code_verifier: str, nonce: str) -> dict:
        return _google_claims(sub="sub-link", email="LINK@Example.com", name="Ignored")

    monkeypatch.setattr(auth_service, "exchange_and_verify_google_code", fake_match)
    linked = anon_client.get(
        "/api/auth/google/callback",
        params={"code": "code", "state": query["state"][0]},
        follow_redirects=False,
    )
    assert linked.status_code == 302
    assert linked.headers["location"] == "http://localhost:3000/settings?google_linked=1#account"

    me = anon_client.get("/api/auth/me").json()
    assert me["google_linked"] is True
    assert me["is_verified"] is True
    assert me["auth_provider"] == "both"
    assert set(me["linked_providers"]) == {"email", "google"}
    assert anon_client.cookies.get("adgenius_session") != old_session
    with SessionLocal() as db:
        old = db.scalar(
            select(AuthSession).where(AuthSession.token_hash == _sha256(old_session))
        )
        assert old is not None and old.revoked_at is not None

    # Unlink succeeds because a password remains.
    unlinked = anon_client.post("/api/auth/google/unlink")
    assert unlinked.status_code == 200, unlinked.text
    assert unlinked.json()["google_linked"] is False
    assert unlinked.json()["auth_provider"] == "email"
    assert unlinked.json()["linked_providers"] == ["email"]

    # Linking while unauthenticated is rejected; the dedicated endpoint is protected too.
    assert anon_client.post("/api/auth/logout").status_code == 200
    unauth_link = anon_client.get(
        "/api/auth/google/login", params={"intent": "link"}, follow_redirects=False
    )
    assert unauth_link.status_code == 401
    assert anon_client.get("/api/auth/google/link", follow_redirects=False).status_code == 401

    # A Google-only account cannot unlink its only sign-in method.
    with TestClient(app, raise_server_exceptions=False) as google_client:
        start_g, query_g, _ = _start_google(google_client)

        def fake_new_google(code: str, code_verifier: str, nonce: str) -> dict:
            return _google_claims(sub="only-google-sub", email="googleonly@example.com")

        monkeypatch.setattr(auth_service, "exchange_and_verify_google_code", fake_new_google)
        created = google_client.get(
            "/api/auth/google/callback",
            params={"code": "code", "state": query_g["state"][0]},
            follow_redirects=False,
        )
        assert created.status_code == 302
        assert google_client.get("/api/auth/me").json()["has_password"] is False

        blocked = google_client.post("/api/auth/google/unlink")
        assert blocked.status_code == 409
        assert blocked.json()["detail"]["code"] == "LAST_AUTH_METHOD"

        # An authenticated Google-only user can set a password from settings,
        # then unlink Google safely.
        set_password = google_client.post(
            "/api/auth/change-password",
            json={
                "new_password": "GoogleUserPass123",
                "confirm_new_password": "GoogleUserPass123",
            },
        )
        assert set_password.status_code == 200, set_password.text
        assert google_client.get("/api/auth/me").json()["has_password"] is True
        unlinked_google = google_client.post("/api/auth/google/unlink")
        assert unlinked_google.status_code == 200, unlinked_google.text
        assert unlinked_google.json()["linked_providers"] == ["email"]


def test_verify_google_id_token_checks_aud_iss_expiry_nonce_and_email(
    monkeypatch
):
    _configure_google(monkeypatch)
    current: dict = {}

    def fake_verify(raw_token, request, audience=None):
        assert audience == "cid.apps.googleusercontent.com"
        return dict(current)

    monkeypatch.setattr(auth_service.google_id_token, "verify_oauth2_token", fake_verify)

    valid = _google_claims(nonce="expected-nonce")
    current.update(valid)
    claims = auth_service.verify_google_id_token("raw-id-token", "expected-nonce")
    assert claims["sub"] == "google-sub-123"

    cases = [
        ({"aud": "other-client"}, "GOOGLE_AUTH_FAILED"),
        ({"iss": "https://evil.example"}, "GOOGLE_AUTH_FAILED"),
        ({"exp": 1}, "GOOGLE_AUTH_FAILED"),
        ({"nonce": "other-nonce"}, "OAUTH_STATE_INVALID"),
        ({"email_verified": False}, "GOOGLE_EMAIL_UNVERIFIED"),
        ({"sub": ""}, "GOOGLE_AUTH_FAILED"),
    ]
    for overrides, expected_code in cases:
        claims = _google_claims(**{**{"nonce": "expected-nonce"}, **overrides})
        current.clear()
        current.update(claims)
        with pytest.raises(AppError) as exc:
            auth_service.verify_google_id_token("raw-id-token", "expected-nonce")
        assert exc.value.code == expected_code, overrides

    def failing_verify(*args, **kwargs):
        raise ValueError("bad signature")

    monkeypatch.setattr(auth_service.google_id_token, "verify_oauth2_token", failing_verify)
    with pytest.raises(AppError) as exc:
        auth_service.verify_google_id_token("bad-token", "expected-nonce")
    assert exc.value.code == "GOOGLE_AUTH_FAILED"


def test_oauth_redirect_helper_rejects_open_redirects():
    assert auth_service.safe_next_path("/settings?tab=account#account") == (
        "/settings?tab=account#account"
    )
    for candidate in (
        None,
        "",
        "https://evil.example",
        "//evil.example",
        "/\\evil.example",
        "/dashboard\r\nLocation: https://evil.example",
        "/api/auth/logout",
    ):
        assert auth_service.safe_next_path(candidate) == "/dashboard"
