"""Which term is the reader asking about?

Context is the current sentence plus the two before it (oldest first). The passage's own
hard_terms are the candidates; the built-in lexicon only adds spoken spellings ("रेपो रेट")
and steps in when no hard term is in the window.

- A term named in the question wins.
- "This/that" (ye/woh, idhu/adhu) means the most recent hard term. If the most recent sentence
  with a hard term holds several, that's ambiguous: offer them as choices instead of guessing.
- Anything else is left "open" for the model, which may answer or ask the reader to choose.
"""

import re
from dataclasses import dataclass, field

from app.lexicon import LEXICON
from app.text import find_terms, normalize, term_pattern, topic_for

MAX_CHOICES = 3
_SMALL_WORDS = frozenset({"of", "and", "the", "for", "on", "in", "to"})

DEICTIC = (
    "this", "that", "it", "these", "those", "meaning", "mean",
    "ye", "yeh", "yah", "ya", "woh", "wo", "vo", "voh", "iska", "uska", "ise", "use", "isme", "isse",
    "ये", "यह", "वो", "वह", "इसका", "उसका", "इसे", "उसे", "इसमें", "इसमे", "मतलब",
    "இது", "அது", "இதன்", "இதை", "அதை", "இதுக்கு", "அர்த்தம்", "idhu", "adhu", "ithu", "athu",
    "हे", "ते", "हा", "ही", "याचा", "अर्थ",
    "এটা", "ওটা", "এই", "ওই", "এটার", "মানে", "eta", "ota",
    "ఇది", "అది", "దీని", "దాని", "దీన్ని", "దానికి", "దీనికి", "అర్థం", "idi", "adi", "deeni", "daani",
)
_DEICTIC = frozenset(DEICTIC)


@dataclass(frozen=True)
class Candidate:
    term: str
    topic: str
    index: int  # sentence index in the context window
    start: int  # character offset in that sentence


@dataclass(frozen=True)
class Anchor:
    kind: str  # "term" | "choose" | "open"
    term: str = ""
    quote_index: int = -1
    choices: tuple[str, ...] = ()
    candidates: tuple[Candidate, ...] = field(default_factory=tuple)


def _spellings(term: str) -> tuple[str, ...]:
    """The term plus its lexicon aliases, so "रेपो रेट" in speech or text finds "repo rate".

    Only a lexicon headword borrows the aliases. A term that is merely some entry's alias keeps
    its own spelling, so a hard term like "FD" doesn't start matching every "fixed deposit".
    """
    for entry in LEXICON:
        if entry.term.lower() == term.lower():
            return (term, *entry.aliases)
    return (term,)


def _initials(term: str) -> str:
    return "".join(w[0] for w in re.findall(r"[A-Za-z]+", term) if w.lower() not in _SMALL_WORDS).upper()


def _is_abbreviation(word: str, spellings: tuple[str, ...]) -> bool:
    """A short single word that is written in capitals somewhere ("NAV", "FD", "RBI")."""
    return 2 <= len(word) <= 6 and " " not in word and any(s.isupper() and s.lower() == word.lower() for s in (word, *spellings))


def same_term(a: str, b: str) -> bool:
    """True for one term written as a word and its abbreviation: "SDF" / "Standing Deposit Facility"
    (initials), or a lexicon pair such as "RBI" / "Reserve Bank". Distinct terms that the lexicon
    merely relates ("compounding" / "compound interest") stay separate."""
    a, b = a.strip(), b.strip()
    if a.lower() == b.lower():
        return True
    short, full = sorted((a, b), key=len)
    if 2 <= len(short) <= 6 and " " not in short and " " in full and _initials(full) == short.upper():
        return True
    if not _is_abbreviation(short, (*_spellings(short), *_spellings(full))):
        return False
    return full.lower() in (s.lower() for s in _spellings(short)) or short.lower() in (s.lower() for s in _spellings(full))


