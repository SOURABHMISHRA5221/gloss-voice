"""POST /api/tts: natural voices for answers and read-aloud, from Google Cloud Text-to-Speech.

Auth is Application Default Credentials (Cloud Run's service account), never an API key. The
voice per language is picked from the live voices list: Chirp 3 HD where it exists, else
Neural2, else WaveNet, else Standard. Audio is cached in memory by sha256(voice + text), so a
repeated sentence costs nothing and doesn't count against TTS_DAILY_CHAR_CAP. Any failure is a
503 tts_unavailable and the browser falls back to speechSynthesis. Nothing is written to disk and
the text is never logged.
"""

import asyncio
import base64
import hashlib
import logging
import re
import time
from collections import OrderedDict
from typing import Any, Callable, Protocol

import httpx

from app.dailycap import DailyCap
from app.errors import ApiError

log = logging.getLogger("gloss.tts")

API = "https://texttospeech.googleapis.com/v1"
SCOPE = "https://www.googleapis.com/auth/cloud-platform"
CACHE_BYTES = 32 * 1024 * 1024
RETRY_AFTER_FAILURE_S = 300.0
HTTP_TIMEOUT_S = 15.0
TTS_UNAVAILABLE = "Natural voice isn't available right now."

# Most natural first. "Chirp3-HD" is matched before the older "Chirp-HD".
VOICE_RANKS = (("Chirp3-HD", 0), ("Chirp-HD", 1), ("Neural2", 2), ("Wavenet", 3), ("Standard", 4))
PREFERRED_NAMES = ("Kore", "Aoede", "Leda")  # a calm, clear voice when several of one rank exist

# A text written in one of these scripts is read by that script's voice, whatever "lang" says.
SCRIPT_LANGS = (
    ((0x0980, 0x09FF), "bn-IN"),
    ((0x0B80, 0x0BFF), "ta-IN"),
    ((0x0C00, 0x0C7F), "te-IN"),
)
DEVANAGARI = (0x0900, 0x097F)


def language_code(text: str, lang: str) -> str:
    """The BCP-47 voice language for this text. Latin-script text (English, Hinglish) gets en-IN."""
    base = re.split(r"[-_]", (lang or "").strip().lower())[0]
    for ch in text:
        cp = ord(ch)
        if DEVANAGARI[0] <= cp <= DEVANAGARI[1]:
            return "mr-IN" if base == "mr" else "hi-IN"
        for (low, high), code in SCRIPT_LANGS:
            if low <= cp <= high:
                return code
    return "en-IN"


def voice_rank(name: str) -> int:
    for marker, rank in VOICE_RANKS:
        if marker in name:
            return rank
    return len(VOICE_RANKS)


def pick_voice(voices: list[dict[str, Any]], language: str) -> str | None:
    """The best voice name for a language from a voices.list response, or None."""
    names = [v.get("name", "") for v in voices if language in v.get("languageCodes", []) and v.get("name")]
    if not names:
        return None

    def key(name: str) -> tuple[int, int, str]:
        preferred = next((i for i, p in enumerate(PREFERRED_NAMES) if name.endswith(f"-{p}")), len(PREFERRED_NAMES))
        return voice_rank(name), preferred, name

    return min(names, key=key)


class TTSClient(Protocol):
    async def list_voices(self) -> list[dict[str, Any]]: ...
    async def synthesize(self, text: str, voice: str, language: str) -> bytes: ...


class GoogleTTSClient:
    """REST calls to Cloud Text-to-Speech with ADC. Credentials load lazily, on the first request."""

    def __init__(self) -> None:
        self._credentials = None
        self._lock = asyncio.Lock()

    async def _headers(self) -> dict[str, str]:
        import google.auth
        from google.auth.transport.requests import Request

        async with self._lock:
            if self._credentials is None:
                self._credentials, _ = await asyncio.to_thread(google.auth.default, scopes=[SCOPE])
            creds = self._credentials
            if not creds.valid:
                await asyncio.to_thread(creds.refresh, Request())
        headers = {"Authorization": f"Bearer {creds.token}"}
        quota_project = getattr(creds, "quota_project_id", None)
        if quota_project:
            headers["x-goog-user-project"] = quota_project
        return headers

    async def list_voices(self) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_S) as http:
            resp = await http.get(f"{API}/voices", headers=await self._headers())
        resp.raise_for_status()
        return resp.json().get("voices", [])

    async def synthesize(self, text: str, voice: str, language: str) -> bytes:
        body = {
            "input": {"text": text},
            "voice": {"languageCode": language, "name": voice},
            "audioConfig": {"audioEncoding": "MP3"},
        }
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_S) as http:
            resp = await http.post(f"{API}/text:synthesize", json=body, headers=await self._headers())
        resp.raise_for_status()
        return base64.b64decode(resp.json()["audioContent"])


