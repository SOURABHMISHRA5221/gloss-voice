"""Round 3: carry-on phrases resume, answers never have an empty body, clicked terms get a note."""

import pytest

from app.intents import is_resume
from tests.conftest import FakeLLM, answer, make_client
from tests.test_explain import body, post
from tests.test_graph import FIXTURE_DATA

RESUMES = [
    "understood, thanks", "Understood. Thanks!", "got it", "got it, thanks", "ok thanks", "okay thank you",
    "thanks", "theek hai", "theek hai, shukriya", "samajh gaya", "samajh gayi, thank you", "chalo aage",
    "aage", "ठीक है, धन्यवाद", "समझ गया", "புரிஞ்சுது", "புரிஞ்சுது, நன்றி", "puriñjidhu", "sari thanks",
    "అర్థమైంది", "ardham ayyindi", "ardham ayyindi, dhanyavadalu", "সমঝ".replace("সমঝ", "বুঝেছি"),
    "hmm ok, makes sense", "okay, can we continue", "no thanks", "I get it", "thank you so much",
]

QUESTIONS = [
    "ok, what is repo rate?", "okay so what is repo rate", "got it but why does inflation rise",
    "theek hai par repo rate kya hai", "thanks, now explain EMI", "I don't understand", "samajh nahi aaya",
    "புரியல", "అర్థం కాలేదు", "samajh aaya?", "ok repo rate", "ok inflation", "yes the rate", "nice example",
    "I can't follow",
]


@pytest.mark.parametrize("text", RESUMES)
def test_carry_on_phrases_are_resume(text):
    assert is_resume(text)


@pytest.mark.parametrize("text", QUESTIONS)
def test_questions_containing_those_words_stay_questions(text):
    assert not is_resume(text)


@pytest.mark.parametrize("text", ["understood, thanks", "theek hai shukriya", "புரிஞ்சுது", "అర్థమైంది"])
def test_explain_answers_resume_without_calling_the_model(text):
    llm = FakeLLM()  # no queued output: a model call would fail the test
    r = post(llm, question=text)
    assert r.status_code == 200
    out = r.json()
    assert out["status"] == "resume"
    assert out["meaning"] == out["speak"] == out["term"] == ""
    assert llm.calls == []


def test_a_named_term_after_ok_is_still_a_question():
    llm = FakeLLM(answer())
    out = post(llm, question="ok repo rate").json()
    assert out["status"] == "answer" and out["term"] == "repo rate"
    assert len(llm.calls) == 1


def test_a_real_question_with_thanks_still_reaches_the_model():
    llm = FakeLLM(answer())
    out = post(llm, question="thanks, but what is repo rate?").json()
    assert out["status"] == "answer"


# ---- never an empty answer card ----

@pytest.mark.parametrize("meaning", ["", "  ", "...", "repo rate", "repo rate:"])
def test_answer_without_usable_text_is_didnt_catch(meaning):
    r = post(FakeLLM(answer(meaning=meaning, why_here="", example="")))
    assert r.status_code == 422
    assert r.json() == {"error": "Didn't catch that. Try again, or type it.", "code": "empty_question"}


def test_not_in_content_always_has_text_in_meaning():
    out = post(FakeLLM(answer(status="not_in_content")), question="tell me a joke", explain_lang="en").json()
    assert out["status"] == "not_in_content"
    assert out["meaning"] and out["meaning"] == out["speak"]


# ---- term notes (clicked underline) ----

def test_term_note_needs_no_question_and_explains_exactly_that_term():
    llm = FakeLLM(answer(term="EMI", english_term="EMI", meaning="EMI यानी हर महीने की किस्त।", quote_n=2, topic="loans-and-banking"))
    req = body(term="EMI")
    req.pop("question")
    out = make_client(llm).post("/api/explain", json=req).json()
    assert out["status"] == "answer"
    assert out["term"] == "EMI"
    assert out["quoted_sentence"] == req["context"][2]
    assert out["meaning"] and out["speak"]
    _, prompt, _ = llm.calls[0]
    assert "Explain this term" in prompt and "EMI" in prompt


def test_term_note_with_this_never_offers_choices():
    llm = FakeLLM(answer())
    out = post(llm, question="", term="repo rate").json()
    assert out["status"] == "answer" and out["term"] == "repo rate"


def test_term_note_retries_once_if_the_model_does_not_answer():
    llm = FakeLLM(answer(status="not_in_content"), answer())
    out = post(llm, question="", term="repo rate").json()
    assert out["status"] == "answer"
    assert len(llm.calls) == 2


def test_term_note_that_still_fails_is_a_clean_502():
    llm = FakeLLM(answer(status="choose", choices=["repo rate"]), answer(status="not_in_content"))
    r = post(llm, question="", term="repo rate")
    assert (r.status_code, r.json()["code"]) == (502, "model_error")


def test_term_note_named_as_a_resume_word_is_still_explained():
    llm = FakeLLM(answer(term="ok", english_term="ok", meaning="ok means fine here in this text."))
    out = post(llm, question="", term="ok").json()
    assert out["status"] == "answer"


def test_term_note_uses_the_persona_frame_and_returns_the_gloss_shape():
    llm = FakeLLM(answer(example="जैसे कप्तान फील्डिंग सेट करता है।"))
    client = make_client(llm, data_dir=FIXTURE_DATA)
    out = client.post("/api/explain", json={**body(question="", term="repo rate"), "persona": "asha"}).json()
    assert out["frame"] == "cricket" and out["concept"] == "repo-rate"
    for key in ("meaning", "why_here", "example", "english_term", "quoted_sentence", "general_knowledge",
                "general_knowledge_parts", "speak"):
        assert key in out
    system, prompt, _ = llm.calls[0]
    assert "cricket" in prompt


# ---- the non-finance sample ----

def test_science_lesson_is_served_and_personas_see_different_gaps():
    from app.main import DATA_DIR, SAMPLES_DIR

    client = make_client(samples_dir=SAMPLES_DIR, data_dir=DATA_DIR)
    assert "en-science-photosynthesis" in [s["id"] for s in client.get("/api/samples").json()]
    gaps = {}
    for who in ("asha", "ravi", "meena"):
        out = client.get(f"/api/samples/en-science-photosynthesis?persona={who}").json()
        assert len(out["sections"]) == 3
        gaps[who] = frozenset(t for sec in out["sections"] for t in sec["gaps"])
    assert len(set(gaps.values())) == 3
    assert "stomata" in gaps["asha"] and "starch" not in gaps["meena"]


# ---- "Wispr Flow sometimes gives no answer": run-on dictation is trimmed, not rejected ----

def test_run_on_dictation_keeps_the_latest_words_instead_of_failing():
    llm = FakeLLM(answer())
    long_question = "so basically " * 80 + "repo rate kya hai"
    r = post(llm, question=long_question)
    assert r.status_code == 200
    _, prompt, _ = llm.calls[0]
    assert "repo rate kya hai" in prompt


def test_too_many_hard_terms_are_dropped_not_rejected():
    llm = FakeLLM(answer())
    r = post(llm, hard_terms=["repo rate"] + [f"term {i}" for i in range(60)] + ["x" * 200])
    assert r.status_code == 200


def test_long_recheck_keeps_its_end():
    from app.models import MAX_SAID, RecheckRequest

    req = RecheckRequest(said="word " * 1000 + "the end", key_points=["a"], section_text="b")
    assert len(req.said) <= MAX_SAID and req.said.endswith("the end")
