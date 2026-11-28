"""Settings read from the environment. Every variable here is listed in .env.example."""

import os
from dataclasses import dataclass

# Fast, cheap and available on the free tier; full Flash models were overloaded in testing.
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEFAULT_WISPR_API_BASE = "https://platform-api.wisprflow.ai/api/v1/dash"
DEFAULT_WISPR_TOKEN_SECONDS = 300


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str = ""
    gemini_model: str = DEFAULT_GEMINI_MODEL
    wispr_api_key: str = ""
    wispr_api_base: str = DEFAULT_WISPR_API_BASE
    wispr_token_seconds: int = DEFAULT_WISPR_TOKEN_SECONDS

    @property
    def has_gemini(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def has_wispr(self) -> bool:
        return bool(self.wispr_api_key)

    @property
    def wispr_ws_url(self) -> str:
        base = self.wispr_api_base.replace("https://", "wss://", 1).replace("http://", "ws://", 1)
        return f"{base}/client_ws"


def _clean(value: str | None) -> str:
    """Treat empty values and the .env.example placeholders as 'not set'."""
    value = (value or "").strip()
    if not value or value.lower().startswith("your_") or value.lower() == "changeme":
        return ""
    return value


def _int(value: str | None, default: int) -> int:
    try:
        parsed = int((value or "").strip())
    except ValueError:
        return default
    return parsed if 30 <= parsed <= 3600 else default


def load_settings() -> Settings:
    return Settings(
        gemini_api_key=_clean(os.getenv("GEMINI_API_KEY")),
        gemini_model=_clean(os.getenv("GEMINI_MODEL")) or DEFAULT_GEMINI_MODEL,
        wispr_api_key=_clean(os.getenv("WISPR_API_KEY")),
        wispr_api_base=(_clean(os.getenv("WISPR_API_BASE")) or DEFAULT_WISPR_API_BASE).rstrip("/"),
        wispr_token_seconds=_int(os.getenv("WISPR_TOKEN_SECONDS"), DEFAULT_WISPR_TOKEN_SECONDS),
    )
