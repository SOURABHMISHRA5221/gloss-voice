"""Public-deploy limits: per-IP rate limit, daily Gemini cap, $PORT."""

from datetime import datetime
from pathlib import Path

from app.config import Settings, load_settings, server_port
from app.dailycap import DAILY_CAP_MESSAGE, IST, DailyCap
from app.ratelimit import PerClientLimiter, client_ip
from tests.conftest import FakeLLM, answer, make_client

EXPLAIN = {"question": "repo rate kya hai", "context": ["इस बार committee ने repo rate को 6.5% पर ही रखा।"], "hard_terms": ["repo rate"]}
CLOUD_RUN = Settings(rate_limit_per_minute=2, trust_forwarded_for=True)


def explain(client, xff=None):
    headers = {"X-Forwarded-For": xff} if xff else {}
    return client.post("/api/explain", json=EXPLAIN, headers=headers)


# --- client IP --------------------------------------------------------------------------------

def test_client_ip_uses_the_entry_google_appends_on_cloud_run():
    assert client_ip("203.0.113.9", "169.254.1.1", True) == "203.0.113.9"
    assert client_ip("6.6.6.6, 1.2.3.4, 203.0.113.9", "169.254.1.1", True) == "203.0.113.9"
    assert client_ip("[2001:db8::1]:443", None, True) == "2001:db8::1"
    assert client_ip("2001:db8::1", None, True) == "2001:db8::1"
    assert client_ip("198.51.100.7:5555", None, True) == "198.51.100.7"
    assert client_ip(None, "169.254.1.1", True) == "169.254.1.1"


def test_client_ip_ignores_forwarded_for_when_not_on_cloud_run():
    assert client_ip("6.6.6.6", "172.17.0.1", False) == "172.17.0.1"
    assert client_ip(None, None, False) == "unknown"


# --- per-IP rate limit ------------------------------------------------------------------------

def test_each_client_ip_has_its_own_limit():
    client = make_client(FakeLLM(*[answer()] * 4), CLOUD_RUN)
    assert explain(client, "203.0.113.1").status_code == 200
    assert explain(client, "203.0.113.1").status_code == 200
    r = explain(client, "203.0.113.1")
    assert (r.status_code, r.json()["code"]) == (429, "rate_limited")
    assert explain(client, "203.0.113.2").status_code == 200  # a different reader is unaffected
    assert client.post("/api/recheck", json={"said": "x y", "key_points": ["k"], "section_text": "s."},
                       headers={"X-Forwarded-For": "203.0.113.1"}).status_code == 429


def test_spoofed_left_entries_do_not_buy_a_fresh_limit():
    client = make_client(FakeLLM(*[answer()] * 3), CLOUD_RUN)
    assert explain(client, "1.1.1.1, 203.0.113.5").status_code == 200
    assert explain(client, "2.2.2.2, 203.0.113.5").status_code == 200
    assert explain(client, "3.3.3.3, 203.0.113.5").status_code == 429


def test_locally_a_forged_header_is_ignored():
    client = make_client(FakeLLM(*[answer()] * 3), Settings(rate_limit_per_minute=1))
    assert explain(client, "1.1.1.1").status_code == 200
    assert explain(client, "2.2.2.2").status_code == 429


def test_window_slides_and_idle_clients_are_evicted():
    now = [0.0]
    limiter = PerClientLimiter(2, window_s=60, max_clients=3, clock=lambda: now[0])
    assert limiter.allow("a") and limiter.allow("a") and not limiter.allow("a")
    now[0] = 61
    assert limiter.allow("a")
    for ip in ("b", "c", "d", "e"):
        limiter.allow(ip)
    assert len(limiter) <= 3  # the table is bounded
    now[0] = 500
    limiter.allow("z")
    assert len(limiter) == 1  # everyone idle for a full window was dropped


# --- daily Gemini cap -------------------------------------------------------------------------

def test_daily_cap_reached_gives_503_daily_cap_and_stops_model_calls():
    llm = FakeLLM(answer(), answer())
    client = make_client(llm, Settings(gemini_daily_cap=2))
    assert explain(client).status_code == 200
    assert explain(client).status_code == 200
    r = explain(client)
    assert (r.status_code, r.json()) == (503, {"error": DAILY_CAP_MESSAGE, "code": "daily_cap"})
    assert len(llm.calls) == 2
    recheck = client.post("/api/recheck", json={"said": "x y", "key_points": ["k"], "section_text": "s."})
    assert recheck.json()["code"] == "daily_cap"


def test_answers_without_a_model_call_do_not_use_the_cap():
    llm = FakeLLM(answer())
    client = make_client(llm, Settings(gemini_daily_cap=1))
    ambiguous = {"question": "ye kya hai", "context": ["RBI ने repo rate बढ़ाया और EMI भी बढ़ गई।"],
                 "hard_terms": ["repo rate", "EMI"]}
    for _ in range(3):
        assert client.post("/api/explain", json=ambiguous).json()["status"] == "choose"
    assert client.post("/api/explain", json={**EXPLAIN, "question": " "}).status_code == 422
    assert client.app.state.daily_cap.used == 0
    assert explain(client).status_code == 200


def test_cap_resets_at_midnight_ist_not_utc():
    clock = [datetime(2026, 11, 29, 23, 59, tzinfo=IST)]
    cap = DailyCap(1, clock=lambda: clock[0])
    assert cap.acquire() and not cap.acquire()
    clock[0] = datetime(2026, 11, 30, 0, 1, tzinfo=IST)
    assert cap.acquire()
    # 18:29 UTC on 30 Nov is still 30 Nov in India; 18:31 UTC is already 1 Dec.
    clock[0] = datetime.fromisoformat("2026-11-30T18:29:00+00:00")
    assert not cap.acquire()
    clock[0] = datetime.fromisoformat("2026-11-30T18:31:00+00:00")
    assert cap.acquire()


def test_cap_reset_through_the_api():
    clock = [datetime(2026, 11, 29, 22, 0, tzinfo=IST)]
    client = make_client(FakeLLM(answer(), answer()), daily_cap=DailyCap(1, clock=lambda: clock[0]))
    assert explain(client).status_code == 200
    assert explain(client).json()["code"] == "daily_cap"
    clock[0] = datetime(2026, 11, 30, 0, 0, 1, tzinfo=IST)
    assert explain(client).status_code == 200


# --- settings and $PORT -----------------------------------------------------------------------

def test_port_defaults_to_8000_and_follows_env():
    assert server_port({}) == 8000
    assert server_port({"PORT": "8080"}) == 8080
    for bad in ("", "abc", "0", "70000", "-1"):
        assert server_port({"PORT": bad}) == 8000


def test_dockerfile_starts_through_the_port_aware_entrypoint():
    dockerfile = (Path(__file__).resolve().parent.parent / "Dockerfile").read_text()
    assert 'CMD ["python", "-m", "app"]' in dockerfile
    assert "server_port()" in dockerfile  # health check uses the same port


def test_limit_settings_from_env():
    s = load_settings({"GEMINI_DAILY_CAP": "50", "RATE_LIMIT_PER_MINUTE": "5", "K_SERVICE": "gloss-voice"})
    assert (s.gemini_daily_cap, s.rate_limit_per_minute, s.trust_forwarded_for) == (50, 5, True)
    d = load_settings({"GEMINI_DAILY_CAP": "lots", "RATE_LIMIT_PER_MINUTE": "0"})
    assert (d.gemini_daily_cap, d.rate_limit_per_minute, d.trust_forwarded_for) == (2000, 20, False)
