"""POST /api/tts with a fake Google client: voice choice, cache, caps, limits and fallbacks."""

from typing import Any

from app.config import Settings, load_settings
from app.tts import AudioCache, language_code, pick_voice, voice_language
from tests.conftest import make_client

VOICES = [
    {"name": "hi-IN-Standard-A", "languageCodes": ["hi-IN"]},
    {"name": "hi-IN-Wavenet-A", "languageCodes": ["hi-IN"]},
    {"name": "hi-IN-Chirp3-HD-Puck", "languageCodes": ["hi-IN"]},
    {"name": "hi-IN-Chirp3-HD-Kore", "languageCodes": ["hi-IN"]},
    {"name": "ta-IN-Neural2-A", "languageCodes": ["ta-IN"]},
    {"name": "ta-IN-Standard-A", "languageCodes": ["ta-IN"]},
    {"name": "en-IN-Chirp3-HD-Aoede", "languageCodes": ["en-IN"]},
    {"name": "en-IN-Chirp-HD-D", "languageCodes": ["en-IN"]},
]


class FakeTTS:
    def __init__(self, voices: list[dict[str, Any]] | Exception = VOICES, fail: Exception | None = None) -> None:
        self.voices = voices
        self.fail = fail
        self.calls: list[tuple[str, str, str]] = []
        self.voice_calls = 0

    async def list_voices(self) -> list[dict[str, Any]]:
        self.voice_calls += 1
        if isinstance(self.voices, Exception):
            raise self.voices
        return self.voices

    async def synthesize(self, text: str, voice: str, language: str) -> bytes:
        self.calls.append((text, voice, language))
        if self.fail:
            raise self.fail
        return b"ID3" + text.encode()


def client_with(fake: FakeTTS | None, **settings: Any):
    return make_client(settings=Settings(**settings), tts_client=fake)


# ---- voice choice ----

def test_pick_voice_prefers_chirp3_hd_then_a_preferred_name():
    assert pick_voice(VOICES, "hi-IN") == "hi-IN-Chirp3-HD-Kore"
    assert pick_voice(VOICES, "en-IN") == "en-IN-Chirp3-HD-Aoede"


def test_pick_voice_falls_back_to_neural2_and_none_for_unknown_language():
    assert pick_voice(VOICES, "ta-IN") == "ta-IN-Neural2-A"
    assert pick_voice(VOICES, "te-IN") is None


def test_language_follows_the_script_of_the_text():
    assert language_code("रेपो रेट क्या है", "en") == "hi-IN"
    assert language_code("रेपो रेट म्हणजे", "mr") == "mr-IN"
    assert language_code("ரெப்போ விகிதம்", "hi") == "ta-IN"
    assert language_code("రెపో రేటు", "te-IN") == "te-IN"
    assert language_code("রেপো রেট", "bn") == "bn-IN"


def test_latin_text_uses_indian_english_even_for_hinglish():
    assert language_code("Repo rate ka matlab hai", "hi-Latn") == "en-IN"
    assert language_code("The repo rate is unchanged.", "en") == "en-IN"


def test_voice_language_reads_the_voice_name():
    assert voice_language("ta-IN-Chirp3-HD-Kore", "x") == "ta-IN"
    assert voice_language("odd", "en-IN") == "en-IN"


# ---- the route ----

def test_tts_returns_mp3_with_voice_header():
    fake = FakeTTS()
    resp = client_with(fake).post("/api/tts", json={"text": "रेपो रेट क्या है?", "lang": "hi"})
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "audio/mpeg"
    assert resp.headers["x-tts-voice"] == "hi-IN-Chirp3-HD-Kore"
    assert "max-age" in resp.headers["cache-control"]
    assert resp.content.startswith(b"ID3")
    assert fake.calls == [("रेपो रेट क्या है?", "hi-IN-Chirp3-HD-Kore", "hi-IN")]


def test_language_without_a_voice_falls_back_to_indian_english_voice():
    fake = FakeTTS()
    resp = client_with(fake).post("/api/tts", json={"text": "రెపో రేటు", "lang": "te"})
    assert resp.status_code == 200
    assert fake.calls[0][1:] == ("en-IN-Chirp3-HD-Aoede", "en-IN")


def test_repeated_text_comes_from_the_cache_and_costs_nothing():
    fake = FakeTTS()
    client = client_with(fake, tts_daily_char_cap=20)
    first = client.post("/api/tts", json={"text": "Repo rate is a rate.", "lang": "en"})
    again = client.post("/api/tts", json={"text": "Repo rate is a rate.", "lang": "en"})
    assert first.status_code == again.status_code == 200
    assert first.content == again.content
    assert len(fake.calls) == 1
    assert fake.voice_calls == 1  # the voices list is fetched once


def test_daily_character_cap_answers_tts_unavailable():
    fake = FakeTTS()
    client = client_with(fake, tts_daily_char_cap=10)
    assert client.post("/api/tts", json={"text": "short", "lang": "en"}).status_code == 200
    resp = client.post("/api/tts", json={"text": "this is longer", "lang": "en"})
    assert resp.status_code == 503
    assert resp.json()["code"] == "tts_unavailable"
    assert len(fake.calls) == 1


def test_no_credentials_means_tts_unavailable_and_health_says_so():
    client = client_with(None)
    resp = client.post("/api/tts", json={"text": "hello", "lang": "en"})
    assert resp.status_code == 503
    assert resp.json() == {"error": "Natural voice isn't available right now.", "code": "tts_unavailable"}
    assert client.get("/api/health").json()["tts"] is False
    assert client_with(FakeTTS()).get("/api/health").json()["tts"] is True


