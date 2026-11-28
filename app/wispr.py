"""Wispr Flow client tokens: POST /api/wispr/token.

The org API key (WISPR_API_KEY) stays on the server. The browser gets a short-lived client JWT
and streams mic audio straight to Wispr's `client_ws` WebSocket (see docs/wispr.md).

Wire-up: app/main.py mounts `router` (v-core does this automatically when it exists).
The key comes from app.state.settings.wispr_api_key when v-core sets it, else WISPR_API_KEY.
"""

import logging
import os
import time
from collections import deque
from collections.abc import AsyncIterator, Callable, Mapping

import httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

log = logging.getLogger("gloss.wispr")

WISPR_API_BASE = "https://platform-api.wisprflow.ai/api/v1/dash"
WISPR_WS_URL = "wss://platform-api.wisprflow.ai/api/v1/dash/client_ws"
CLIENT_ID = "gloss-voice-web"  # one id for the app: we keep no reader ids
TOKEN_SECONDS = 300
REQUEST_TIMEOUT_S = 10.0
MAX_TOKENS_PER_MINUTE = 30  # Wispr has no dashboard spend limits, so we cap minting here
RATE_WINDOW_S = 60.0
KEY_NAME = "WISPR_API_KEY"


class WisprError(Exception):
    def __init__(self, message: str, code: str, status: int) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status


def read_api_key(env: Mapping[str, str] | None = None) -> str:
    """The key, or "" when unset or still the .env.example placeholder."""
    value = ((env if env is not None else os.environ).get(KEY_NAME) or "").strip()
    if not value or value.lower().startswith("your_") or value.lower() == "changeme":
        return ""
    return value


def is_configured() -> bool:
    return bool(read_api_key())


class RateLimiter:
    """Sliding-window limit on token mints for this process."""

    def __init__(self, per_window: int, window_s: float = RATE_WINDOW_S,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self._per_window = per_window
        self._window_s = window_s
        self._clock = clock
        self._hits: deque[float] = deque()

    def allow(self) -> bool:
        now = self._clock()
        while self._hits and now - self._hits[0] >= self._window_s:
            self._hits.popleft()
        if len(self._hits) >= self._per_window:
            return False
        self._hits.append(now)
        return True


async def mint_client_token(api_key: str, client: httpx.AsyncClient) -> dict:
    """Ask Wispr for a client JWT. Returns {"token", "expires_in", "ws_url"}."""
    if not api_key:
        raise WisprError(f"Key not set: {KEY_NAME}", "key_not_set", 503)
    try:
        response = await client.post(
            f"{WISPR_API_BASE}/generate_access_token",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"client_id": CLIENT_ID, "duration_secs": TOKEN_SECONDS},
            timeout=REQUEST_TIMEOUT_S,
        )
    except httpx.HTTPError as exc:
        log.warning("Wispr token request failed: %s", type(exc).__name__)
        raise WisprError("Couldn't reach Wispr Flow.", "wispr_unreachable", 502) from exc
    if response.status_code == 401:
        log.warning("Wispr rejected the org API key (HTTP 401)")
        raise WisprError(f"Wispr Flow rejected {KEY_NAME}.", "wispr_refused", 502)
    if response.status_code != 200:
        log.warning("Wispr token request returned HTTP %s", response.status_code)
        raise WisprError(f"Wispr Flow token request failed (HTTP {response.status_code}).",
                         "wispr_refused", 502)
    try:
        body = response.json()
    except ValueError as exc:
        raise WisprError("Wispr Flow sent an unreadable token response.", "wispr_bad_response", 502) from exc
    token = body.get("access_token") if isinstance(body, dict) else None
    if not isinstance(token, str) or not token:
        raise WisprError("Wispr Flow returned no token.", "wispr_bad_response", 502)
    expires_in = body.get("expires_in")
    if not isinstance(expires_in, int) or isinstance(expires_in, bool) or expires_in <= 0:
        expires_in = TOKEN_SECONDS
    return {"token": token, "expires_in": expires_in, "ws_url": WISPR_WS_URL}


# --- FastAPI wiring (dependencies are overridable in tests) ---------------------------------

_limiter = RateLimiter(MAX_TOKENS_PER_MINUTE)


def get_api_key(request: Request) -> str:
    """v-core's app.state.settings.wispr_api_key when present, else the environment."""
    settings = getattr(request.app.state, "settings", None)
    if settings is not None and hasattr(settings, "wispr_api_key"):
        return read_api_key({KEY_NAME: settings.wispr_api_key or ""})
    return read_api_key()


def get_rate_limiter() -> RateLimiter:
    return _limiter


async def get_http_client() -> AsyncIterator[httpx.AsyncClient]:
    async with httpx.AsyncClient() as client:
        yield client


def _error(message: str, code: str, status: int) -> JSONResponse:
    return JSONResponse({"error": message, "code": code}, status_code=status,
                        headers={"Cache-Control": "no-store"})


router = APIRouter()


@router.post("/api/wispr/token")
async def wispr_token(
    api_key: str = Depends(get_api_key),
    limiter: RateLimiter = Depends(get_rate_limiter),
    client: httpx.AsyncClient = Depends(get_http_client),
) -> JSONResponse:
    if not api_key:
        return _error(f"Key not set: {KEY_NAME}", "key_not_set", 503)
    if not limiter.allow():
        return _error("Too many voice sessions; wait a moment.", "rate_limited", 429)
    try:
        token = await mint_client_token(api_key, client)
    except WisprError as exc:
        return _error(exc.message, exc.code, exc.status)
    return JSONResponse(token, headers={"Cache-Control": "no-store"})
