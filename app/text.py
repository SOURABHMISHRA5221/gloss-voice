"""Sentences, hard terms, and term matching across Indian scripts."""

import re
from dataclasses import dataclass
from functools import lru_cache

from app.lexicon import LEXICON, Term

# Letters of Indian scripts plus word characters. U+0900-U+0DFF runs from Devanagari to Sinhala,
# so it covers Bengali, Tamil, Telugu (U+0C00-U+0C7F), Kannada and Malayalam too.
_WORD_CHARS = r"\wऀ-෿"
_INDIC = re.compile(r"[ऀ-෿]")
_SENTENCE_END = re.compile(r"(?<=[.!?।॥])\s+")
_ABBREVIATIONS = ("rs.", "dr.", "mr.", "mrs.", "ms.", "e.g.", "i.e.", "vs.", "ltd.", "no.", "st.", "approx.")
_ACRONYM = re.compile(r"(?<![\w])([A-Z]{2,6})s?(?![\w])")
_ACRONYM_STOP = {"OK", "TV", "AM", "PM", "US", "UK", "IT", "AN", "OR", "IS", "THE", "AND"}


@dataclass(frozen=True)
class TermHit:
    term: str
    topic: str
    start: int
    end: int


@lru_cache(maxsize=2048)
def term_pattern(alias: str) -> re.Pattern[str]:
    """Match an alias as a whole word. Indic spellings may carry a suffix (Tamil case endings)."""
    body = r"\s+".join(re.escape(part) for part in alias.split())
    lead = rf"(?<![{_WORD_CHARS}])"
    trail = "" if _INDIC.search(alias) else rf"(?![{_WORD_CHARS}])"
    return re.compile(lead + body + trail, re.IGNORECASE)


_LEXICON_PATTERNS: tuple[tuple[Term, tuple[re.Pattern[str], ...]], ...] = tuple(
    (t, tuple(term_pattern(a) for a in (t.term, *t.aliases))) for t in LEXICON
)


def normalize(text: str) -> str:
    text = text.lower().replace("’", "'")
    text = re.sub(rf"[^{_WORD_CHARS}'\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()




def split_sentences(paragraph: str) -> list[str]:
    parts = [p.strip() for p in _SENTENCE_END.split(paragraph.strip()) if p.strip()]
    merged: list[str] = []
    for part in parts:
        if merged and merged[-1].lower().endswith(_ABBREVIATIONS):
            merged[-1] = f"{merged[-1]} {part}"
        else:
            merged.append(part)
    return merged




def find_terms(sentence: str) -> list[TermHit]:
    """Hard terms in one sentence, in reading order, without overlaps (longest wins)."""
    candidates: list[tuple[int, int, Term]] = []
    for term, patterns in _LEXICON_PATTERNS:
        for pat in patterns:
            for m in pat.finditer(sentence):
                candidates.append((m.start(), m.end(), term))
    for m in _ACRONYM.finditer(sentence):
        word = m.group(1)
        if word not in _ACRONYM_STOP:
            candidates.append((m.start(), m.end(), Term(word, "general")))
    candidates.sort(key=lambda c: (c[0], -(c[1] - c[0])))
    hits: list[TermHit] = []
    taken_until = -1
    seen: set[str] = set()
    for start, end, term in candidates:
        if start < taken_until:
            continue
        taken_until = end
        if term.term.lower() in seen:
            continue
        seen.add(term.term.lower())
        hits.append(TermHit(term.term, term.topic, start, end))
    return hits




def topic_for(term: str) -> str:
    for t in LEXICON:
        if t.term.lower() == term.lower():
            return t.topic
    return "general"
