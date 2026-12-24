"""Configurable SMTP delivery for verification and password-reset links."""

from __future__ import annotations

import json
import logging
import os
import re
import smtplib
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import quote

from app.config import get_settings
from app.utils.errors import AppError

logger = logging.getLogger(__name__)

OUTBOX_RETENTION = 100
_URL_PATTERN = re.compile(r"https?://[^\s<>()]+")


class EmailDeliveryError(Exception):
    """Raised internally when a configured delivery provider cannot send mail."""


def _link(path: str, token: str) -> str:
    settings = get_settings()
    base = settings.frontend_url.rstrip("/")
    return f"{base}{path}?token={quote(token, safe='')}"


def _extract_links(body: str) -> list[str]:
    links: list[str] = []
    for match in _URL_PATTERN.findall(body):
        link = match.rstrip(".,;:!?)]}")
        if link and link not in links:
            links.append(link)
    return links


def _outbox_directory() -> Path:
    folder = get_settings().email_outbox_path
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    return folder


def _write_outbox_message(
    *, to_email: str, sender_name: str, sender: str, subject: str, body: str
) -> Path:
    now = datetime.now(timezone.utc)
    message_id = uuid.uuid4().hex
    record = {
        "id": message_id,
        "created_at": now.isoformat(),
        "to_email": to_email,
        "from_email": f"{sender_name} <{sender}>",
        "subject": subject,
        "body": body,
        "links": _extract_links(body),
    }
    folder = _outbox_directory()
    destination = folder / f"{now.strftime('%Y%m%dT%H%M%S%fZ')}-{message_id}.json"
    temporary = destination.with_suffix(".tmp")
    try:
        temporary.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        try:
            os.chmod(temporary, 0o600)
        except OSError:
            pass
        os.replace(temporary, destination)
    except OSError as exc:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass
        logger.warning("Local email outbox write failed: %s", type(exc).__name__)
        raise EmailDeliveryError("The email could not be saved to the local outbox.") from exc

    for stale in sorted(folder.glob("*.json"), key=lambda path: path.name, reverse=True)[
        OUTBOX_RETENTION:
    ]:
        try:
            stale.unlink()
        except OSError:
            pass
    logger.info("Local email outbox captured a message: %s", destination.name)
    return destination


def get_outbox_messages(*, to_email: str, limit: int = 5) -> list[dict]:
    """Return recent local-outbox messages addressed to an email, newest first."""
    settings = get_settings()
    if not settings.local_email_outbox_enabled:
        return []
    folder = settings.email_outbox_path
    if not folder.is_dir():
        return []
    normalized = to_email.strip().lower()
    messages: list[dict] = []
    for path in sorted(folder.glob("*.json"), key=lambda item: item.name, reverse=True):
        if len(messages) >= max(1, min(limit, 20)):
            break
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not isinstance(record, dict):
            continue
        if str(record.get("to_email", "")).strip().lower() != normalized:
            continue
        raw_links = record.get("links")
        links = [str(link) for link in raw_links if isinstance(link, str)] if isinstance(raw_links, list) else []
        messages.append(
            {
                "id": str(record.get("id") or path.stem),
                "created_at": str(record.get("created_at") or ""),
                "to_email": str(record.get("to_email") or ""),
                "subject": str(record.get("subject") or ""),
                "body": str(record.get("body") or ""),
                "links": links,
            }
        )
    return messages


def send_email(*, to_email: str, subject: str, body: str) -> None:
    """Send a plain-text transactional email via SMTP or the local dev outbox."""
    settings = get_settings()
    if not settings.email_delivery_configured:
        raise AppError(
            "EMAIL_NOT_CONFIGURED",
            "Email delivery is not configured on this server. Set SMTP_HOST and SMTP_FROM_EMAIL to enable email delivery.",
            503,
        )

    sender_name = settings.smtp_from_name.strip() or settings.app_name
    if settings.email_delivery_mode == "outbox":
        sender = settings.smtp_from_email.strip() or "no-reply@adgenius.local"
        _write_outbox_message(
            to_email=to_email,
            sender_name=sender_name,
            sender=sender,
            subject=subject,
            body=body,
        )
        return

    host = settings.smtp_host.strip()
    port = int(settings.smtp_port)
    sender = settings.smtp_from_email.strip()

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
