"""The model behind answers. Gemini in production; tests pass a fake with the same method."""

import logging
from typing import Protocol, TypeVar

from pydantic import BaseModel

log = logging.getLogger("gloss.llm")

T = TypeVar("T", bound=BaseModel)

MODEL_TIMEOUT_MS = 30_000


class ModelError(Exception):
    """The model call failed. The message is safe to show (never contains the key)."""


class LLM(Protocol):
    async def generate(self, system: str, prompt: str, schema: type[T]) -> T: ...


class GeminiLLM:
    def __init__(self, api_key: str, model: str) -> None:
        from google import genai
        from google.genai import types

        self._types = types
        self._model = model
        self._client = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=MODEL_TIMEOUT_MS))

    async def generate(self, system: str, prompt: str, schema: type[T]) -> T:
        config = self._types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            response_schema=schema,
            temperature=0.4,
            max_output_tokens=1024,
        )
        try:
            response = await self._client.aio.models.generate_content(
                model=self._model, contents=prompt, config=config
            )
        except Exception as exc:  # the SDK raises several error types; none should crash the UI
            log.warning("Gemini call failed: %s", type(exc).__name__)
            raise ModelError(f"The explainer model is unavailable right now ({type(exc).__name__}).") from exc
        parsed = response.parsed
        if isinstance(parsed, schema):
            return parsed
        try:
            return schema.model_validate_json(response.text or "")
        except Exception as exc:
            log.warning("Gemini returned unparseable output")
            raise ModelError("The explainer gave an unreadable answer. Please try again.") from exc
