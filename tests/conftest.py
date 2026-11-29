"""Shared fixtures: an app with a fake model, so tests never call Gemini."""

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

FIXTURE_SAMPLES = Path(__file__).parent / "fixtures" / "samples"
MISSING_DIR = Path(__file__).parent / "fixtures" / "no-such-dir"


class FakeLLM:
    """Returns queued outputs in order and records every (system, prompt, schema) it was sent."""

    def __init__(self, *outputs: Any) -> None:
        self.outputs = list(outputs)
        self.calls: list[tuple[str, str, type]] = []

    async def generate(self, system: str, prompt: str, schema: type) -> Any:
        self.calls.append((system, prompt, schema))
        out = self.outputs.pop(0)
        if isinstance(out, Exception):
            raise out
        return schema.model_validate(out) if isinstance(out, dict) else out


def make_client(llm: FakeLLM | None = None, settings: Settings | None = None, **kwargs: Any) -> TestClient:
    kwargs.setdefault("samples_dir", FIXTURE_SAMPLES)
    kwargs.setdefault("web_dir", MISSING_DIR)
    kwargs.setdefault("data_dir", MISSING_DIR)  # personas off unless a test passes graph data
    return TestClient(create_app(settings or Settings(), llm, **kwargs))


@pytest.fixture
def no_key_client() -> TestClient:
    return make_client()


def answer(**overrides: Any) -> dict:
    base = {
        "status": "answer",
        "term": "repo rate",
        "english_term": "repo rate",
        "choices": [],
        "meaning": "repo rate, यानी वह दर जिस पर RBI बैंकों को पैसा उधार देता है।",
        "why_here": "यहाँ RBI ने यह दर नहीं बदली।",
        "example": "जैसे दुकानदार थोक में सस्ता माल ले तो आपको भी सस्ता देता है।",
        "quote_n": 1,
        "general_knowledge_parts": ["example"],
        "topic": "monetary-policy",
    }
    return {**base, **overrides}
