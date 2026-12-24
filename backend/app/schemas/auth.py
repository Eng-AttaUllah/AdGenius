"""Pydantic request/response schemas for authentication."""

from __future__ import annotations

from datetime import datetime

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator

from app.utils.security import (
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    normalize_email,
    normalize_login_identifier,
    normalize_username,
    validate_password_strength,
)


class RegisterRequest(BaseModel):
    full_name: str = Field(
        min_length=2,
        max_length=120,
        validation_alias=AliasChoices("full_name", "display_name"),
    )
    username: str | None = Field(default=None, max_length=30)
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    confirm_password: str = Field(
        min_length=PASSWORD_MIN_LENGTH,
        max_length=PASSWORD_MAX_LENGTH,
        validation_alias=AliasChoices("confirm_password", "password_confirmation"),
    )
    accept_terms: bool = Field(
        validation_alias=AliasChoices("accept_terms", "terms_accepted", "agree_terms")
    )

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        cleaned = " ".join(value.split()).strip()
        if len(cleaned) < 2:
            raise ValueError("Enter your full name.")
        return cleaned

    @field_validator("username")
    @classmethod
    def clean_username(cls, value: str | None) -> str | None:
        return normalize_username(value)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("password")
    @classmethod
    def clean_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @field_validator("accept_terms")
    @classmethod
    def require_terms(cls, value: bool) -> bool:
        if not value:
            raise ValueError("You must agree to the Terms of Service and Privacy Policy to create an account.")
        return value

    @model_validator(mode="after")
    def passwords_match(self) -> "RegisterRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class LoginRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    identifier: str = Field(
        min_length=3,
        max_length=320,
        validation_alias=AliasChoices("identifier", "email", "username"),
    )
    password: str = Field(min_length=1, max_length=PASSWORD_MAX_LENGTH)
    remember_me: bool = Field(
        default=False, validation_alias=AliasChoices("remember_me", "remember")
    )

    @field_validator("identifier")
    @classmethod
    def clean_identifier(cls, value: str) -> str:
        return normalize_login_identifier(value)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return normalize_email(value)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=8, max_length=512)
    password: str = Field(
        min_length=PASSWORD_MIN_LENGTH,
        max_length=PASSWORD_MAX_LENGTH,
        validation_alias=AliasChoices("password", "new_password"),
    )
    confirm_password: str = Field(
        min_length=PASSWORD_MIN_LENGTH,
        max_length=PASSWORD_MAX_LENGTH,
        validation_alias=AliasChoices("confirm_password", "confirm_new_password"),
    )

    @field_validator("password")
    @classmethod
    def clean_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @model_validator(mode="after")
    def passwords_match(self) -> "ResetPasswordRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=8, max_length=512)


class ResendVerificationRequest(BaseModel):
    email: str | None = Field(default=None, max_length=320)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return normalize_email(value)


class ChangePasswordRequest(BaseModel):
    current_password: str | None = Field(default=None, max_length=PASSWORD_MAX_LENGTH)
    new_password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
    confirm_new_password: str = Field(
        min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH
    )

    @field_validator("new_password")
    @classmethod
    def clean_password(cls, value: str) -> str:
        return validate_password_strength(value)

    @model_validator(mode="after")
    def passwords_match(self) -> "ChangePasswordRequest":
        if self.new_password != self.confirm_new_password:
            raise ValueError("New passwords do not match.")
        return self


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    display_name: str
    username: str | None = None
    profile_image: str | None = None
    auth_provider: str = "email"
    is_verified: bool = False
    is_active: bool = True
    subscription_plan: str = "free"
    linked_providers: list[str] = Field(default_factory=list)
    google_linked: bool = False
    has_password: bool = True
    created_at: datetime
    updated_at: datetime


class AuthConfigOut(BaseModel):
    google_oauth_configured: bool
    email_delivery_configured: bool
    email_delivery_mode: str = "none"
    password_min_length: int = PASSWORD_MIN_LENGTH
    password_max_length: int = PASSWORD_MAX_LENGTH
    session_cookie_name: str


class DevOutboxMessageOut(BaseModel):
    id: str
    created_at: datetime
    to_email: str
    subject: str
    body: str
    links: list[str] = Field(default_factory=list)


class DevOutboxResponse(BaseModel):
    messages: list[DevOutboxMessageOut] = Field(default_factory=list)


class MessageResponse(BaseModel):
    message: str


class ForgotPasswordResponse(MessageResponse):
    delivery_configured: bool
    warning: str | None = None


class ResendVerificationResponse(MessageResponse):
    delivery_configured: bool
    warning: str | None = None
