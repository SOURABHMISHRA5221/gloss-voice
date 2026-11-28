"""The model behind answers. Gemini in production; tests pass a fake with the same method."""

import asyncio
import logging
import time
from typing import Protocol, TypeVar

from pydantic import BaseModel

from app.errors import ApiError

log = logging.getLogger("gloss.llm")

T = TypeVar("T", bound=BaseModel)

# v1beta lists every model v1 has, plus the "-latest" aliases.
API_VERSION = "v1beta"
MAX_OUTPUT_TOKENS = 2048
TEMPERATURE = 0.4
# The reader should hear an answer in about 20 s, so all attempts share one budget.
TOTAL_BUDGET_S = 22.0
ATTEMPT_TIMEOUT_S = 12.0
# Gemini rejects (HTTP 400) deadlines much shorter than this, so no retry with less time left.
MIN_RETRY_WINDOW_S = 10.0
RETRY_DELAY_S = 0.8
RETRY_STATUSES = {429, 500, 503, 504}


def model_error(message: str) -> ApiError:
    return ApiError("model_error", message, 502)


class LLM(Protocol):
    async def generate(self, system: str, prompt: str, schema: type[T]) -> T: ...


def _thinking(types, model: str):
    """Short explanations don't need deep thinking; minimal or low thinking keeps answers fast."""
    if model.startswith(("gemini-2.", "gemini-1.")):
        return types.ThinkingConfig(thinking_budget=0)
    level = types.ThinkingLevel.MINIMAL if "lite" in model else types.ThinkingLevel.LOW
    return types.ThinkingConfig(thinking_level=level)


def _rejects_thinking(exc: Exception) -> bool:
    return getattr(exc, "code", None) == 400 and "thinking" in str(exc).lower()


class GeminiLLM:
    """Gemini through google-genai with an AI Studio key, structured JSON output.

    Overload errors (429/5xx) and timeouts are retried while the shared time budget allows.
    """

    def __init__(self, api_key: str, model: str) -> None:
        from google import genai
        from google.genai import types

        self._types = types
        self._model = model
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(api_version=API_VERSION))
        self._use_thinking = True  # switched off if this model rejects our thinking setting

    def _config(self, system: str, schema: type[BaseModel], timeout_s: float):
        types = self._types
        return types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            response_schema=schema,
            temperature=TEMPERATURE,
            max_output_tokens=MAX_OUTPUT_TOKENS,
            thinking_config=_thinking(types, self._model) if self._use_thinking else None,
            http_options=types.HttpOptions(timeout=int(timeout_s * 1000)),
        )

    async def generate(self, system: str, prompt: str, schema: type[T]) -> T:
        deadline = time.monotonic() + TOTAL_BUDGET_S
        attempt = 0
        while True:
            attempt += 1
            timeout_s = min(ATTEMPT_TIMEOUT_S, deadline - time.monotonic())
            try:
                response = await self._client.aio.models.generate_content(
                    model=self._model, contents=prompt, config=self._config(system, schema, timeout_s)
                )
                break
            except Exception as exc:  # several SDK/HTTP error types; none may crash the UI or leak the key
                status = getattr(exc, "code", None)
                if self._use_thinking and _rejects_thinking(exc):
                    log.warning("Model %s rejects the thinking setting; retrying without it", self._model)
                    self._use_thinking = False
                    continue
                retryable = status in RETRY_STATUSES or "timeout" in type(exc).__name__.lower()
                log.warning("Gemini attempt %d failed: %s (HTTP %s)", attempt, type(exc).__name__, status or "-")
                if not retryable or deadline - time.monotonic() < MIN_RETRY_WINDOW_S:
                    busy = " (busy)" if status in (429, 503) else ""
                    raise model_error(f"The explainer model is unavailable right now{busy}. Please try again.") from exc
                await asyncio.sleep(RETRY_DELAY_S)
        parsed = response.parsed
        if isinstance(parsed, schema):
            return parsed
        try:
            return schema.model_validate_json(response.text or "")
        except Exception as exc:
            log.warning("Gemini returned unparseable output")
            raise model_error("The explainer gave an unreadable answer. Please try again.") from exc