def test_google_error_is_503_and_backs_off_without_retrying_every_request():
    fake = FakeTTS(fail=RuntimeError("boom with secret text"))
    client = client_with(fake)
    first = client.post("/api/tts", json={"text": "one", "lang": "en"})
    second = client.post("/api/tts", json={"text": "two", "lang": "en"})
    assert first.status_code == second.status_code == 503
    assert first.json()["code"] == "tts_unavailable"
    assert len(fake.calls) == 1


def test_voices_list_error_is_503():
    resp = client_with(FakeTTS(voices=RuntimeError("no auth"))).post("/api/tts", json={"text": "hi", "lang": "en"})
    assert resp.status_code == 503 and resp.json()["code"] == "tts_unavailable"


def test_text_over_600_chars_or_empty_is_rejected_before_google():
    fake = FakeTTS()
    client = client_with(fake)
    assert client.post("/api/tts", json={"text": "a" * 601, "lang": "en"}).status_code == 422
    assert client.post("/api/tts", json={"text": "   ", "lang": "en"}).status_code == 422
    assert client.post("/api/tts", json={"text": "a" * 600, "lang": "en"}).status_code == 200
    assert len(fake.calls) == 1


def test_tts_has_its_own_per_ip_rate_limit():
    fake = FakeTTS()
    client = client_with(fake, rate_limit_per_minute=1)  # TTS allows 3x
    codes = [client.post("/api/tts", json={"text": f"line {i}", "lang": "en"}).status_code for i in range(4)]
    assert codes == [200, 200, 200, 429]


def test_audio_cache_evicts_least_recent_by_size():
    cache = AudioCache(max_bytes=10)
    cache.put("a", b"12345")
    cache.put("b", b"12345")
    assert cache.get("a") == b"12345"  # a is now most recent
    cache.put("c", b"123")
    assert cache.get("b") is None and cache.get("a") and cache.get("c")
    cache.put("huge", b"x" * 11)
    assert cache.get("huge") is None


def test_settings_turn_tts_on_only_with_credentials():
    assert load_settings({}).tts_enabled is False
    assert load_settings({"K_SERVICE": "gloss"}).tts_enabled is True
    # A machine-wide credentials file may belong to another project: never enough on its own.
    assert load_settings({"GOOGLE_APPLICATION_CREDENTIALS": "/x.json"}).tts_enabled is False
    assert load_settings({"TTS_ENABLED": "true"}).tts_enabled is True
    assert load_settings({"TTS_ENABLED": "false"}).tts_enabled is False
    assert load_settings({}).tts_daily_char_cap == 200_000
    assert load_settings({"TTS_DAILY_CHAR_CAP": "5000"}).tts_daily_char_cap == 5000


# ---- one bad text never switches natural voice off for everyone (review, 30 Nov) ----

def _http_error(status: int) -> Exception:
    import httpx

    request = httpx.Request("POST", "https://texttospeech.googleapis.com/v1/text:synthesize")
    return httpx.HTTPStatusError("err", request=request, response=httpx.Response(status, request=request))


def test_punctuation_only_text_is_422_and_never_reaches_google():
    fake = FakeTTS()
    client = client_with(fake)
    resp = client.post("/api/tts", json={"text": "... !!", "lang": "en"})
    assert (resp.status_code, resp.json()["code"]) == (422, "nothing_to_say")
    assert fake.calls == []
    assert client.post("/api/tts", json={"text": "fine", "lang": "en"}).status_code == 200


def test_google_400_for_one_text_does_not_back_off():
    class OneBad(FakeTTS):
        async def synthesize(self, text, voice, language):
            if text == "bad":
                self.calls.append((text, voice, language))
                raise _http_error(400)
            return await super().synthesize(text, voice, language)

    client = client_with(OneBad())
    assert client.post("/api/tts", json={"text": "bad", "lang": "en"}).status_code == 503
    assert client.post("/api/tts", json={"text": "good", "lang": "en"}).status_code == 200


def test_google_429_backs_off():
    fake = FakeTTS(fail=_http_error(429))
    client = client_with(fake)
    assert client.post("/api/tts", json={"text": "one", "lang": "en"}).status_code == 503
    assert client.post("/api/tts", json={"text": "two", "lang": "en"}).status_code == 503
    assert len(fake.calls) == 1


def test_health_names_the_failure_without_any_text():
    client = client_with(FakeTTS(fail=_http_error(403)))
    assert client.get("/api/health").json()["tts_error"] == ""
    client.post("/api/tts", json={"text": "secret words here", "lang": "en"})
    assert client.get("/api/health").json()["tts_error"] == "synthesize:HTTPStatusError:403"

    no_auth = client_with(FakeTTS(voices=RuntimeError("secret")))
    no_auth.post("/api/tts", json={"text": "hi", "lang": "en"})
    assert no_auth.get("/api/health").json()["tts_error"] == "voices:RuntimeError"


def test_empty_voices_list_is_not_cached():
    fake = FakeTTS(voices=[])
    client = client_with(fake)
    assert client.post("/api/tts", json={"text": "one", "lang": "en"}).status_code == 503
    fake.voices = VOICES
    assert client.post("/api/tts", json={"text": "two", "lang": "en"}).status_code == 200
