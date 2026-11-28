"""Anchoring "ye/woh/this" and named terms, and the spoken-length helper."""

from app.anchor import anchor, is_deictic, window_candidates
from app.explain import fit_spoken
from app.messages import CHOOSE, say

HARD = ["repo rate", "reverse repo rate", "EMI"]


def test_named_term_wins_over_recency():
    a = anchor("repo rate kya hai", ["repo rate 6.5% hai.", "EMI badh sakti hai."], HARD)
    assert (a.kind, a.term, a.quote_index) == ("term", "repo rate", 0)


def test_longer_term_is_not_mistaken_for_shorter():
    a = anchor("reverse repo rate matlab?", ["RBI ne reverse repo rate badla."], HARD)
    assert a.term == "reverse repo rate"
    cands = window_candidates(["RBI ne reverse repo rate badla."], HARD)
    assert [c.term for c in cands] == ["reverse repo rate"]


def test_tamil_deictic_points_to_latest_term():
    a = anchor("இது என்ன?", ["repo rate 6.5% hai.", "EMI badh sakti hai."], HARD)
    assert (a.kind, a.term, a.quote_index) == ("term", "EMI", 1)


def test_deictic_words():
    assert is_deictic("ruko, ye kya hai?")
    assert is_deictic("What does that mean")
    assert not is_deictic("repo rate kab badla")


def test_lexicon_fallback_when_no_hard_terms_in_view():
    a = anchor("woh kya hai", ["महंगाई 6% से ऊपर है।"], [])
    assert (a.kind, a.term) == ("term", "inflation")


def test_open_when_no_terms_and_no_pointer():
    a = anchor("explain the line", ["Markets were calm today."], [])
    assert a.kind == "open" and a.quote_index == 0


def test_fit_spoken_keeps_short_text_and_caps_long_text():
    assert fit_spoken(["a b.", "c d.", "e f."]) == ["a b.", "c d.", "e f."]
    long = ["word " * 80, "more " * 80, "x"]
    assert sum(len(p.split()) for p in fit_spoken(long)) <= 60


def test_mix_messages_follow_question_language():
    assert say(CHOOSE, "mix", "hi") == CHOOSE["hi-Latn"]
    assert say(CHOOSE, "mix", "ta") == CHOOSE["ta"]
    assert say(CHOOSE, "mix", "en") == CHOOSE["hi-Latn"]
    assert say(CHOOSE, "bn") == CHOOSE["bn"]
