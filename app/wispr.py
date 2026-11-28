"""Short-lived Wispr Flow client tokens. The org API key never leaves the server.

Per the Wispr Flow docs: POST {base}/generate_access_token with `Authorization: Bearer <key>`
and JSON {client_id, duration_secs}; the response carries {access_token, expires_in}.
The browser then opens {base}/client_ws?client_key=Bearer%20<token>.
"""

import logging
import time
from collections import deque

import httpx

from app.config import Settings

log = logging.getLogger("gloss.wispr")

CLIENT_ID = "gloss-voice-web"
REQUEST_TIMEOUT_S = 10.0
MAX_TOKENS_PER_MINUTE = 30


class WisprError(Exception):
    def __init__(self, message: str, status: int) -> None:
        super().__init__(message)
        self.status = status


class RateLimiter:
    def __init__(self, per_minute: int) -> None:
        self._per_minute = per_minute
        self._hits: deque[float] = deque()

    def allow(self) -> bool:
        now = time.monotonic()
        while self._hits and now - self._hits[0] > 60:
            self._hits.popleft()
        if len(self._hits) >= self._per_minute:
            return False
        self._hits.append(now)
        return True


async def mint_client_token(settings: Settings, client: httpx.AsyncClient) -> dict:
    if not settings.has_wispr:
        raise WisprError("Key not set: WISPR_API_KEY", 503)
    try:
        response = await client.post(
            f"{settings.wispr_api_base}/generate_access_token",
            headers={"Authorization": f"Bearer {settings.wispr_api_key}"},
            json={"client_id": CLIENT_ID, "duration_secs": settings.wispr_token_seconds},
            timeout=REQUEST_TIMEOUT_S,
        )
    except httpx.HTTPError as exc:
        log.warning("Wispr token request failed: %s", type(exc).__name__)
        raise WisprError("Couldn't reach Wispr Flow. Using browser voice instead.", 502) from exc
    if response.status_code != 200:
        log.warning("Wispr token request returned HTTP %s", response.status_code)
        raise WisprError(f"Wispr Flow refused the token request (HTTP {response.status_code}).", 502)
    body = response.json()
    token = body.get("access_token")
    if not isinstance(token, str) or not token:
        raise WisprError("Wispr Flow returned no token.", 502)
    return {
        "access_token": token,
        "expires_in": int(body.get("expires_in") or settings.wispr_token_seconds),
        "ws_url": settings.wispr_ws_url,
    }
