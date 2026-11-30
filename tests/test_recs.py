"""What's next, Learn more and Search with faked YouTube and Tavily clients."""

from pathlib import Path
from typing import Any

import httpx
import pytest

from app import search_clients
from app.config import Settings, load_settings
from app.main import DATA_DIR, SAMPLES_DIR
from app.recs import TTLCache, article_query, base_lang, podcast_query, video_query
from app.search_clients import TavilyClient, YouTubeClient, iso_seconds, is_podcast, script_lang
from tests.conftest import FakeLLM, answer, make_client

SECRET_QUESTION = "mera beta kal school nahi gaya, repo rate kya hai"


class FakeSearch:
    def __init__(self, provider: str, fail: Exception | None = None) -> None:
        self.provider = provider
        self.fail = fail
        self.queries: list[tuple[str, str]] = []

    async def search(self, query: str, lang: str) -> list[dict[str, Any]]:
        self.queries.append((query, lang))
        if self.fail:
            raise self.fail
        n = len(self.queries)
        if self.provider == "youtube":
            return [{"type": "video", "title": f"{query} video {i}", "url": f"https://www.youtube.com/watch?v=vid{n}x{i}",
                     "source": "YouTube · Chan", "duration_s": 600, "lang": lang, "provider": "youtube"} for i in range(3)]
        kind = "podcast" if "podcast" in query else "article"
        return [{"type": kind, "title": f"{query} page {i}", "url": f"https://site{n}.example/{i}",
                 "source": f"site{n}.example", "duration_s": None, "lang": "en", "provider": "web"} for i in range(3)]


def client(yt: FakeSearch | None = None, web: FakeSearch | None = None, llm=None, **settings: Any):
    return make_client(llm, settings=Settings(**settings), samples_dir=SAMPLES_DIR, data_dir=DATA_DIR,
                       youtube_client=yt, web_client=web)


def all_queries(*fakes: FakeSearch) -> list[str]:
    return [q for f in fakes if f for q, _ in f.queries]


# ---- query building ----

def test_queries_are_term_labels_plus_fixed_words():
    assert video_query("repo rate") == "repo rate explained"
    assert article_query("repo rate", "hi") == "repo rate explained in Hindi"
    assert article_query("repo rate", "en") == "repo rate explained"
    assert podcast_query("repo rate") == "repo rate podcast episode"
    assert [base_lang(x) for x in ("hi-Latn", "mix", "ta-IN", "te", "xx", "")] == ["hi", "hi", "ta", "te", "en", "en"]


# ---- /api/next ----

def test_next_mixes_a_video_articles_and_a_podcast_for_the_readers_terms():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    r = client(yt, web).get("/api/next", params={"sample": "en-lecture-repo-emi", "persona": "asha",
                                                 "terms": "repo rate,EMI", "lang": "hi"})
    assert r.status_code == 200
    out = r.json()
    assert out["terms"][:2] == ["repo rate", "EMI"]
    types = [i["type"] for i in out["items"]]
    assert 3 <= len(types) <= 6
    assert types[0] == "video" and "article" in types and "podcast" in types
    assert out["items"][0]["covers"][0] == "repo rate"
    assert all(i["readiness"]["text"] for i in out["items"])
    assert yt.queries == [("repo rate explained", "hi")]
    assert ("repo rate explained in Hindi", "hi") in web.queries
    assert int(r.headers["x-searches"].split(",")[0].split("=")[1]) == 1


def test_next_without_terms_uses_the_personas_gaps():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    out = client(yt, web).get("/api/next", params={"sample": "en-science-photosynthesis", "persona": "ravi"}).json()
    # Ravi knows everything in the lesson except stomata and autotroph.
    assert set(out["terms"]) == {"stomata", "autotrophs"}


def test_readiness_is_a_stretch_when_a_prerequisite_is_unknown():
    out = client(FakeSearch("youtube"), FakeSearch("web")).get(
        "/api/next", params={"sample": "en-science-photosynthesis", "persona": "meena", "terms": "photosynthesis"}).json()
    first = out["items"][0]["readiness"]
    assert first["ready"] is False and first["prerequisite"] in {"chlorophyll", "stomata"}
    assert first["text"].startswith("A stretch: read up on ")


def test_privacy_only_term_labels_leave_never_question_text():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    c = client(yt, web)
    c.get("/api/next", params={"sample": "en-lecture-repo-emi", "persona": "asha", "terms": f"{SECRET_QUESTION},EMI"})
    c.get("/api/learn-more", params={"term": SECRET_QUESTION})
    sent = " ".join(all_queries(yt, web))
    assert "beta" not in sent and "school" not in sent
    assert all(q.startswith(("EMI", "Equated")) or "EMI" in q or "repo" in q.lower() for q in all_queries(yt, web))


