"""Gloss Voice: FastAPI serving /api/* (CONTRACT.md) and the plain front end in web/ on one port.

Privacy: nothing the reader says is logged. Each request gets an id; logs carry only the id,
method, path, status and duration.
"""

import logging
import mimetypes
import time
import uuid
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import explain as explain_flow
from app import recheck as recheck_flow
from app.config import DEFAULT_WISPR_API_BASE, Settings, load_settings
from app.dailycap import CappedLLM, DailyCap
from app.errors import ApiError, error_response
from app.graph import load_knowledge
from app.llm import LLM, GeminiLLM
from app.models import ExplainRequest, ExplainResponse, RecheckRequest, RecheckResponse, TTSRequest
from app.ratelimit import PerClientLimiter, client_ip
from app.recs_routes import build_recommender, recs_router
from app.samples import get_sample, list_samples
from app.search_clients import SearchClient
from app.tts import GoogleTTSClient, Speaker, TTSClient

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("gloss")

ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = ROOT / "web"
SAMPLES_DIR = ROOT / "samples"
BRAND_DIR = ROOT / "brand"
DATA_DIR = ROOT / "data"

# Don't depend on the container's MIME table for brand assets.
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/svg+xml", ".svg")
# Font file names carry a version (…-v1.woff2), so browsers may keep them for a year.
FONT_CACHE = "public, max-age=31536000, immutable"
BRAND_CACHE = "public, max-age=3600"

CSP_TEMPLATE = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; media-src 'self' blob:; "
    "connect-src 'self' {wispr}; "
    "worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
)
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
}

# Read-aloud goes sentence by sentence, so it gets more requests per minute than questions do.
TTS_RATE_MULTIPLIER = 3
TTS_CACHE_CONTROL = "private, max-age=86400"

