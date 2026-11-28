"""POST /api/wispr/token with Wispr faked by an httpx MockTransport (no network, no real key).

Settings are injected on app.state.settings, shaped like v-core's app.config.Settings.
"""

import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import wispr

FAKE_KEY = "fl-test-not-a-real-key"
DOCS_BASE = "https://platform-api.wisprflow.ai/api/v1/dash"


def settings(key: str = FAKE_KEY, base: str = DOCS_BASE, seconds: int = 300) -> SimpleNamespace:
    return SimpleNamespace(wispr_api_key=key, wispr_api_base=base, wispr_token_seconds=seconds)


class FakeWispr:
    """Records requests and answers like Wispr's generate_access_token."""

    def __init__(self, handler=None) -> None:
        self.requests: list[httpx.Request] = []
        self._handler = handler or (lambda req: httpx.Response(
            200, json={"access_token": "jwt-abc", "expires_in": 300}))

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        return self._handler(request)


def make_client(fake: FakeWispr, cfg: SimpleNamespace | None = None,
                limiter: wispr.RateLimiter | None = None) -> TestClient:
    app = FastAPI()
    app.state.settings = cfg if cfg is not None else settings()
    app.include_router(wispr.router)
    limiter = limiter or wispr.RateLimiter(100)

    async def http_client():
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as client:
            yield client

    app.dependency_overrides[wispr.get_rate_limiter] = lambda: limiter
    app.dependency_overrides[wispr.get_http_client] = http_client
    return TestClient(app)


def test_no_key_returns_key_not_set_without_calling_wispr():
    fake = FakeWispr()
    res = make_client(fake, settings(key="")).post("/api/wispr/token")
    assert res.status_code == 503
    assert res.json() == {"error": "Key not set: WISPR_API_KEY", "code": "key_not_set"}
    assert fake.requests == []


def test_environment_is_not_a_second_config_source(monkeypatch):
    monkeypatch.setenv("WISPR_API_KEY", FAKE_KEY)
    res = make_client(FakeWispr(), settings(key="")).post("/api/wispr/token")
    assert res.json()["code"] == "key_not_set"


def test_success_returns_token_and_sends_documented_request():
    fake = FakeWispr()
    res = make_client(fake).post("/api/wispr/token")

    assert res.status_code == 200
    assert res.json() == {
        "token": "jwt-abc",
        "expires_in": 300,
        "ws_url": "wss://platform-api.wisprflow.ai/api/v1/dash/client_ws",
    }
    assert res.headers["cache-control"] == "no-store"

    (req,) = fake.requests
    assert req.method == "POST"
    assert str(req.url) == f"{DOCS_BASE}/generate_access_token"
    assert req.headers["authorization"] == f"Bearer {FAKE_KEY}"
    assert json.loads(req.content) == {"client_id": "gloss-voice-web", "duration_secs": 300}


def test_base_url_and_lifetime_come_from_settings():
    fake = FakeWispr(lambda req: httpx.Response(200, json={"access_token": "t"}))
    cfg = settings(base="http://wispr.local:9000/api/v1/dash/", seconds=120)
    res = make_client(fake, cfg).post("/api/wispr/token")

    assert str(fake.requests[0].url) == "http://wispr.local:9000/api/v1/dash/generate_access_token"
    assert json.loads(fake.requests[0].content)["duration_secs"] == 120
    assert res.json() == {"token": "t", "expires_in": 120, "ws_url": "ws://wispr.local:9000/api/v1/dash/client_ws"}


def test_org_key_never_reaches_the_browser():
    res = make_client(FakeWispr()).post("/api/wispr/token")
    assert FAKE_KEY not in res.text


@pytest.mark.parametrize("expires_in", [None, 0, -5, "300", True])
def test_bad_expires_in_falls_back_to_configured_lifetime(expires_in):
    fake = FakeWispr(lambda req: httpx.Response(200, json={"access_token": "t", "expires_in": expires_in}))
    res = make_client(fake, settings(seconds=240)).post("/api/wispr/token")
    assert res.status_code == 200
    assert res.json()["expires_in"] == 240


def test_wispr_rejects_key():
    fake = FakeWispr(lambda req: httpx.Response(401, json={"detail": "Invalid API key"}))
    res = make_client(fake).post("/api/wispr/token")
    assert res.status_code == 502
    assert res.json() == {"error": "Wispr Flow rejected WISPR_API_KEY.", "code": "wispr_refused"}


def test_wispr_server_error():
    fake = FakeWispr(lambda req: httpx.Response(500, text="boom"))
    res = make_client(fake).post("/api/wispr/token")
    assert res.status_code == 502
    assert res.json()["code"] == "wispr_refused"


def test_wispr_unreachable():
    def fail(request):
        raise httpx.ConnectError("no route", request=request)

    res = make_client(FakeWispr(fail)).post("/api/wispr/token")
    assert res.status_code == 502
    assert res.json() == {"error": "Couldn't reach Wispr Flow.", "code": "wispr_unreachable"}


@pytest.mark.parametrize("response", [
    httpx.Response(200, text="not json"),
    httpx.Response(200, json={"expires_in": 300}),
    httpx.Response(200, json={"access_token": ""}),
    httpx.Response(200, json=["access_token"]),
])
def test_wispr_bad_response(response):
    res = make_client(FakeWispr(lambda req: response)).post("/api/wispr/token")
    assert res.status_code == 502
    assert res.json()["code"] == "wispr_bad_response"


def test_rate_limit_returns_429_and_skips_wispr():
    fake = FakeWispr()
    client = make_client(fake, limiter=wispr.RateLimiter(2))
    assert [client.post("/api/wispr/token").status_code for _ in range(3)] == [200, 200, 429]
    assert client.post("/api/wispr/token").json()["code"] == "rate_limited"
    assert len(fake.requests) == 2


def test_rate_limiter_window_slides():
    now = [0.0]
    limiter = wispr.RateLimiter(2, window_s=60, clock=lambda: now[0])
    assert limiter.allow() and limiter.allow()
    assert not limiter.allow()
    now[0] = 59.9
    assert not limiter.allow()
    now[0] = 60.0
    assert limiter.allow()


def test_missing_key_does_not_use_up_rate_limit():
    limiter = wispr.RateLimiter(1)
    make_client(FakeWispr(), settings(key=""), limiter=limiter).post("/api/wispr/token")
    assert make_client(FakeWispr(), limiter=limiter).post("/api/wispr/token").status_code == 200
