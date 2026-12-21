"""Shared authentication validation helpers."""

from __future__ import annotations

import re

PASSWORD_MIN_LENGTH = 10
PASSWORD_MAX_LENGTH = 128
PASSWORD_POLICY_MESSAGE = (
    "Password must be 10 to 128 characters and include at least one letter and one number."
)

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_USERNAME_RE = re.compile(r"^[a-z0-9_.-]{3,30}$")


def normalize_email(value: str) -> str:
    """Trim and lowercase an email address, rejecting malformed input."""
    cleaned = (value or "").strip().lower()
    if not cleaned or len(cleaned) > 320 or not _EMAIL_RE.match(cleaned):
        raise ValueError("Enter a valid email address.")
    return cleaned


def normalize_username(value: str | None) -> str | None:
    """Normalize an optional username, returning None when left blank."""
    if value is None:
        return None
    cleaned = value.strip().lower()
    if not cleaned:
        return None
    if not _USERNAME_RE.match(cleaned):
        raise ValueError(
            "Username must be 3–30 characters using letters, numbers, dots, hyphens or underscores."
        )
    return cleaned


def normalize_login_identifier(value: str) -> str:
    """Normalize an email or username used for password login."""
    cleaned = (value or "").strip()
    if not cleaned:
        raise ValueError("Enter your email or username.")
    if "@" in cleaned:
        return normalize_email(cleaned)
    if not _USERNAME_RE.match(cleaned.lower()):
        raise ValueError("Enter a valid email or username.")
    return cleaned.lower()


def validate_password_strength(value: str) -> str:
    """Backend-side password policy used by every password-setting endpoint."""
    if not isinstance(value, str):
        raise ValueError(PASSWORD_POLICY_MESSAGE)
    if len(value) < PASSWORD_MIN_LENGTH or len(value) > PASSWORD_MAX_LENGTH:
        raise ValueError(PASSWORD_POLICY_MESSAGE)
    if not any(char.isalpha() for char in value) or not any(
        char.isdigit() for char in value
    ):
        raise ValueError(PASSWORD_POLICY_MESSAGE)
    return value
