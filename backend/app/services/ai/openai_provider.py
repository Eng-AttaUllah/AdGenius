"""OpenAI implementation of the text and image provider interfaces."""

from __future__ import annotations

import base64
import json
import logging
import mimetypes
import time
from pathlib import Path
from typing import Any

import httpx
from openai import (
    APIConnectionError,
    APIStatusError,
    AuthenticationError,
    BadRequestError,
    InternalServerError,
    OpenAI,
    RateLimitError,
)

from app.config import Settings
from app.services.ai.base import ImageProvider, TextProvider
from app.utils.errors import AIConfigurationError, AIProviderError, ImageGenerationError

logger = logging.getLogger(__name__)


def _friendly_api_message(exc: Exception) -> str:
    if isinstance(exc, AuthenticationError):
        return "The AI provider rejected the API key. Check OPENAI_API_KEY and restart the backend."
    if isinstance(exc, RateLimitError):
        return "The AI provider is rate limiting requests. Wait a moment and try again."
    if isinstance(exc, APIConnectionError):
        return "Could not connect to the AI provider. Check the network connection and try again."
    if isinstance(exc, BadRequestError):
        return "The AI provider rejected the request. Check the configured model names and settings."
    if isinstance(exc, InternalServerError):
        return "The AI provider had a temporary problem. Please try again."
    if isinstance(exc, APIStatusError):
        return "The AI provider returned an error. Please try again."
    return "The AI provider could not complete the request. Please try again."


def _extract_json(raw: str) -> dict:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end <= start:
            raise AIProviderError("The AI returned an unreadable response. Please try again.")
        try:
            value = json.loads(text[start : end + 1])
        except json.JSONDecodeError as exc:
            raise AIProviderError("The AI returned an unreadable response. Please try again.") from exc
    if not isinstance(value, dict):
        raise AIProviderError("The AI returned an unexpected response format. Please try again.")
    return value


