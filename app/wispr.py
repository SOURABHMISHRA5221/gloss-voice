"""Wispr Flow client tokens: POST /api/wispr/token.

The org API key stays on the server. The browser gets a short-lived client JWT and streams mic
audio straight to Wispr's `client_ws` WebSocket (see docs/wispr.md).

Wire-up: app/main.py mounts `router`. Config comes only from `request.app.state.settings`
(v-core's Settings: wispr_api_key, wispr_api_base, wispr_token_seconds).
"""

import logging
import time
from collections import deque
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass

import httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

log = logging.getLogger("gloss.wispr")

CLIENT_ID = "gloss-voice-web"  # one id for the app: we keep no reader ids
REQUEST_TIMEOUT_S = 10.0
MAX_TOKENS_PER_MINUTE = 30  # Wispr has no dashboard spend limits, so we cap minting here
RATE_WINDOW_S = 60.0
KEY_NAME = "WISPR_API_KEY"


@dataclass(frozen=True)
class WisprConfig:
    api_key: str
    api_base: str
    token_seconds: int

    @property
    def ws_url(self) -> str:
        base = self.api_base.replace("https://", "wss://", 1).replace("http://", "ws://", 1)
        return f"{base}/client_ws"


class WisprError(Exception):
    def __init__(self, message: str, code: str, status: int) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status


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


async def mint_client_token(config: WisprConfig, client: httpx.AsyncClient) -> dict:
    """Ask Wispr for a client JWT. Returns {"token", "expires_in", "ws_url"}."""
    if not config.api_key:
        raise WisprError(f"Key not set: {KEY_NAME}", "key_not_set", 503)
    try:
        response = await client.post(
            f"{config.api_base}/generate_access_token",
            headers={"Authorization": f"Bearer {config.api_key}"},
            json={"client_id": CLIENT_ID, "duration_secs": config.token_seconds},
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
        expires_in = config.token_seconds
    return {"token": token, "expires_in": expires_in, "ws_url": config.ws_url}


# --- FastAPI wiring (dependencies are overridable in tests) ---------------------------------

_limiter = RateLimiter(MAX_TOKENS_PER_MINUTE)


def get_config(request: Request) -> WisprConfig:
    settings = request.app.state.settings
    return WisprConfig(
        api_key=settings.wispr_api_key or "",
        api_base=settings.wispr_api_base.rstrip("/"),
        token_seconds=int(settings.wispr_token_seconds),
    )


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
    config: WisprConfig = Depends(get_config),
    limiter: RateLimiter = Depends(get_rate_limiter),
    client: httpx.AsyncClient = Depends(get_http_client),
) -> JSONResponse:
    if not config.api_key:
        return _error(f"Key not set: {KEY_NAME}", "key_not_set", 503)
    if not limiter.allow():
        return _error("Too many voice sessions; wait a moment.", "rate_limited", 429)
    try:
        token = await mint_client_token(config, client)
    except WisprError as exc:
        return _error(exc.message, exc.code, exc.status)
    return JSONResponse(token, headers={"Cache-Control": "no-store"})
