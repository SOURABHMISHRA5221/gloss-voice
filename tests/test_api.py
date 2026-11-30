"""Routes, error shape, samples, static serving, headers and limits."""

from app.config import Settings
from tests.conftest import FakeLLM, answer, make_client

EXPLAIN = {"question": "repo rate kya hai", "context": ["इस बार committee ने repo rate को 6.5% पर ही रखा।"], "hard_terms": ["repo rate"]}


def test_health_with_no_keys(no_key_client):
    assert no_key_client.get("/api/health").json() == {"ok": True, "gemini": False, "wispr": False, "tts": False, "tts_error": "", "youtube": False, "web_search": False}


def test_health_reports_keys():
    client = make_client(FakeLLM(), Settings(gemini_api_key="k", wispr_api_key="w"))
    assert client.get("/api/health").json() == {"ok": True, "gemini": True, "wispr": True, "tts": False, "tts_error": "", "youtube": False, "web_search": False}


def test_placeholder_keys_from_env_example_count_as_unset(monkeypatch):
    from app.config import load_settings

    monkeypatch.setenv("GEMINI_API_KEY", "your_gemini_api_key_here")
    monkeypatch.setenv("WISPR_API_KEY", "")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    settings = load_settings()
    assert not settings.has_gemini and not settings.has_wispr
    assert settings.gemini_model == "gemini-3.5-flash-lite"


def test_samples_list_skips_broken_and_misnamed_files(no_key_client):
    assert no_key_client.get("/api/samples").json() == [
        {"id": "test-finance-hi", "title": "Test: repo rate aur EMI", "language": "hi", "kind": "article"}
    ]


def test_sample_returns_full_json_with_extra_fields(no_key_client):
    body = no_key_client.get("/api/samples/test-finance-hi").json()
    assert body["blurb"] == "extra fields pass through"
    section = body["sections"][0]
    assert section["hard_terms"] == ["repo rate", "EMI", "Monetary Policy Committee"]
    assert section["sentences"][1]["id"] == "s1-2"


def test_unknown_and_unsafe_sample_ids_are_404(no_key_client):
    for sample_id in ("nope", "broken", "..%2F..%2Fetc%2Fpasswd", "UPPER"):
        r = no_key_client.get(f"/api/samples/{sample_id}")
        assert r.status_code == 404
        assert r.json()["code"] == "not_found"


def test_no_samples_dir_gives_empty_list():
    from tests.conftest import MISSING_DIR

    assert make_client(samples_dir=MISSING_DIR).get("/api/samples").json() == []


def test_unknown_api_route_and_wrong_method_use_error_shape(no_key_client):
    r = no_key_client.get("/api/nope")
    assert (r.status_code, r.json()) == (404, {"error": "No such API route.", "code": "not_found"})
    r = no_key_client.get("/api/explain")
    assert r.status_code in (404, 405)
    assert set(r.json()) == {"error", "code"}


def test_validation_error_never_echoes_input(no_key_client):
    secret_words = "mera naam xyz hai " * 60
    # Long questions are trimmed, not rejected (round 3); an over-long content sentence still fails.
    r = no_key_client.post("/api/explain", json={**EXPLAIN, "context": [secret_words]})
    assert r.status_code == 422
    assert r.json()["code"] == "invalid_request"
    assert "xyz" not in r.text


def test_unknown_language_codes_are_coerced_not_rejected():
    from app.models import coerce_explain_lang, coerce_question_lang

    assert [coerce_question_lang(v) for v in ("ur", "hi-IN", "hindi", "pa", "TA", "bn_IN", None, 7, "")] == [
        "auto", "hi", "hi", "auto", "ta", "bn", "auto", "auto", "auto"]
    assert [coerce_explain_lang(v) for v in ("ur", "hi-IN", "hindi", "hi-latn", "Hinglish", "MIX", "fr", None)] == [
        "en", "hi", "hi", "hi-Latn", "hi-Latn", "mix", "en", "en"]


