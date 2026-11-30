"""YouTube Data API v3 and Tavily search clients for What's next, Learn more and Search.

Only the query string the caller built (term labels, typed topics, fixed words) is sent. API keys
go in headers, never in URLs, so no request log can ever carry a key.
"""

import html
import logging
import re
from typing import Any, Protocol
from urllib.parse import urlsplit

import httpx

log = logging.getLogger("gloss.search")
# httpx logs every request URL at INFO; queries are term labels, but keep request lines out of logs.
logging.getLogger("httpx").setLevel(logging.WARNING)

YOUTUBE_API = "https://www.googleapis.com/youtube/v3"
TAVILY_API = "https://api.tavily.com/search"
HTTP_TIMEOUT_S = 8.0
MAX_RESULTS = 5

Hit = dict[str, Any]  # {type, title, url, source, duration_s, lang, provider}

PODCAST_HOSTS = (
    "open.spotify.com/episode", "open.spotify.com/show", "podcasts.apple.com", "podcasts.google.com",
    "audioboom.com", "anchor.fm", "podbean.com", "buzzsprout.com", "castbox.fm", "jiosaavn.com/shows",
    "gaana.com/podcast", "ivm.today", "podcast",
)
SCRIPTS = (
    ((0x0900, 0x097F), "hi"), ((0x0980, 0x09FF), "bn"), ((0x0A00, 0x0A7F), "pa"), ((0x0A80, 0x0AFF), "gu"),
    ((0x0B00, 0x0B7F), "or"), ((0x0B80, 0x0BFF), "ta"), ((0x0C00, 0x0C7F), "te"), ((0x0C80, 0x0CFF), "kn"),
    ((0x0D00, 0x0D7F), "ml"), ((0x0600, 0x06FF), "ur"),
)
# A Latin title that names its language ("Repo rate explained in Malayalam") is in that language.
LANGUAGE_WORDS = {
    "hindi": "hi", "tamil": "ta", "telugu": "te", "malayalam": "ml", "kannada": "kn", "marathi": "mr",
    "bengali": "bn", "bangla": "bn", "gujarati": "gu", "punjabi": "pa", "odia": "or", "oriya": "or",
    "urdu": "ur", "हिंदी": "hi", "हिन्दी": "hi",
}
_LANGUAGE_WORD = re.compile(r"(?<![\w])(" + "|".join(LANGUAGE_WORDS) + r")(?![\w])", re.IGNORECASE)
YOUTUBE_HOSTS = ("youtube.com", "m.youtube.com", "youtu.be")
_ISO_DURATION = re.compile(r"^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$")


class SearchClient(Protocol):
    async def search(self, query: str, lang: str) -> list[Hit]: ...


def script_lang(text: str, hint: str = "") -> str | None:
    """The language a title is written in: a non-Latin script first, then a language named in the
    title ("... in Malayalam"), then Latin letters mean English; None if it can't tell."""
    for ch in text:
        cp = ord(ch)
        for (low, high), code in SCRIPTS:
            if low <= cp <= high:
                return "mr" if code == "hi" and hint == "mr" else code
    named = _LANGUAGE_WORD.search(text)
    if named:
        return LANGUAGE_WORDS[named.group(1).lower()]
    return "en" if re.search(r"[A-Za-z]{3}", text) else None


def video_lang(audio: str, title: str, hint: str = "") -> str | None:
    """YouTube's own audio language wins (it is what the viewer hears); else the title tells."""
    code = (audio or "").strip().lower().replace("_", "-").split("-")[0]
    return code or script_lang(title, hint)


def is_youtube(url: str) -> bool:
    return domain(url) in YOUTUBE_HOSTS


def iso_seconds(value: str) -> int | None:
    match = _ISO_DURATION.match(value or "")
    if not match or not any(match.groups()):
        return None
    days, hours, minutes, seconds = (int(g or 0) for g in match.groups())
    return ((days * 24 + hours) * 60 + minutes) * 60 + seconds


def domain(url: str) -> str:
    host = urlsplit(url).netloc.lower()
    return host[4:] if host.startswith("www.") else host


def is_podcast(url: str) -> bool:
    lowered = url.lower()
    return any(marker in lowered for marker in PODCAST_HOSTS)


def safe_url(url: Any) -> str | None:
    return url if isinstance(url, str) and url.startswith("https://") and len(url) <= 2000 else None


class YouTubeClient:
    def __init__(self, api_key: str) -> None:
        self._headers = {"X-Goog-Api-Key": api_key}

    async def search(self, query: str, lang: str) -> list[Hit]:
        params = {
            "part": "snippet", "type": "video", "q": query, "maxResults": MAX_RESULTS,
            "safeSearch": "strict", "videoEmbeddable": "true", "videoDuration": "medium",
            "relevanceLanguage": lang,
        }
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_S, headers=self._headers) as http:
            found = await http.get(f"{YOUTUBE_API}/search", params=params)
            found.raise_for_status()
            items = [i for i in found.json().get("items", []) if i.get("id", {}).get("videoId")]
            if not items:
                return []
            ids = ",".join(i["id"]["videoId"] for i in items)
            details = await http.get(f"{YOUTUBE_API}/videos", params={"part": "contentDetails,snippet", "id": ids})
            details.raise_for_status()
        info = {v.get("id"): v for v in details.json().get("items", [])}
        hits = []
        for item in items:
            vid = item["id"]["videoId"]
            snippet = item.get("snippet", {})
            more = info.get(vid, {})
            title = html.unescape(snippet.get("title", "")).strip()
            audio = more.get("snippet", {}).get("defaultAudioLanguage") or ""
            if not title or not re.fullmatch(r"[\w-]{6,20}", vid):
                continue
            hits.append({
                "type": "video", "title": title, "url": f"https://www.youtube.com/watch?v={vid}",
                "source": f"YouTube · {html.unescape(snippet.get('channelTitle', '')).strip()}".rstrip(" ·"),
                "duration_s": iso_seconds(more.get("contentDetails", {}).get("duration", "")),
                "lang": video_lang(audio, title, lang), "provider": "youtube",
            })
        return hits


class TavilyClient:
    def __init__(self, api_key: str) -> None:
        self._headers = {"Authorization": f"Bearer {api_key}"}

    async def search(self, query: str, lang: str) -> list[Hit]:
        body = {"query": query, "search_depth": "basic", "max_results": MAX_RESULTS, "include_answer": False}
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_S, headers=self._headers) as http:
            resp = await http.post(TAVILY_API, json=body)
        resp.raise_for_status()
        hits = []
        for result in resp.json().get("results", []):
            url = safe_url(result.get("url"))
            title = (result.get("title") or "").strip()
            if not url or not title:
                continue
            if is_youtube(url):  # a YouTube page found on the web is a video, held to the same language rule
                kind, source = "video", "YouTube"
            else:
                kind, source = ("podcast" if is_podcast(url) else "article"), domain(url)
            hits.append({
                "type": kind, "title": title[:200], "url": url,
                "source": source, "duration_s": None, "lang": script_lang(title, lang), "provider": "web",
            })
        return hits