class AudioCache:
    """LRU of MP3 bytes, bounded by total size."""

    def __init__(self, max_bytes: int = CACHE_BYTES) -> None:
        self._max = max_bytes
        self._size = 0
        self._items: OrderedDict[str, bytes] = OrderedDict()

    def get(self, key: str) -> bytes | None:
        audio = self._items.get(key)
        if audio is not None:
            self._items.move_to_end(key)
        return audio

    def put(self, key: str, audio: bytes) -> None:
        if len(audio) > self._max or key in self._items:
            return
        self._items[key] = audio
        self._size += len(audio)
        while self._size > self._max:
            _, dropped = self._items.popitem(last=False)
            self._size -= len(dropped)


def cache_key(voice: str, text: str) -> str:
    return hashlib.sha256(f"{voice}\n{text}".encode()).hexdigest()


def unavailable() -> ApiError:
    return ApiError("tts_unavailable", TTS_UNAVAILABLE, 503)


class Speaker:
    """Picks the voice, serves the cache, enforces the daily character cap, calls Google."""

    def __init__(
        self,
        client: TTSClient | None,
        cap: DailyCap,
        *,
        cache: AudioCache | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._client = client
        self._cap = cap
        self._cache = cache or AudioCache()
        self._clock = clock
        self._voices: list[dict[str, Any]] | None = None
        self._down_until = 0.0
        self._last_error = ""

    @property
    def enabled(self) -> bool:
        return self._client is not None

    @property
    def last_error(self) -> str:
        """Why natural voice last failed, for /api/health: step, exception type and Google's HTTP
        status only (e.g. "synthesize:HTTPStatusError:403"), never any text. "" when fine."""
        return self._last_error

    def _mark_down(self, what: str, exc: Exception) -> None:
        # Type name only: the message could echo the request.
        log.warning("tts %s failed: %s; natural voice off for %.0fs", what, type(exc).__name__, RETRY_AFTER_FAILURE_S)
        self._down_until = self._clock() + RETRY_AFTER_FAILURE_S
        status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
        self._last_error = ":".join(str(p) for p in ("voices" if "voices" in what else "synthesize", type(exc).__name__, status) if p)

    async def _voice_for(self, language: str) -> str:
        if not self._voices:  # an empty list is not cached: ask again next time
            try:
                self._voices = await self._client.list_voices()  # type: ignore[union-attr]
            except Exception as exc:  # noqa: BLE001 - any failure means "fall back to the browser"
                self._mark_down("voices list", exc)
                raise unavailable() from exc
        voice = pick_voice(self._voices, language) or pick_voice(self._voices, "en-IN")
        if voice is None:
            raise unavailable()
        return voice

    async def speak(self, text: str, lang: str) -> tuple[bytes, str]:
        """MP3 bytes and the voice name, or ApiError tts_unavailable."""
        if not any(ch.isalnum() for ch in text):  # punctuation or emoji only: Google would answer 400
            raise ApiError("nothing_to_say", "There's nothing to read aloud in that text.", 422)
        if self._client is None or self._clock() < self._down_until:
            raise unavailable()
        language = language_code(text, lang)
        voice = await self._voice_for(language)
        key = cache_key(voice, text)
        cached = self._cache.get(key)
        if cached is not None:
            return cached, voice
        if not self._cap.acquire(len(text)):
            raise unavailable()
        try:
            audio = await self._client.synthesize(text, voice, voice_language(voice, language))
        except Exception as exc:  # noqa: BLE001
            # A 400 is about this one text; only auth, quota, server or network trouble turns
            # natural voice off for everyone for a while.
            if not is_request_error(exc):
                self._mark_down("synthesize", exc)
            else:
                log.warning("tts synthesize rejected one text: %s", type(exc).__name__)
            raise unavailable() from exc
        if not audio:
            raise unavailable()
        self._cache.put(key, audio)
        self._last_error = ""
        return audio, voice


def is_request_error(exc: Exception) -> bool:
    """Google refused this particular request (400/404/413/422), not the service as a whole."""
    return isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code in (400, 404, 413, 422)


def voice_language(voice: str, fallback: str) -> str:
    """"hi-IN-Chirp3-HD-Kore" -> "hi-IN" (the voice's own language, in case we fell back to en-IN)."""
    match = re.match(r"^([a-z]{2,3}-[A-Z]{2})-", voice)
    return match.group(1) if match else fallback
