"""Passage parsing: sentences, sections, hard terms, and term matching across scripts."""

import re
from dataclasses import dataclass

from app.lexicon import LEXICON, Term

SECTION_MAX_SENTENCES = 6
MAX_HEADING_WORDS = 9

# Letters of Indian scripts (Devanagari through Malayalam) plus word characters.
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


def _pattern(alias: str) -> re.Pattern[str]:
    """Match an alias as a whole word. Indic spellings may carry a suffix (Tamil case endings)."""
    body = r"\s+".join(re.escape(part) for part in alias.split())
    lead = rf"(?<![{_WORD_CHARS}])"
    trail = "" if _INDIC.search(alias) else rf"(?![{_WORD_CHARS}])"
    return re.compile(lead + body + trail, re.IGNORECASE)


_LEXICON_PATTERNS: tuple[tuple[Term, tuple[re.Pattern[str], ...]], ...] = tuple(
    (t, tuple(_pattern(a) for a in (t.term, *t.aliases))) for t in LEXICON
)


def normalize(text: str) -> str:
    text = text.lower().replace("’", "'")
    text = re.sub(rf"[^{_WORD_CHARS}'\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def detect_lang(text: str) -> str:
    counts = {
        "hi": len(re.findall(r"[ऀ-ॿ]", text)),
        "bn": len(re.findall(r"[ঀ-৿]", text)),
        "ta": len(re.findall(r"[஀-௿]", text)),
    }
    lang, count = max(counts.items(), key=lambda kv: kv[1])
    latin = len(re.findall(r"[A-Za-z]", text))
    return lang if count > latin * 0.3 and count > 0 else "en"


def split_sentences(paragraph: str) -> list[str]:
    parts = [p.strip() for p in _SENTENCE_END.split(paragraph.strip()) if p.strip()]
    merged: list[str] = []
    for part in parts:
        if merged and merged[-1].lower().endswith(_ABBREVIATIONS):
            merged[-1] = f"{merged[-1]} {part}"
        else:
            merged.append(part)
    return merged


def _is_heading(line: str, has_more: bool) -> bool:
    if line.startswith("#"):
        return True
    words = line.split()
    return has_more and 0 < len(words) <= MAX_HEADING_WORDS and not re.search(r"[.!?।:,;]$", line)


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


def terms_in_utterance(utterance: str) -> list[Term]:
    """Lexicon terms the person named while speaking, in any script."""
    found = [t for t, pats in _LEXICON_PATTERNS if any(p.search(utterance) for p in pats)]
    # Drop terms whose name is contained in a longer match ("repo rate" inside "reverse repo rate").
    return [t for t in found if not any(o is not t and t.term.lower() in o.term.lower() for o in found)]


def topic_for(term: str) -> str:
    for t in LEXICON:
        if t.term.lower() == term.lower():
            return t.topic
    return "general"


def parse_passage(text: str) -> list[dict]:
    """Split text into sections of sentences. A heading or every 6 sentences starts a section."""
    lines = [ln.strip() for ln in text.replace("\r\n", "\n").split("\n")]
    lines = [ln for ln in lines if ln]
    sections: list[dict] = []
    current: dict | None = None
    index = 0

    def new_section(heading: str | None) -> dict:
        section = {"index": len(sections), "heading": heading, "sentences": []}
        sections.append(section)
        return section

    for pos, line in enumerate(lines):
        if _is_heading(line, has_more=pos < len(lines) - 1):
            current = new_section(line.lstrip("#").strip())
            continue
        for sentence in split_sentences(line):
            if current is None or len(current["sentences"]) >= SECTION_MAX_SENTENCES:
                current = new_section(None)
            hits = find_terms(sentence)
            current["sentences"].append(
                {"index": index, "text": sentence, "terms": [{"term": h.term, "topic": h.topic, "start": h.start, "end": h.end} for h in hits]}
            )
            index += 1
    return [s for s in sections if s["sentences"]]
