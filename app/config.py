"""Settings read from the environment. Every variable here is listed in .env.example."""

import os
from collections.abc import Mapping
from dataclasses import dataclass

# Fast, cheap and available on the free tier; full Flash models were overloaded in testing.
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEFAULT_WISPR_API_BASE = "https://platform-api.wisprflow.ai/api/v1/dash"
DEFAULT_WISPR_TOKEN_SECONDS = 300
DEFAULT_GEMINI_DAILY_CAP = 2000
DEFAULT_RATE_LIMIT_PER_MINUTE = 20
DEFAULT_TTS_DAILY_CHAR_CAP = 200_000
# One YouTube search costs 100 of the key's 10,000 daily units, and the key is shared.
DEFAULT_YOUTUBE_DAILY_SEARCHES = 40
DEFAULT_TAVILY_DAILY_SEARCHES = 150
DEFAULT_PORT = 8000


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str = ""
    gemini_model: str = DEFAULT_GEMINI_MODEL
    wispr_api_key: str = ""
    wispr_api_base: str = DEFAULT_WISPR_API_BASE
    wispr_token_seconds: int = DEFAULT_WISPR_TOKEN_SECONDS
    gemini_daily_cap: int = DEFAULT_GEMINI_DAILY_CAP
    rate_limit_per_minute: int = DEFAULT_RATE_LIMIT_PER_MINUTE
    # True on Cloud Run (it sets K_SERVICE): the client IP is then read from X-Forwarded-For.
    trust_forwarded_for: bool = False
    tts_daily_char_cap: int = DEFAULT_TTS_DAILY_CHAR_CAP
    # Natural voice (Google Cloud TTS) uses Application Default Credentials. It is on only on Cloud
    # Run (K_SERVICE: our own service account and project) or with an explicit TTS_ENABLED=true. A
    # machine-wide GOOGLE_APPLICATION_CREDENTIALS is deliberately NOT enough: it may belong to some
    # other project, which this app must never call or bill. Elsewhere /api/tts answers 503.
    tts_enabled: bool = False
    # What's next / Learn more / Search sources. A missing key removes that source.
    youtube_api_key: str = ""
    tavily_api_key: str = ""
    youtube_daily_searches: int = DEFAULT_YOUTUBE_DAILY_SEARCHES
    tavily_daily_searches: int = DEFAULT_TAVILY_DAILY_SEARCHES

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


def _int(value: str | None, default: int, low: int, high: int) -> int:
    """An integer within [low, high]; anything else (empty, junk, out of range) gives the default."""
    try:
        parsed = int((value or "").strip())
    except ValueError:
        return default
    return parsed if low <= parsed <= high else default


def server_port(env: Mapping[str, str] = os.environ) -> int:
    return _int(env.get("PORT"), DEFAULT_PORT, 1, 65535)


def load_settings(env: Mapping[str, str] = os.environ) -> Settings:
    return Settings(
        gemini_api_key=_clean(env.get("GEMINI_API_KEY")),
        gemini_model=_clean(env.get("GEMINI_MODEL")) or DEFAULT_GEMINI_MODEL,
        wispr_api_key=_clean(env.get("WISPR_API_KEY")),
        wispr_api_base=(_clean(env.get("WISPR_API_BASE")) or DEFAULT_WISPR_API_BASE).rstrip("/"),
        wispr_token_seconds=_int(env.get("WISPR_TOKEN_SECONDS"), DEFAULT_WISPR_TOKEN_SECONDS, 30, 3600),
        gemini_daily_cap=_int(env.get("GEMINI_DAILY_CAP"), DEFAULT_GEMINI_DAILY_CAP, 1, 1_000_000),
        rate_limit_per_minute=_int(env.get("RATE_LIMIT_PER_MINUTE"), DEFAULT_RATE_LIMIT_PER_MINUTE, 1, 1000),
        trust_forwarded_for=bool(env.get("K_SERVICE")),
        tts_daily_char_cap=_int(env.get("TTS_DAILY_CHAR_CAP"), DEFAULT_TTS_DAILY_CHAR_CAP, 1, 100_000_000),
        tts_enabled=bool(env.get("K_SERVICE")) or _clean(env.get("TTS_ENABLED")).lower() in ("1", "true", "yes"),
        youtube_api_key=_clean(env.get("YOUTUBE_API_KEY")),
        tavily_api_key=_clean(env.get("TAVILY_API_KEY")),
        youtube_daily_searches=_int(env.get("YOUTUBE_DAILY_SEARCHES"), DEFAULT_YOUTUBE_DAILY_SEARCHES, 0, 100),
        tavily_daily_searches=_int(env.get("TAVILY_DAILY_SEARCHES"), DEFAULT_TAVILY_DAILY_SEARCHES, 0, 10_000),
    )
