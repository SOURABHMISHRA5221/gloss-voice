"""What's next, Learn more and Search (briefs/round3-next.md): picks from YouTube and Tavily.

Privacy: the only words that leave are term labels (the graph's English label, or the hard term as
the lesson writes it), the topic a reader typed into the search box, and fixed words. Terms the
client sends are kept only if they are lesson hard terms, graph concepts or lexicon terms, so a
question can never be smuggled out through ?terms=.

Every query is cached 24 h by (source, query, lang). Daily caps count fresh upstream searches;
past a cap only cached results are served. A source with no key, a cap or an error just gives
fewer items: these routes never fail because of a source.
"""

import asyncio
import logging
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable

from app.dailycap import DailyCap
from app.graph import Concept, Knowledge, Persona
from app.lexicon import LEXICON
from app.search_clients import Hit, SearchClient

log = logging.getLogger("gloss.recs")

CACHE_TTL_S = 24 * 3600
CACHE_ENTRIES = 2000
MAX_TERMS_IN = 10
TOP_TERMS = 3
MAX_NEXT = 6
FAILURE_TTL_S = 600  # a failed query is not retried for 10 minutes
MIN_NEXT = 3
LANG_NAMES = {"hi": "Hindi", "ta": "Tamil", "te": "Telugu", "mr": "Marathi", "bn": "Bengali"}
READY = {"ready": True, "prerequisite": None, "text": "Ready for you"}


def base_lang(lang: str) -> str:
    """'hi-Latn' / 'mix' / 'hi-IN' -> 'hi'; unknown -> 'en'."""
    code = (lang or "").strip().lower().replace("_", "-")
    if code == "mix":
        return "hi"
    code = code.split("-")[0]
    return code if code in LANG_NAMES or code == "en" else "en"


def fit_videos(hits: list[Hit], lang: str) -> list[Hit]:
    """relevanceLanguage is only a hint (live 30 Nov: a Malayalam video for an English reader, a
    Hindi one for a Tamil reader). Keep a video only if its detected language is the reader's or
    English, the reader's first; drop unknown-language videos. Other results pass unchanged."""
    allowed = {lang, "en"}
    videos = [h for h in hits if h["type"] == "video" and h.get("lang") in allowed]
    videos.sort(key=lambda h: h.get("lang") != lang)  # stable: the reader's language first
    return videos + [h for h in hits if h["type"] != "video"]


def video_query(label: str) -> str:
    return f"{label} explained"


def article_query(label: str, lang: str) -> str:
    name = LANG_NAMES.get(lang)
    return f"{label} explained in {name}" if name else f"{label} explained"


def podcast_query(label: str) -> str:
    return f"{label} podcast episode"


