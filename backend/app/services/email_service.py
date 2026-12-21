"""Configurable SMTP delivery for verification and password-reset links."""

from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage
from urllib.parse import quote

from app.config import get_settings
from app.utils.errors import AppError

logger = logging.getLogger(__name__)


class EmailDeliveryError(Exception):
    """Raised internally when a configured SMTP provider cannot deliver mail."""


def _link(path: str, token: str) -> str:
    settings = get_settings()
    base = settings.frontend_url.rstrip("/")
    return f"{base}{path}?token={quote(token, safe='')}"


def send_email(*, to_email: str, subject: str, body: str) -> None:
    """Send a plain-text transactional email through the configured SMTP server."""
    settings = get_settings()
    if not settings.email_delivery_configured:
        raise AppError(
            "EMAIL_NOT_CONFIGURED",
            "Email delivery is not configured on this server. Set SMTP_HOST and SMTP_FROM_EMAIL to enable email delivery.",
            503,
        )

    host = settings.smtp_host.strip()
    port = int(settings.smtp_port)
    sender = settings.smtp_from_email.strip()
    sender_name = settings.smtp_from_name.strip() or settings.app_name

    message = EmailMessage()
    message["From"] = f"{sender_name} <{sender}>"
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)

    try:
        if settings.smtp_use_ssl:
            server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=15)
        else:
            server = smtplib.SMTP(host, port, timeout=15)
        with server:
            if settings.smtp_use_tls and not settings.smtp_use_ssl:
                server.starttls()
            if settings.smtp_username.strip():
                server.login(settings.smtp_username.strip(), settings.smtp_password)
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        logger.warning("SMTP delivery failed for %s: %s", host, type(exc).__name__)
        raise EmailDeliveryError("The verification email could not be delivered.") from exc


def send_verification_email(*, to_email: str, full_name: str, token: str) -> None:
    link = _link("/verify-email", token)
    greeting = f"Hi {full_name.strip() or 'there'},"
    send_email(
        to_email=to_email,
        subject="Verify your AdGenius AI email address",
        body=(
            f"{greeting}\n\n"
            "Please verify your email address to finish setting up your AdGenius AI account:\n"
            f"{link}\n\n"
            "This link expires in 24 hours and can only be used once. "
            "If you didn't create this account, you can ignore this email.\n"
        ),
    )


def send_password_reset_email(*, to_email: str, full_name: str, token: str) -> None:
    link = _link("/reset-password", token)
    greeting = f"Hi {full_name.strip() or 'there'},"
    send_email(
        to_email=to_email,
        subject="Reset your AdGenius AI password",
        body=(
            f"{greeting}\n\n"
            "We received a request to reset your AdGenius AI password. "
            "Use this single-use link to choose a new password:\n"
            f"{link}\n\n"
            "This link expires in 60 minutes. If you didn't request a password reset, "
            "you can ignore this email; your password will stay the same.\n"
        ),
    )