class OpenAIProvider(TextProvider, ImageProvider):
    def __init__(self, settings: Settings) -> None:
        if not settings.ai_configured:
            raise AIConfigurationError()
        self.settings = settings
        client_kwargs: dict[str, Any] = {"api_key": settings.openai_api_key}
        if settings.openai_base_url:
            client_kwargs["base_url"] = settings.openai_base_url
        self.client = OpenAI(**client_kwargs)

    # ------------------------------------------------------------------ text
    def _chat(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        temperature: float,
        json_mode: bool,
    ) -> str:
        kwargs: dict[str, Any] = {
            "model": self.settings.openai_text_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}

        last_error: Exception | None = None
        for attempt in range(2):
            try:
                response = self.client.chat.completions.create(**kwargs)
                return response.choices[0].message.content or ""
            except BadRequestError as exc:
                last_error = exc
                # Some models reject response_format or max_tokens. Retry once
                # with the most compatible payload.
                if attempt == 0 and (
                    "response_format" in str(exc).lower()
                    or "max_tokens" in str(exc).lower()
                    or "unsupported" in str(exc).lower()
                ):
                    kwargs.pop("response_format", None)
                    if "max_tokens" in str(exc).lower():
                        kwargs.pop("max_tokens", None)
                    continue
                break
            except (RateLimitError, APIConnectionError, InternalServerError) as exc:
                last_error = exc
                if attempt == 0:
                    time.sleep(1.5)
                    continue
                break
            except (AuthenticationError, APIStatusError) as exc:
                last_error = exc
                break

        logger.warning("OpenAI text request failed: %s", last_error)
        if isinstance(last_error, AuthenticationError):
            # A missing/invalid key is a configuration error (503 AI_NOT_CONFIGURED),
            # not an upstream outage, so the UI can point the owner to OPENAI_API_KEY.
            raise AIConfigurationError(_friendly_api_message(last_error))
        raise AIProviderError(_friendly_api_message(last_error) if last_error else "AI request failed.")

    def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 3000,
        temperature: float = 0.4,
    ) -> dict:
        raw = self._chat(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=max_tokens,
            temperature=temperature,
            json_mode=True,
        )
        return _extract_json(raw)

    def generate_text(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 1200,
        temperature: float = 0.5,
    ) -> str:
        return self._chat(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=max_tokens,
            temperature=temperature,
            json_mode=False,
        ).strip()

    # ----------------------------------------------------------------- images
    def _generation_size(self, width: int, height: int) -> str:
        ratio = width / max(1, height)
        model = self.settings.openai_image_model.lower()
        if model.startswith("dall-e"):
            if ratio > 1.2:
                return "1792x1024"
            if ratio < 0.84:
                return "1024x1792"
            return "1024x1024"
        if ratio > 1.2:
            return "1536x1024"
        if ratio < 0.84:
            return "1024x1536"
        return "1024x1024"

    def _decode_image_response(self, response: Any) -> bytes:
        try:
            item = response.data[0]
        except (AttributeError, IndexError) as exc:
            raise ImageGenerationError("The image provider returned no image. Please try again.") from exc

        b64 = getattr(item, "b64_json", None)
        if b64:
            try:
                return base64.b64decode(b64)
            except (ValueError, TypeError) as exc:
                raise ImageGenerationError("The image provider returned an unreadable image.") from exc

        url = getattr(item, "url", None)
        if url:
            try:
                with httpx.Client(timeout=60, follow_redirects=True) as client:
                    response_http = client.get(url)
                    response_http.raise_for_status()
                    return response_http.content
            except httpx.HTTPError as exc:
                raise ImageGenerationError("The generated image could not be downloaded.") from exc

        raise ImageGenerationError("The image provider returned an empty image.")

    def generate_image(
        self,
        *,
        prompt: str,
        width: int,
        height: int,
        reference_images: list[Path] | None = None,
    ) -> bytes:
        size = self._generation_size(width, height)
        model = self.settings.openai_image_model
        refs = [path for path in (reference_images or []) if path.exists()][:4]

        try:
            if refs and not model.lower().startswith("dall-e"):
                handles = []
                try:
                    for path in refs:
                        handles.append(open(path, "rb"))  # noqa: SIM115 - closed below
                    response = self.client.images.edit(
                        model=model,
                        image=handles,
                        prompt=prompt,
                        size=size,
                    )
                finally:
                    for handle in handles:
                        handle.close()
            else:
                response = self.client.images.generate(
                    model=model,
                    prompt=prompt,
                    size=size,
                    n=1,
                )
            return self._decode_image_response(response)
        except BadRequestError as exc:
            # If reference-image editing is not supported by the configured
            # model, fall back to a plain generation so the user still gets an
            # advertisement. This is logged for transparency.
            logger.warning("Image edit failed, falling back to generation: %s", exc)
            try:
                response = self.client.images.generate(
                    model=model,
                    prompt=prompt,
                    size=size,
                    n=1,
                )
                return self._decode_image_response(response)
            except Exception as fallback_exc:  # noqa: BLE001
                logger.warning("Image generation failed: %s", fallback_exc)
                if isinstance(fallback_exc, AuthenticationError):
                    raise AIConfigurationError(_friendly_api_message(fallback_exc)) from fallback_exc
                raise ImageGenerationError(_friendly_api_message(fallback_exc)) from fallback_exc
        except AuthenticationError as exc:
            logger.warning("OpenAI image request rejected the API key: %s", exc)
            raise AIConfigurationError(_friendly_api_message(exc)) from exc
        except (RateLimitError, APIConnectionError, InternalServerError, APIStatusError) as exc:
            logger.warning("OpenAI image request failed: %s", exc)
            raise ImageGenerationError(_friendly_api_message(exc)) from exc
        except Exception as exc:  # noqa: BLE001
            logger.exception("Unexpected image generation error")
            raise ImageGenerationError() from exc


def reference_mime_type(path: Path) -> str:
    return mimetypes.guess_type(path.name)[0] or "image/png"