def test_wispr_style_codes_reach_the_model_instead_of_a_422():
    llm = FakeLLM(answer(), answer(), answer(), {"points": [], "caught_line": "ok"})
    client = make_client(llm)
    for question_lang, explain_lang in (("ur", "hi"), ("hi-IN", "hi-IN"), ("hindi", "hindi")):
        r = client.post("/api/explain", json={**EXPLAIN, "question_lang": question_lang, "explain_lang": explain_lang})
        assert r.status_code == 200, (question_lang, r.text)
    assert "Hindi in Devanagari" in llm.calls[1][0]
    r = client.post("/api/recheck", json={"said": "x y", "lang": "ur", "explain_lang": "hi-IN",
                                          "key_points": ["k"], "section_text": "s."})
    assert r.status_code == 200


def test_csp_connect_src_follows_wispr_api_base():
    default = make_client().get("/api/health").headers["content-security-policy"]
    assert "connect-src 'self' wss://platform-api.wisprflow.ai https://platform-api.wisprflow.ai;" in default
    custom = make_client(settings=Settings(wispr_api_base="https://voice.example.test:8443/api/v1/dash"))
    csp = custom.get("/api/health").headers["content-security-policy"]
    assert "wss://voice.example.test:8443 https://voice.example.test:8443" in csp
    assert "platform-api.wisprflow.ai" not in csp
    broken = make_client(settings=Settings(wispr_api_base="javascript:alert(1)"))
    assert "wss://platform-api.wisprflow.ai" in broken.get("/").headers["content-security-policy"]


def test_placeholder_page_when_web_dir_missing(no_key_client):
    r = no_key_client.get("/")
    assert r.status_code == 200 and "Gloss Voice" in r.text


def test_serves_web_dir(tmp_path):
    (tmp_path / "index.html").write_text("<h1>home screen</h1>", encoding="utf-8")
    (tmp_path / "app.js").write_text("export {};", encoding="utf-8")
    client = make_client(web_dir=tmp_path)
    assert "home screen" in client.get("/").text
    assert client.get("/app.js").status_code == 200
    assert client.get("/api/health").json()["ok"] is True
    assert client.get("/missing.js").json()["code"] == "not_found"


def test_security_headers_and_request_id(no_key_client):
    r = no_key_client.get("/api/health")
    assert "default-src 'self'" in r.headers["content-security-policy"]
    assert r.headers["x-content-type-options"] == "nosniff"
    assert len(r.headers["x-request-id"]) == 12


def test_rate_limit_on_model_routes():
    client = make_client(FakeLLM(answer(), answer()), Settings(rate_limit_per_minute=2))
    assert client.post("/api/explain", json=EXPLAIN).status_code == 200
    assert client.post("/api/explain", json=EXPLAIN).status_code == 200
    r = client.post("/api/explain", json=EXPLAIN)
    assert (r.status_code, r.json()["code"]) == (429, "rate_limited")
    assert client.get("/api/health").status_code == 200


def test_logs_do_not_contain_what_people_say(caplog):
    client = make_client(FakeLLM(answer()))
    with caplog.at_level("INFO"):
        client.post("/api/explain", json={**EXPLAIN, "question": "repo rate kya hai mera secret"})
    assert "secret" not in caplog.text
    assert "POST /api/explain 200" in caplog.text


def test_app_imports_with_current_wispr_module():
    import app.main
    import app.wispr

    if getattr(app.wispr, "router", None) is None:
        assert make_client().post("/api/wispr/token").json()["code"] == "not_found"
    assert make_client().get("/api/health").json()["ok"] is True
    assert app.main.app is not None


def test_wispr_router_is_mounted_when_defined(monkeypatch):
    from fastapi import APIRouter

    import app.wispr as wispr

    router = APIRouter()

    @router.post("/api/wispr/token")
    async def token() -> dict:
        return {"token": "t", "expires_in": 60}

    monkeypatch.setattr(wispr, "router", router, raising=False)
    assert make_client().post("/api/wispr/token").json() == {"token": "t", "expires_in": 60}
