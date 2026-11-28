"""Gloss Voice: FastAPI app serving the API and the static front end on one port."""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app import service
from app.config import Settings, load_settings
from app.llm import LLM, GeminiLLM
from app.samples import SAMPLES, get_sample
from app.schemas import AskRequest, HintRequest, PassageRequest, RecheckRequest
from app.text import detect_lang, parse_passage
from app.wispr import MAX_TOKENS_PER_MINUTE, RateLimiter, WisprError, mint_client_token

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; "
    "connect-src 'self' wss://platform-api.wisprflow.ai; object-src 'none'; base-uri 'self'; "
    "frame-ancestors 'none'; form-action 'self'"
)
SECURITY_HEADERS = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
}


def build_llm(settings: Settings) -> LLM | None:
    return GeminiLLM(settings.gemini_api_key, settings.gemini_model) if settings.has_gemini else None


def create_app(settings: Settings | None = None, llm: LLM | None = None, use_env_llm: bool = True) -> FastAPI:
    settings = settings or load_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.http = httpx.AsyncClient()
        yield
        await app.state.http.aclose()

    app = FastAPI(title="Gloss Voice", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.state.settings = settings
    app.state.llm = llm if llm is not None or not use_env_llm else build_llm(settings)
    app.state.token_limiter = RateLimiter(MAX_TOKENS_PER_MINUTE)

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        for name, value in SECURITY_HEADERS.items():
            response.headers.setdefault(name, value)
        return response

    @app.get("/", include_in_schema=False)
    async def index() -> FileResponse:
        return FileResponse(STATIC_DIR / "index.html")

    @app.get("/api/config")
    async def config() -> dict:
        missing = [name for name, ok in (("GEMINI_API_KEY", settings.has_gemini), ("WISPR_API_KEY", settings.has_wispr)) if not ok]
        return {
            "gemini": app.state.llm is not None,
            "wispr": settings.has_wispr,
            "model": settings.gemini_model,
            "missing": missing,
        }

    @app.get("/api/samples")
    async def samples() -> list[dict]:
        return [{k: s[k] for k in ("id", "title", "lang", "blurb")} for s in SAMPLES]

    @app.get("/api/samples/{sample_id}")
    async def sample(sample_id: str) -> dict:
        found = get_sample(sample_id)
        if found is None:
            raise HTTPException(404, "No such sample")
        return {"id": found["id"], "title": found["title"], "lang": found["lang"], "sections": parse_passage(found["text"])}

    @app.post("/api/passage")
    async def passage(req: PassageRequest) -> dict:
        sections = parse_passage(req.text)
        if not sections:
            raise HTTPException(422, "No readable sentences in that text")
        return {"id": "pasted", "title": req.title or "Your text", "lang": detect_lang(req.text), "sections": sections}

    @app.post("/api/ask")
    async def ask(req: AskRequest) -> dict:
        return await service.ask(req, app.state.llm)

    @app.post("/api/recheck")
    async def recheck(req: RecheckRequest) -> dict:
        return await service.recheck(req, app.state.llm)

    @app.post("/api/hint")
    async def hint(req: HintRequest) -> dict:
        return service.hint(req)

    @app.post("/api/wispr/token")
    async def wispr_token() -> JSONResponse:
        if not app.state.token_limiter.allow():
            return JSONResponse({"detail": "Too many voice sessions, wait a moment."}, status_code=429)
        try:
            token = await mint_client_token(settings, app.state.http)
        except WisprError as exc:
            return JSONResponse({"detail": str(exc)}, status_code=exc.status)
        return JSONResponse(token, headers={"Cache-Control": "no-store"})

    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
    return app


app = create_app()
