"""Which term is the person asking about?

Context is the current sentence plus the two before it. "This/that" (ye/woh, idhu/adhu) means
the most recent hard term there. A term named aloud wins. When recognition confidence is low,
or the question names nothing and the window holds several terms, offer choices instead of
guessing.
"""

from dataclasses import dataclass, field

from app.intents import is_deictic
from app.text import find_terms, terms_in_utterance, topic_for

LOW_CONFIDENCE = 0.55
MAX_CHOICES = 3


@dataclass(frozen=True)
class Anchor:
    kind: str  # "term" | "choices" | "sentence"
    term: str | None = None
    topic: str = "general"
    quote_index: int = -1  # index into the context window
    choices: tuple[str, ...] = field(default_factory=tuple)


def _window_terms(sentences: list[str]) -> list[tuple[str, str, int]]:
    """(term, topic, sentence index) ordered oldest to most recent, each term once (latest kept)."""
    ordered: list[tuple[str, str, int]] = []
    for i, sentence in enumerate(sentences):
        for hit in find_terms(sentence):
            ordered = [o for o in ordered if o[0].lower() != hit.term.lower()]
            ordered.append((hit.term, hit.topic, i))
    return ordered


def _quote_for(term: str, window: list[tuple[str, str, int]], default: int) -> int:
    return next((i for t, _, i in reversed(window) if t.lower() == term.lower()), default)


def anchor(utterance: str, sentences: list[str], confidence: float | None = None) -> Anchor:
    current = len(sentences) - 1
    window = _window_terms(sentences)
    low_confidence = confidence is not None and 0 < confidence < LOW_CONFIDENCE
    recent_first = [t for t, _, _ in reversed(window)]

    named = terms_in_utterance(utterance)
    named_in_window = [t for t in named if any(w[0].lower() == t.term.lower() for w in window)]
    pick = (named_in_window or named)[-1] if named else None
    if pick is not None:
        # Prefer the most recent named term that is actually in the window.
        if named_in_window:
            order = {t.lower(): n for n, t in enumerate(recent_first)}
            pick = min(named_in_window, key=lambda t: order.get(t.term.lower(), 99))
        if low_confidence and len(window) >= 2:
            others = [t for t in recent_first if t.lower() != pick.term.lower()]
            return Anchor("choices", choices=tuple([pick.term, *others][:MAX_CHOICES]))
        return Anchor("term", pick.term, pick.topic, _quote_for(pick.term, window, current))

    if not window:
        return Anchor("sentence", quote_index=current)

    if low_confidence and len(window) >= 2:
        return Anchor("choices", choices=tuple(recent_first[:MAX_CHOICES]))

    if is_deictic(utterance) or len(window) == 1:
        term, topic, index = window[-1]
        return Anchor("term", term, topic, index)

    return Anchor("choices", choices=tuple(recent_first[:MAX_CHOICES]))


def anchor_chosen(term: str, sentences: list[str]) -> Anchor:
    """The person tapped a choice or asked for a simpler version of a known term."""
    window = _window_terms(sentences)
    current = len(sentences) - 1
    return Anchor("term", term, topic_for(term), _quote_for(term, window, current))