class TTLCache:
    def __init__(self, ttl_s: float = CACHE_TTL_S, max_entries: int = CACHE_ENTRIES,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self._ttl, self._max, self._clock = ttl_s, max_entries, clock
        self._items: OrderedDict[tuple[str, str, str], tuple[float, list[Hit]]] = OrderedDict()

    def get(self, key: tuple[str, str, str]) -> list[Hit] | None:
        entry = self._items.get(key)
        if entry is None:
            return None
        if self._clock() >= entry[0]:  # entry[0] is its expiry time
            del self._items[key]
            return None
        self._items.move_to_end(key)
        return entry[1]

    def put(self, key: tuple[str, str, str], hits: list[Hit], ttl_s: float | None = None) -> None:
        self._items[key] = (self._clock() + (self._ttl if ttl_s is None else ttl_s), list(hits))
        self._items.move_to_end(key)
        while len(self._items) > self._max:
            self._items.popitem(last=False)


@dataclass
class Spend:
    youtube: int = 0
    web: int = 0

    def header(self) -> str:
        return f"youtube={self.youtube},web={self.web}"


@dataclass(frozen=True)
class Target:
    """One reader term to find material for."""

    term: str  # as the lesson writes it (shown in "covers")
    label: str  # what is searched: the graph's label when known
    concept: Concept | None = field(default=None, compare=False)


class Source:
    """One upstream (YouTube or Tavily) with its cap and the shared cache."""

    def __init__(self, name: str, client: SearchClient | None, cap: DailyCap, limit: int, cache: TTLCache,
                 typed_share: int = 2) -> None:
        self.name, self.client, self.cap, self.limit, self.cache = name, client, cap, limit, cache
        self.typed_share = typed_share  # typed search may use at most 1/typed_share of the day's cap

    @property
    def enabled(self) -> bool:
        return self.client is not None

    async def find(self, query: str, lang: str, spend: Spend, *, typed: bool = False) -> list[Hit]:
        if self.client is None:
            return []
        key = (self.name, query.lower(), lang)
        cached = self.cache.get(key)
        if cached is not None:
            return cached
        if typed and self.cap.used >= self.limit // self.typed_share:
            return []  # typed search can't starve What's next
        if not self.cap.acquire():
            return []
        setattr(spend, self.name, getattr(spend, self.name) + 1)
        try:
            hits = await self.client.search(query, lang)
        except Exception as exc:  # noqa: BLE001 - any failure means "fewer picks", never an error
            log.warning("%s search failed: %s", self.name, type(exc).__name__)
            # Remember the failure briefly, so a broken key or quota error can't drain the cap
            # one retry at a time.
            self.cache.put(key, [], ttl_s=FAILURE_TTL_S)
            return []
        self.cache.put(key, hits)
        return hits


class Recommender:
    def __init__(self, youtube: Source, web: Source, knowledge: Knowledge | None) -> None:
        self.youtube, self.web, self.knowledge = youtube, web, knowledge
        concepts = knowledge.graph.concepts if knowledge else []
        self._by_id = {c.id: c for c in concepts}
        dependants: dict[str, int] = {}
        for c in concepts:
            for p in c.prerequisites:
                dependants[p] = dependants.get(p, 0) + 1
        self._importance = dependants
        self._lexicon = {e.term.lower(): e.term for e in LEXICON}

    # ---- terms ----
    def concept(self, term: str) -> Concept | None:
        return self.knowledge.concept_for(term) if self.knowledge else None

    def target(self, term: str) -> Target:
        c = self.concept(term)
        return Target(term, c.label if c else term, c)

    def _same(self, a: Target, b: Target) -> bool:
        return (a.concept is not None and a.concept is b.concept) or a.term.lower() == b.term.lower()

    def _dedupe(self, targets: list[Target]) -> list[Target]:
        kept: list[Target] = []
        for t in targets:
            if not any(self._same(t, k) for k in kept):
                kept.append(t)
        return kept

    def next_targets(self, sample: dict[str, Any], persona: Persona | None, asked: list[str]) -> list[Target]:
        hard = [t for sec in sample.get("sections", []) for t in sec.get("hard_terms", [])]
        hard_targets = [self.target(t) for t in hard]
        chosen: list[Target] = []
        for raw in asked[:MAX_TERMS_IN]:
            wanted = self.target(raw.strip())
            in_lesson = next((h for h in hard_targets if self._same(wanted, h)), None)
            if in_lesson:
                chosen.append(in_lesson)
            elif wanted.concept is not None:  # a graph concept from elsewhere: searched by its label
                chosen.append(Target(wanted.concept.label, wanted.concept.label, wanted.concept))
        chosen = self._dedupe(chosen)
        if chosen:
            return chosen[:TOP_TERMS]
        pool = self._dedupe(hard_targets)
        if persona is not None:
            pool = [t for t in pool if t.concept is None or t.concept.id not in persona.known]
        order = {id(t): i for i, t in enumerate(pool)}
        pool.sort(key=lambda t: (-self._importance.get(t.concept.id, 0) if t.concept else 0, order[id(t)]))
        return pool[:TOP_TERMS]

    def learn_more_target(self, term: str) -> Target | None:
        t = self.target(term.strip())
        if t.concept is not None:
            return Target(t.term, t.concept.label, t.concept)
        word = self._lexicon.get(term.strip().lower())
        return Target(word, word) if word else None

    # ---- readiness ----
    def readiness(self, target: Target | None, persona: Persona | None) -> dict[str, Any]:
        if target is None or target.concept is None or persona is None:
            return dict(READY)
        missing = [p for p in target.concept.prerequisites if p not in persona.known and p in self._by_id]
        if not missing:
            return dict(READY)
        label = self._by_id[missing[0]].label
        return {"ready": False, "prerequisite": label, "text": f"A stretch: read up on {label} first"}

    def item(self, hit: Hit, target: Target | None, persona: Persona | None, targets: list[Target]) -> dict[str, Any]:
        covers = [target.term] if target else []
        title = hit["title"].lower()
        covers += [t.term for t in targets if t is not target and (t.term.lower() in title or t.label.lower() in title)]
        return {**hit, "covers": covers, "readiness": self.readiness(target, persona)}

    # ---- routes ----
    async def _find(self, source: Source, query: str, lang: str, spend: Spend, *, typed: bool = False) -> list[Hit]:
        return fit_videos(await source.find(query, lang, spend, typed=typed), lang)

    async def _articles(self, label: str, lang: str, spend: Spend) -> list[Hit]:
        hits = await self._find(self.web, article_query(label, lang), lang, spend)
        if lang != "en" and not any(h["type"] == "article" for h in hits):  # English only when nothing came back
            hits = hits + await self._find(self.web, article_query(label, "en"), "en", spend)
        return [h for h in hits if h["type"] == "article"]

    async def next(self, sample: dict[str, Any], persona: Persona | None, asked: list[str], lang: str) -> tuple[list[dict], list[str], Spend]:
        lang, spend = base_lang(lang), Spend()
        targets = self.next_targets(sample, persona, asked)
        if not targets:
            return [], [], spend
        top = targets[0]
        videos, podcasts, *articles = await asyncio.gather(
            self._find(self.youtube, video_query(top.label), lang, spend),
            self._find(self.web, podcast_query(top.label), lang, spend),
            *(self._articles(t.label, lang, spend) for t in targets),
        )
        seen: set[str] = set()

        def take(hits: list[Hit], kind: str, n: int) -> list[Hit]:
            out = []
            for h in hits:
                if h["type"] == kind and h["url"] not in seen and len(out) < n:
                    seen.add(h["url"])
                    out.append(h)
            return out

        picked: list[tuple[Hit, Target]] = []
        video_hits = take(videos, "video", 2)
        picked += [(h, top) for h in video_hits[:1]]
        for target, hits in zip(targets, articles):
            picked += [(h, target) for h in take(hits, "article", 1)]
        picked += [(h, top) for h in take(podcasts, "podcast", 1)]
        picked += [(h, top) for h in video_hits[1:]]
        # Thin topics: top up to MIN_NEXT from whatever else came back (any type, not shown yet).
        leftovers = [(h, top) for h in [*videos, *podcasts]] + [(h, t) for t, hits in zip(targets, articles) for h in hits]
        for h, t in leftovers:
            if len(picked) >= MIN_NEXT:
                break
            if h["url"] not in seen:
                seen.add(h["url"])
                picked.append((h, t))
        items = [self.item(h, t, persona, targets) for h, t in picked[:MAX_NEXT]]
        return items, [t.term for t in targets], spend

    async def learn_more(self, term: str, lang: str, persona: Persona | None) -> tuple[list[dict], Spend]:
        lang, spend = base_lang(lang), Spend()
        target = self.learn_more_target(term)
        if target is None:
            return [], spend
        videos, articles = await asyncio.gather(
            self._find(self.youtube, video_query(target.label), lang, spend), self._articles(target.label, lang, spend)
        )
        hits = [h for h in videos if h["type"] == "video"][:1] + articles[:2]
        return [self.item(h, target, persona, [target]) for h in hits], spend

    async def search(self, query: str, lang: str) -> tuple[list[dict], Spend]:
        lang, spend = base_lang(lang), Spend()
        topic = " ".join(query.split())
        videos, web = await asyncio.gather(
            self._find(self.youtube, topic, lang, spend, typed=True), self._find(self.web, topic, lang, spend, typed=True)
        )
        hits = [h for h in videos if h["type"] == "video"][:3] + web[:5]
        return [self.item(h, None, None, []) for h in hits], spend
