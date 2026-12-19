"""Provider-level tests: bad credentials must surface as AI_NOT_CONFIGURED (503)."""

from __future__ import annotations

from types import SimpleNamespace

import httpx
import pytest
from openai import AuthenticationError

from app.config import Settings
from app.services.ai.openai_provider import OpenAIProvider
from app.utils.errors import AIConfigurationError


def _auth_error() -> AuthenticationError:
    request = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
    response = httpx.Response(
        401,
        request=request,
        json={"error": {"message": "Incorrect API key provided.", "type": "invalid_request_error"}},
    )
    return AuthenticationError(
        "Incorrect API key provided.",
        response=response,
        body={"error": {"message": "Incorrect API key provided."}},
    )


class _RejectingClient:
    def __init__(self) -> None:
        def reject(**_: object) -> None:
            raise _auth_error()

        self.chat = SimpleNamespace(completions=SimpleNamespace(create=reject))
        self.images = SimpleNamespace(generate=reject, edit=reject)


def _provider() -> OpenAIProvider:
    provider = OpenAIProvider(Settings(openai_api_key="sk-invalid", openai_base_url=""))
    provider.client = _RejectingClient()  # type: ignore[assignment]
    return provider


def test_text_authentication_failure_is_ai_not_configured():
    provider = _provider()
    with pytest.raises(AIConfigurationError) as exc_info:
        provider.generate_json(system_prompt="System", user_prompt="User")

    error = exc_info.value
    assert error.code == "AI_NOT_CONFIGURED"
    assert error.status_code == 503
    assert "OPENAI_API_KEY" in error.message


def test_image_authentication_failure_is_ai_not_configured():
    provider = _provider()
    with pytest.raises(AIConfigurationError) as exc_info:
        provider.generate_image(prompt="A warm café scene", width=1024, height=1024)

    error = exc_info.value
    assert error.code == "AI_NOT_CONFIGURED"
    assert error.status_code == 503
    assert "OPENAI_API_KEY" in error.message