def test_unknown_sample_is_404_and_unknown_persona_is_none():
    c = client(FakeSearch("youtube"), FakeSearch("web"))
    assert c.get("/api/next", params={"sample": "nope"}).status_code == 404
    out = c.get("/api/next", params={"sample": "en-lecture-repo-emi", "persona": "ghost"}).json()
    assert out["items"] and all(i["readiness"]["ready"] for i in out["items"])


# ---- missing keys, errors, caps, cache ----

def test_no_keys_means_empty_items_never_an_error():
    c = client()
    for path, params in (("/api/next", {"sample": "en-lecture-repo-emi"}), ("/api/learn-more", {"term": "repo rate"}),
                         ("/api/search", {"q": "photosynthesis"})):
        r = c.get(path, params=params)
        assert r.status_code == 200 and r.json()["items"] == []
    health = c.get("/api/health").json()
    assert health["youtube"] is False and health["web_search"] is False


def test_one_source_missing_still_gives_the_other():
    out = client(None, FakeSearch("web")).get("/api/learn-more", params={"term": "repo rate"}).json()
    assert [i["type"] for i in out["items"]] == ["article", "article"]


def test_upstream_failure_gives_fewer_items_not_an_error():
    r = client(FakeSearch("youtube", fail=RuntimeError("down")), FakeSearch("web")).get(
        "/api/learn-more", params={"term": "repo rate"})
    assert r.status_code == 200 and all(i["type"] == "article" for i in r.json()["items"])


def test_cache_serves_repeats_without_new_searches():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    c = client(yt, web)
    first = c.get("/api/learn-more", params={"term": "repo rate", "lang": "en"})
    again = c.get("/api/learn-more", params={"term": "Repo Rate", "lang": "en"})
    assert [i["url"] for i in first.json()["items"]] == [i["url"] for i in again.json()["items"]]
    assert again.headers["x-searches"] == "youtube=0,web=0"
    assert len(yt.queries) == 1


def test_youtube_cap_serves_cached_or_nothing():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    c = client(yt, web, youtube_daily_searches=1)
    c.get("/api/learn-more", params={"term": "repo rate"})
    out = c.get("/api/learn-more", params={"term": "inflation"}).json()
    assert len(yt.queries) == 1
    assert all(i["type"] == "article" for i in out["items"])
    cached = c.get("/api/learn-more", params={"term": "repo rate"}).json()
    assert cached["items"][0]["type"] == "video"


def test_typed_search_may_use_only_a_quarter_of_youtube_and_half_of_tavily():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    c = client(yt, web, youtube_daily_searches=4, tavily_daily_searches=2)
    c.get("/api/search", params={"q": "black holes"})
    out = c.get("/api/search", params={"q": "volcanoes"}).json()
    assert out["items"] == [] and len(yt.queries) == 1
    # What's next can still use the rest.
    assert c.get("/api/learn-more", params={"term": "repo rate"}).json()["items"][0]["type"] == "video"


def test_a_failed_query_is_not_retried_and_cannot_drain_the_cap():
    yt = FakeSearch("youtube", fail=RuntimeError("quota"))
    c = client(yt, FakeSearch("web"), youtube_daily_searches=40)
    for _ in range(5):
        c.get("/api/learn-more", params={"term": "repo rate"})
    assert len(yt.queries) == 1


def test_next_tops_up_to_three_when_only_one_source_answers():
    class ArticlesOnlyOnce(FakeSearch):
        async def search(self, query, lang):
            hits = await super().search(query, lang)
            return hits if "podcast" in query else hits[:1]  # thin: one article per term

    out = client(None, ArticlesOnlyOnce("web")).get(
        "/api/next", params={"sample": "en-lecture-repo-emi", "terms": "repo rate", "lang": "en"}).json()
    assert len(out["items"]) >= 3


def test_search_sends_the_typed_topic_and_validates_length():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    c = client(yt, web)
    out = c.get("/api/search", params={"q": "  how   vaccines work ", "lang": "ta"}).json()
    assert yt.queries == [("how vaccines work", "ta")]
    assert len([i for i in out["items"] if i["type"] == "video"]) <= 3 and len(out["items"]) <= 8
    assert c.get("/api/search", params={"q": "x" * 81}).status_code == 422
    assert c.get("/api/search", params={"q": "   "}).status_code == 422


def test_learn_more_only_for_known_terms():
    yt, web = FakeSearch("youtube"), FakeSearch("web")
    out = client(yt, web).get("/api/learn-more", params={"term": "my secret plan"}).json()
    assert out["items"] == [] and yt.queries == [] and web.queries == []


