"""GET /api/next, /api/learn-more, /api/search (CONTRACT.md "What's next, Learn more, Search")."""

from pathlib import Path

from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse

from app.config import Settings
from app.dailycap import DailyCap
from app.errors import ApiError
from app.graph import Knowledge
from app.ratelimit import PerClientLimiter, client_ip
from app.recs import Recommender, Source, Spend, TTLCache
from app.samples import get_sample
from app.search_clients import SearchClient, TavilyClient, YouTubeClient

MAX_QUERY = 80
RATE_MESSAGE = "Too many requests at once. Wait a moment and try again."


def build_recommender(
    settings: Settings,
    knowledge: Knowledge | None,
    youtube_client: SearchClient | None = None,
    web_client: SearchClient | None = None,
) -> Recommender:
    youtube = youtube_client or (YouTubeClient(settings.youtube_api_key) if settings.youtube_api_key else None)
    web = web_client or (TavilyClient(settings.tavily_api_key) if settings.tavily_api_key else None)
    cache = TTLCache()
    return Recommender(
        Source("youtube", youtube, DailyCap(settings.youtube_daily_searches, label="YouTube searches"),
               settings.youtube_daily_searches, cache, typed_share=4),
        Source("web", web, DailyCap(settings.tavily_daily_searches, label="Tavily searches"),
               settings.tavily_daily_searches, cache),
        knowledge,
    )


def _reply(items: list[dict], spend: Spend, **extra: object) -> JSONResponse:
    return JSONResponse({"items": items, **extra}, headers={"X-Searches": spend.header(), "Cache-Control": "no-store"})


def recs_router(settings: Settings, recs: Recommender, samples_dir: Path) -> APIRouter:
    router = APIRouter()
    limiter = PerClientLimiter(settings.rate_limit_per_minute)
    knowledge = recs.knowledge

    def check_rate(request: Request) -> None:
        peer = request.client.host if request.client else None
        if not limiter.allow(client_ip(request.headers.get("x-forwarded-for"), peer, settings.trust_forwarded_for)):
            raise ApiError("rate_limited", RATE_MESSAGE, 429)

    def persona_of(persona_id: str | None):
        return knowledge.persona(persona_id) if knowledge is not None else None

    @router.get("/api/next")
    async def next_picks(
        request: Request,
        sample: str = Query(min_length=1, max_length=80),
        persona: str | None = Query(default=None, max_length=64),
        terms: str = Query(default="", max_length=1200),
        lang: str = Query(default="en", max_length=16),
    ) -> JSONResponse:
        check_rate(request)
        found = get_sample(samples_dir, sample)
        if found is None:
            raise ApiError("not_found", "No such sample.", 404)
        asked = [t for t in (part.strip() for part in terms.split(",")) if t]
        items, used, spend = await recs.next(found.model_dump(), persona_of(persona), asked, lang)
        return _reply(items, spend, terms=used)

    @router.get("/api/learn-more")
    async def learn_more(
        request: Request,
        term: str = Query(min_length=1, max_length=80),
        lang: str = Query(default="en", max_length=16),
        persona: str | None = Query(default=None, max_length=64),
    ) -> JSONResponse:
        check_rate(request)
        items, spend = await recs.learn_more(term, lang, persona_of(persona))
        return _reply(items, spend)

    @router.get("/api/search")
    async def search(
        request: Request,
        q: str = Query(min_length=1, max_length=MAX_QUERY),
        lang: str = Query(default="en", max_length=16),
    ) -> JSONResponse:
        check_rate(request)
        if not q.strip():
            raise ApiError("invalid_request", "Type a topic to search for.", 422)
        items, spend = await recs.search(q, lang)
        return _reply(items, spend)

    return router