PLACEHOLDER_PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><title>Gloss Voice</title>
<body style="font-family:system-ui;padding:2rem"><h1>Gloss Voice</h1>
<p>The API is running. The front end (web/) is not in this build yet.</p></body></html>"""


def wispr_origins(api_base: str) -> str:
    """The WebSocket and HTTPS origins of WISPR_API_BASE, for the CSP connect-src."""
    parts = urlsplit(api_base)
    if parts.scheme not in ("https", "http") or not parts.netloc or any(c in parts.netloc for c in " ;'\""):
        log.warning("WISPR_API_BASE is not a valid http(s) URL; using the default Wispr origin in the CSP")
        parts = urlsplit(DEFAULT_WISPR_API_BASE)
    ws = "wss" if parts.scheme == "https" else "ws"
    return f"{ws}://{parts.netloc} {parts.scheme}://{parts.netloc}"


def security_headers(settings: Settings) -> dict[str, str]:
    return {"Content-Security-Policy": CSP_TEMPLATE.format(wispr=wispr_origins(settings.wispr_api_base)), **SECURITY_HEADERS}


def build_llm(settings: Settings) -> LLM | None:
    return GeminiLLM(settings.gemini_api_key, settings.gemini_model) if settings.has_gemini else None


def _validation_message(exc: RequestValidationError) -> str:
    """Field and reason only. Never echo the input: it may be what the reader said."""
    first = exc.errors()[0] if exc.errors() else {}
    where = ".".join(str(p) for p in first.get("loc", ()) if p != "body")
    return f"Invalid request: {where or 'body'}: {first.get('msg', 'invalid value')}"


def _install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def api_error(request: Request, exc: ApiError) -> JSONResponse:
        return error_response(exc.code, exc.message, exc.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        return error_response("invalid_request", _validation_message(exc), 422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        codes = {404: "not_found", 405: "method_not_allowed"}
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        return error_response(codes.get(exc.status_code, f"http_{exc.status_code}"), message, exc.status_code)

    @app.exception_handler(Exception)
    async def crash(request: Request, exc: Exception) -> JSONResponse:
        log.error("req=%s unhandled %s", getattr(request.state, "request_id", "-"), type(exc).__name__)
        return error_response("internal", "Something went wrong on our side. Please try again.", 500)


def _include_wispr_route(app: FastAPI) -> None:
    """v-wispr owns app/wispr.py. If it defines `router` (an APIRouter), it is mounted here.

    Import errors are not caught on purpose: a broken token route must fail loudly in tests.
    """
    from app import wispr

    router = getattr(wispr, "router", None)
    if router is not None:
        app.include_router(router)


def create_app(
    settings: Settings | None = None,
    llm: LLM | None = None,
    *,
    samples_dir: Path = SAMPLES_DIR,
    web_dir: Path = WEB_DIR,
    brand_dir: Path = BRAND_DIR,
    data_dir: Path = DATA_DIR,
    daily_cap: DailyCap | None = None,
    tts_client: TTSClient | None = None,
    youtube_client: SearchClient | None = None,
    web_client: SearchClient | None = None,
) -> FastAPI:
    settings = settings or load_settings()
    app = FastAPI(title="Gloss Voice", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.settings = settings
    model = llm if llm is not None else build_llm(settings)
    app.state.daily_cap = daily_cap or DailyCap(settings.gemini_daily_cap)
    app.state.llm = CappedLLM(model, app.state.daily_cap) if model is not None else None
    limiter = PerClientLimiter(settings.rate_limit_per_minute)
    tts_limiter = PerClientLimiter(settings.rate_limit_per_minute * TTS_RATE_MULTIPLIER)
    if tts_client is None and settings.tts_enabled:
        tts_client = GoogleTTSClient()
    app.state.speaker = Speaker(tts_client, DailyCap(settings.tts_daily_char_cap, label="TTS characters"))
    app.state.knowledge = load_knowledge(data_dir)  # None = personas off
    app.state.recs = build_recommender(settings, app.state.knowledge, youtube_client, web_client)
    headers = security_headers(settings)
    _install_error_handlers(app)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        request.state.request_id = request_id
        started = time.perf_counter()
        response = await call_next(request)
        for name, value in headers.items():
            response.headers.setdefault(name, value)
        response.headers["X-Request-ID"] = request_id
        if request.url.path.startswith("/brand/") and response.status_code == 200:
            is_font = request.url.path.endswith(".woff2")
            response.headers["Cache-Control"] = FONT_CACHE if is_font else BRAND_CACHE
        if request.url.path.startswith("/api/"):
            elapsed = (time.perf_counter() - started) * 1000
            log.info("req=%s %s %s %s %.0fms", request_id, request.method, request.url.path, response.status_code, elapsed)
        return response

    def check_rate(request: Request, which: PerClientLimiter = limiter) -> None:
        peer = request.client.host if request.client else None
        ip = client_ip(request.headers.get("x-forwarded-for"), peer, settings.trust_forwarded_for)
        if not which.allow(ip):
            raise ApiError("rate_limited", "Too many questions at once. Wait a moment and try again.", 429)

    @app.get("/api/health")
    async def health() -> dict:
        return {"ok": True, "gemini": app.state.llm is not None, "wispr": settings.has_wispr, "tts": app.state.speaker.enabled,
                "tts_error": app.state.speaker.last_error,
                "youtube": app.state.recs.youtube.enabled, "web_search": app.state.recs.web.enabled}

    @app.get("/api/samples")
    async def samples() -> list[dict]:
        return [{"id": s.id, "title": s.title, "language": s.language, "kind": s.kind} for s in list_samples(samples_dir)]

    @app.get("/api/samples/{sample_id}")
    async def sample(sample_id: str, persona: str | None = None) -> dict:
        found = get_sample(samples_dir, sample_id)
        if found is None:
            raise ApiError("not_found", "No such sample.", 404)
        if persona is None:
            return found.model_dump()
        knowledge = app.state.knowledge
        who = knowledge.persona(persona) if knowledge is not None else None
        if who is None:
            raise ApiError("unknown_persona", "No such persona.", 404)
        return knowledge.annotate(found.model_dump(), who)

    @app.get("/api/personas")
    async def personas() -> list[dict]:
        knowledge = app.state.knowledge
        return knowledge.persona_summaries() if knowledge is not None else []

    @app.get("/api/graph")
    async def graph() -> dict:
        knowledge = app.state.knowledge
        if knowledge is None:
            raise ApiError("graph_unavailable", "The knowledge graph isn't available.", 404)
        return knowledge.graph.model_dump()

    @app.post("/api/explain")
    async def explain(req: ExplainRequest, request: Request) -> ExplainResponse:
        check_rate(request)
        return await explain_flow.explain(req, app.state.llm, app.state.knowledge)

    @app.post("/api/recheck")
    async def recheck(req: RecheckRequest, request: Request) -> RecheckResponse:
        check_rate(request)
        return await recheck_flow.recheck(req, app.state.llm)

    @app.post("/api/tts")
    async def tts(req: TTSRequest, request: Request) -> Response:
        check_rate(request, tts_limiter)
        audio, voice = await app.state.speaker.speak(req.text, req.lang)
        return Response(audio, media_type="audio/mpeg", headers={"X-TTS-Voice": voice, "Cache-Control": TTS_CACHE_CONTROL})

    app.include_router(recs_router(settings, app.state.recs, samples_dir))
    _include_wispr_route(app)

    @app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
    async def unknown_api(rest: str) -> None:
        raise ApiError("not_found", "No such API route.", 404)

    # Brand assets (fonts, mascot, licence), read-only. Mounted before "/" so web/ can't shadow them.
    # StaticFiles refuses paths that resolve outside the folder and never lists directories.
    if brand_dir.is_dir():
        app.mount("/brand", StaticFiles(directory=brand_dir), name="brand")
    else:
        log.warning("brand/ not found; /brand/ assets are unavailable")

    _install_downloads(app, data_dir)
    _install_pages(app, web_dir)
    return app


def _install_downloads(app: FastAPI, data_dir: Path) -> None:
    """The Wispr dictionary for the landing page. Exactly these two files are served from data/;
    everything else there (graph.json, personas.json) stays behind the API."""

    def data_file(name: str) -> Path:
        path = data_dir / name
        if not path.is_file():
            raise ApiError("not_found", "That file isn't available.", 404)
        return path

    @app.api_route("/wispr-dictionary.csv", methods=["GET", "HEAD"], include_in_schema=False)
    async def dictionary_csv() -> FileResponse:
        return FileResponse(data_file("wispr-dictionary.csv"), media_type="text/csv; charset=utf-8",
                            filename="gloss-voice-wispr-dictionary.csv")

    @app.api_route("/wispr-dictionary.txt", methods=["GET", "HEAD"], include_in_schema=False)
    async def dictionary_txt() -> FileResponse:
        return FileResponse(data_file("wispr-dictionary.txt"), media_type="text/plain; charset=utf-8")


def _install_pages(app: FastAPI, web_dir: Path) -> None:
    """ "/" is the landing (web/landing.html, else the app), "/app" the app; then web/ as static files.

    "/app" has no trailing slash on purpose: the app's relative URLs (styles.css, app.js) then
    resolve from the site root, where the static mount serves them.
    """
    if not web_dir.is_dir():
        log.warning("web/ not found; serving a placeholder page at /")

        @app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
        async def placeholder() -> HTMLResponse:
            return HTMLResponse(PLACEHOLDER_PAGE)

        return

    @app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
    async def landing() -> FileResponse:
        page = web_dir / "landing.html"
        return FileResponse(page if page.is_file() else web_dir / "index.html")

    @app.api_route("/app", methods=["GET", "HEAD"], include_in_schema=False)
    async def app_page() -> FileResponse:
        return FileResponse(web_dir / "index.html")

    @app.api_route("/app/", methods=["GET", "HEAD"], include_in_schema=False)
    async def app_slash(request: Request) -> RedirectResponse:
        query = request.url.query
        return RedirectResponse("/app" + (f"?{query}" if query else ""), status_code=307)

    app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")


app = create_app()