def test_recs_have_their_own_rate_limit():
    c = client(FakeSearch("youtube"), FakeSearch("web"), rate_limit_per_minute=2)
    codes = [c.get("/api/learn-more", params={"term": "repo rate"}).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_ttl_cache_expires_and_evicts():
    now = [0.0]
    cache = TTLCache(ttl_s=10, max_entries=2, clock=lambda: now[0])
    cache.put(("a", "q", "en"), [{"x": 1}])
    now[0] = 9
    assert cache.get(("a", "q", "en")) == [{"x": 1}]
    now[0] = 10
    assert cache.get(("a", "q", "en")) is None
    for k in "bcd":
        cache.put((k, "q", "en"), [])
    assert cache.get(("b", "q", "en")) is None and cache.get(("d", "q", "en")) == []


def test_settings_read_keys_and_caps():
    s = load_settings({"YOUTUBE_API_KEY": "k1", "TAVILY_API_KEY": "your_tavily_api_key_here"})
    assert s.youtube_api_key == "k1" and s.tavily_api_key == ""
    assert (s.youtube_daily_searches, s.tavily_daily_searches) == (40, 150)


# ---- the real clients, against a mock transport ----

@pytest.fixture
def transport(monkeypatch):
    seen: list[httpx.Request] = []
    real = httpx.AsyncClient

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.path == "/youtube/v3/search":
            return httpx.Response(200, json={"items": [{"id": {"videoId": "abcDEF12345"},
                                  "snippet": {"title": "Repo rate &amp; you", "channelTitle": "Econ"}}]})
        if request.url.path.endswith("/videos"):
            return httpx.Response(200, json={"items": [{"id": "abcDEF12345", "contentDetails": {"duration": "PT12M5S"},
                                  "snippet": {"defaultAudioLanguage": "hi"}}]})
        return httpx.Response(200, json={"results": [
            {"title": "रेपो रेट क्या है", "url": "https://www.example.in/repo"},
            {"title": "Money talk", "url": "https://open.spotify.com/episode/xyz"},
            {"title": "Repo rate explained in Malayalam", "url": "https://www.youtube.com/watch?v=T0rtnOtiBAM"},
            {"title": "Repo rate short", "url": "https://youtu.be/abcDEF12345"},
            {"title": "bad", "url": "javascript:alert(1)"}]})

    monkeypatch.setattr(search_clients.httpx, "AsyncClient",
                        lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    return seen


@pytest.mark.anyio
async def test_youtube_client_parses_and_keeps_the_key_out_of_urls(transport):
    hits = await YouTubeClient("SECRET-KEY").search("repo rate explained", "hi")
    assert hits == [{"type": "video", "title": "Repo rate & you", "url": "https://www.youtube.com/watch?v=abcDEF12345",
                     "source": "YouTube · Econ", "duration_s": 725, "lang": "hi", "provider": "youtube"}]
    search = transport[0]
    assert "SECRET-KEY" not in str(search.url) and search.headers["x-goog-api-key"] == "SECRET-KEY"
    params = dict(search.url.params)
    assert params["safeSearch"] == "strict" and params["videoEmbeddable"] == "true"
    assert params["relevanceLanguage"] == "hi" and params["maxResults"] == "5" and params["type"] == "video"


@pytest.mark.anyio
async def test_tavily_client_parses_types_language_and_drops_unsafe_urls(transport):
    hits = await TavilyClient("TV-KEY").search("repo rate explained in Hindi", "hi")
    assert [(h["type"], h["lang"], h["source"]) for h in hits] == [
        ("article", "hi", "example.in"), ("podcast", "en", "open.spotify.com"),
        ("video", "ml", "YouTube"), ("video", "en", "YouTube")]
    assert transport[0].headers["authorization"] == "Bearer TV-KEY" and "TV-KEY" not in str(transport[0].url)


def test_parsing_helpers():
    assert iso_seconds("PT1H2M3S") == 3723 and iso_seconds("PT45S") == 45 and iso_seconds("junk") is None
    assert is_podcast("https://podcasts.apple.com/in/podcast/x") and not is_podcast("https://rbi.org.in/x")
    assert script_lang("தமிழ் தலைப்பு") == "ta" and script_lang("తెలుగు") == "te" and script_lang("12") is None


@pytest.fixture
def anyio_backend():
    return "asyncio"


# ---- tools/prewarm.py ----

def test_prewarm_counts_searches_and_stops_at_the_budget(monkeypatch, capsys):
    import importlib.util
    import sys as _sys

    spec = importlib.util.spec_from_file_location("prewarm", Path(__file__).resolve().parent.parent / "tools" / "prewarm.py")
    prewarm = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(prewarm)
    monkeypatch.setattr(prewarm, "PACE_S", 0)
    calls = []

    def fake_get(base, path, params=None):
        calls.append(path)
        if path == "/api/health":
            return {"youtube": True, "web_search": True}, {}
        if path == "/api/samples":
            return [{"id": "s1"}, {"id": "s2"}], {}
        if path == "/api/personas":
            return [{"id": "asha", "think_lang": "hi"}], {}
        if path.startswith("/api/samples/"):
            return {"sections": [{"gaps": ["repo rate", "EMI"]}]}, {}
        return {"items": [1, 2, 3], "terms": ["repo rate"]}, {"youtube": 1, "web": 2}

    monkeypatch.setattr(prewarm, "get", fake_get)
    monkeypatch.setattr(_sys, "argv", ["prewarm", "http://x", "--youtube-budget", "3", "--web-budget", "100"])
    assert prewarm.main() == 0
    out = capsys.readouterr().out
    assert "fresh searches spent: YouTube 3" in out
    assert calls.count("/api/next") == 2 and calls.count("/api/learn-more") == 1


# ---- live bug 30 Nov 20:10: wrong-language videos (relevanceLanguage is only a hint) ----

def _video(vid: str, lang: str | None) -> dict:
    return {"type": "video", "title": f"video {vid}", "url": f"https://www.youtube.com/watch?v={vid}",
            "source": "YouTube · X", "duration_s": 300, "lang": lang, "provider": "youtube"}


class MixedLanguageYouTube(FakeSearch):
    """What YouTube really sent: Malayalam and Hindi videos mixed into other readers' results."""

    async def search(self, query, lang):
        self.queries.append((query, lang))
        return [_video("T0rtnOtiBAM", "ml"), _video("cosjtcWyWlI", "hi"), _video("enVideo0001", "en"),
                _video("taVideo0001", "ta"), _video("unknown0001", None)]


def test_english_reader_never_gets_a_malayalam_or_hindi_video():
    out = client(MixedLanguageYouTube("youtube"), FakeSearch("web")).get(
        "/api/learn-more", params={"term": "repo rate", "lang": "en"}).json()
    videos = [i for i in out["items"] if i["type"] == "video"]
    assert [v["url"][-11:] for v in videos] == ["enVideo0001"]


def test_tamil_reader_gets_tamil_first_then_english_never_hindi():
    c = client(MixedLanguageYouTube("youtube"), FakeSearch("web"))
    out = c.get("/api/learn-more", params={"term": "repo rate", "lang": "ta"}).json()
    assert [i["url"][-11:] for i in out["items"] if i["type"] == "video"] == ["taVideo0001"]
    nxt = c.get("/api/next", params={"sample": "ta-savings-interest", "persona": "meena", "lang": "ta"}).json()
    langs = [i["lang"] for i in nxt["items"] if i["type"] == "video"]
    assert langs and set(langs) <= {"ta", "en"} and langs[0] == "ta"


def test_wrong_language_youtube_links_from_the_web_are_dropped_too():
    class WebWithVideos(FakeSearch):
        async def search(self, query, lang):
            self.queries.append((query, lang))
            return [{**_video("T0rtnOtiBAM", "ml"), "provider": "web", "source": "YouTube"},
                    {"type": "article", "title": "Repo rate", "url": "https://rbi.example/a", "source": "rbi.example",
                     "duration_s": None, "lang": "en", "provider": "web"}]

    out = client(None, WebWithVideos("web")).get("/api/learn-more", params={"term": "repo rate", "lang": "en"}).json()
    assert all("T0rtnOtiBAM" not in i["url"] for i in out["items"])


def test_fit_videos_and_language_detection():
    from app.recs import fit_videos
    from app.search_clients import video_lang

    hits = [_video("a", "ml"), _video("b", "en"), _video("c", "hi"), _video("d", "hi"), _video("e", None)]
    assert [h["url"][-1] for h in fit_videos(hits, "hi")] == ["c", "d", "b"]
    assert [h["url"][-1] for h in fit_videos(hits, "en")] == ["b"]
    assert video_lang("ml", "Repo rate explained") == "ml"  # YouTube's audio language wins
    assert video_lang("en-IN", "anything") == "en"
    assert video_lang("", "Repo rate explained in Malayalam") == "ml"
    assert video_lang("", "റിപ്പോ നിരക്ക്") == "ml" and video_lang("", "ರೆಪೊ ದರ") == "kn"
    assert video_lang("", "Repo rate explained") == "en"