def collapse(terms: list[str]) -> list[str]:
    """Drop repeats and abbreviation pairs, keeping the first position and the fuller name."""
    kept: list[str] = []
    for term in terms:
        match = next((k for k in kept if same_term(k, term)), None)
        if match is None:
            kept = [*kept, term]
        elif len(term) > len(match):
            kept = [term if k == match else k for k in kept]
    return kept


def _merge_pairs(cands: list[Candidate]) -> list[Candidate]:
    """One candidate per term: an abbreviation pair becomes the full name at the later place."""
    merged: list[Candidate] = []
    for c in cands:
        match = next((m for m in merged if same_term(m.term, c.term)), None)
        if match is None:
            merged = [*merged, c]
            continue
        full = max((match.term, c.term), key=len)
        topic = next((t for t in (topic_for(full), c.topic, match.topic) if t != "general"), "general")
        merged = [m for m in merged if m is not match] + [Candidate(full, topic, c.index, c.start)]
    return merged


def _hard_term_hits(sentence: str, hard_terms: list[str]) -> list[tuple[int, str]]:
    hits: list[tuple[int, str]] = []
    for term in hard_terms:
        starts = [m.start() for s in _spellings(term) for m in term_pattern(s).finditer(sentence)]
        if starts:
            hits.append((min(starts), term))
    # Drop a term found only inside a longer one at the same place ("repo rate" in "reverse repo rate").
    return [
        (pos, t) for pos, t in hits
        if not any(o != t and t.lower() in o.lower() and op <= pos for op, o in hits)
    ]


def window_candidates(context: list[str], hard_terms: list[str]) -> list[Candidate]:
    """Candidates oldest to most recent; each term once, at its latest place."""
    found: list[Candidate] = []
    for i, sentence in enumerate(context):
        hits = _hard_term_hits(sentence, hard_terms)
        found.extend(Candidate(t, topic_for(t), i, pos) for pos, t in hits)
    if not found:  # no curated terms here: fall back to the lexicon
        for i, sentence in enumerate(context):
            found.extend(Candidate(h.term, h.topic, i, h.start) for h in find_terms(sentence))
    found.sort(key=lambda c: (c.index, c.start))
    latest: dict[str, Candidate] = {}
    for c in found:
        latest.pop(c.term.lower(), None)
        latest[c.term.lower()] = c
    return _merge_pairs(list(latest.values()))


def is_deictic(question: str) -> bool:
    return any(word in _DEICTIC for word in normalize(question).split())


def named_term(question: str, terms: list[str]) -> str:
    """The longest of `terms` the question names, in any spelling; "" if none."""
    named = [t for t in terms if any(term_pattern(s).search(question) for s in _spellings(t))]
    return max(named, key=len) if named else ""


def anchor(question: str, context: list[str], hard_terms: list[str]) -> Anchor:
    current = len(context) - 1
    cands = window_candidates(context, hard_terms)
    recent_first = [c.term for c in reversed(cands)]

    lexicon_terms = [e.term for e in LEXICON]
    # The longest term the reader named wins ("reverse repo rate" over "repo rate"), wherever it is
    # listed. On a tie, the order breaks it: a term in view first, then the passage's hard terms
    # (returned as the passage writes them), then the lexicon.
    named = named_term(question, [*recent_first, *hard_terms, *lexicon_terms])
    if named:
        index = next((c.index for c in reversed(cands) if c.term.lower() == named.lower()), current)
        return Anchor("term", named, index, candidates=tuple(cands))

    if cands and is_deictic(question):
        last_index = cands[-1].index
        in_last = [c for c in cands if c.index == last_index]
        if len(in_last) == 1:
            return Anchor("term", in_last[0].term, last_index, candidates=tuple(cands))
        choices = tuple(c.term for c in reversed(in_last))[:MAX_CHOICES]
        return Anchor("choose", quote_index=last_index, choices=choices, candidates=tuple(cands))

    return Anchor("open", quote_index=current, choices=tuple(recent_first[:MAX_CHOICES]), candidates=tuple(cands))


def present_in(text: str, term: str) -> bool:
    return any(term_pattern(s).search(text) for s in _spellings(term)) or bool(
        term and re.search(re.escape(term), text, re.IGNORECASE)
    )
