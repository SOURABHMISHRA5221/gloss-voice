"""Telugu (te) everywhere: codes, script, lexicon, explain, recheck. Model faked."""

import json
from pathlib import Path

from app.anchor import anchor, collapse, is_deictic
from app.models import coerce_explain_lang, coerce_question_lang
from app.text import find_terms, normalize
from tests.conftest import FakeLLM, answer, make_client

TE_CONTEXT = [
    "బ్యాంకులో డబ్బు దాచుకుంటే మనకు వడ్డీ వస్తుంది.",
    "RBI రెపో రేటు పెంచితే బ్యాంకులు కూడా వడ్డీ రేట్లు పెంచుతాయి.",
]
TE_HARD = ["repo rate", "interest rate"]
TE_SECTION = "బ్యాంకులో డబ్బు దాచుకుంటే మనకు వడ్డీ వస్తుంది.\nచక్రవడ్డీలో వడ్డీ మీద కూడా వడ్డీ వస్తుంది."
TE_POINTS = ["పొదుపుపై వడ్డీ వస్తుంది", "చక్రవడ్డీలో వడ్డీపై వడ్డీ వస్తుంది"]


def te_answer(**overrides):
    defaults = {
        "meaning": "repo rate, అంటే RBI బ్యాంకులకు అప్పు ఇచ్చే వడ్డీ రేటు.",
        "why_here": "అందుకే ఇక్కడ బ్యాంకులు కూడా వడ్డీ రేట్లు పెంచుతాయి.",
        "example": "మీ బైక్ EMI కొంచెం పెరగడం లాంటిది.",
    }
    return answer(**{**defaults, **overrides})


def test_telugu_codes_are_accepted_and_coerced():
    for value in ("te", "te-IN", "TE", "telugu", "Telugu"):
        assert coerce_question_lang(value) == "te"
        assert coerce_explain_lang(value) == "te"


def test_telugu_script_is_kept_as_word_characters():
    assert normalize("ఇది ఏమిటి?") == "ఇది ఏమిటి"
    assert is_deictic("ఇది ఏమిటి?") and is_deictic("adi enti") and is_deictic("దీని అర్థం ఏమిటి")
    assert not is_deictic("రెపో రేటు ఎంత")


def test_telugu_lexicon_spellings_with_word_endings():
    assert [h.term for h in find_terms("ద్రవ్యోల్బణాన్ని తగ్గించాలి")] == ["inflation"]
    assert [h.term for h in find_terms("చక్రవడ్డీలో డబ్బు పెరుగుతుంది")] == ["compound interest"]  # not "interest"
    assert [h.term for h in find_terms("వడ్డీ రేటుతో భాగించండి")] == ["interest rate"]
    assert [h.term for h in find_terms("వడ్డీ వస్తుంది")] == ["interest"]
    assert [h.term for h in find_terms("ఈ డబ్బును పొదుపు ఖాతా లో ఉంచండి")] == ["savings account"]
    assert [h.term for h in find_terms("పొదుపు చేయడం మంచిది")] == ["savings"]
    assert [h.term for h in find_terms("రెపో రేటు 6.5% వద్ద ఉంది")] == ["repo rate"]


def test_telugu_question_names_the_term_in_telugu_script():
    a = anchor("రెపో రేటు అంటే ఏమిటి?", TE_CONTEXT, TE_HARD)
    assert (a.kind, a.term, a.quote_index) == ("term", "repo rate", 1)


def test_telugu_explain_end_to_end():
    llm = FakeLLM(te_answer())
    r = make_client(llm).post("/api/explain", json={
        "question": "రెపో రేటు అంటే ఏమిటి?", "question_lang": "te-IN", "explain_lang": "Telugu",
        "context": TE_CONTEXT, "hard_terms": TE_HARD})
    assert r.status_code == 200
    out = r.json()
    assert (out["status"], out["term"], out["quoted_sentence"]) == ("answer", "repo rate", TE_CONTEXT[1])
    assert out["meaning"].startswith("repo rate, అంటే")
    system, prompt, _ = llm.calls[0]
    assert "simple spoken Telugu in Telugu script" in system
    assert "అంటే RBI బ్యాంకులకు" in system  # the format example is in Telugu
    assert prompt.endswith("Write every text field in Telugu in Telugu script, whatever language the question or content is in.")
    assert '<question lang="te">' in prompt


def test_telugu_definition_counts_as_from_the_content():
    context = ["RBI బ్యాంకులకు అప్పు ఇచ్చే వడ్డీ రేటును రెపో రేటు అని అంటారు."]
    out = make_client(FakeLLM(te_answer(general_knowledge_parts=["meaning", "example"], quote_n=0))).post(
        "/api/explain", json={"question": "రెపో రేటు అంటే?", "explain_lang": "te", "context": context,
                              "hard_terms": ["repo rate"]}).json()
    assert out["general_knowledge_parts"] == ["example"]


def test_mix_with_telugu_thinking_is_telugu_english():
    llm = FakeLLM(te_answer())
    make_client(llm).post("/api/explain", json={
        "question": "repo rate enti?", "question_lang": "te", "explain_lang": "mix",
        "context": TE_CONTEXT, "hard_terms": TE_HARD})
    system, prompt, _ = llm.calls[0]
    assert "mix of Telugu and English" in system and "Telugu words in Telugu script" in system
    assert "a natural Telugu-English mix" in prompt


def test_telugu_fixed_phrases_for_choose_and_not_in_content():
    client = make_client(FakeLLM(answer(status="not_in_content", meaning="")))
    both = ["RBI రెపో రేటు పెంచితే EMI కూడా పెరుగుతుంది."]
    out = client.post("/api/explain", json={"question": "ఇది ఏమిటి?", "explain_lang": "te",
                                            "context": both, "hard_terms": ["repo rate", "EMI"]}).json()
    assert out["status"] == "choose"
    assert out["speak"].startswith("వీటిలో దేని గురించి అడుగుతున్నారు?")
    out = client.post("/api/explain", json={"question": "ఒక పాట రాయి", "explain_lang": "te",
                                            "context": TE_CONTEXT, "hard_terms": TE_HARD}).json()
    assert out["status"] == "not_in_content"
    assert out["speak"].startswith("మీరు చదువుతున్న దాని గురించే")


def test_telugu_recheck_end_to_end():
    llm = FakeLLM({"points": [{"n": 0, "status": "caught", "quote_n": 0},
                              {"n": 1, "status": "differently", "quote_n": 1}],
                   "caught_line": "మీరు అర్థం చేసుకున్నది: పొదుపుపై వడ్డీ వస్తుంది."})
    r = make_client(llm).post("/api/recheck", json={
        "said": "డబ్బు దాచితే వడ్డీ వస్తుంది, కానీ చక్రవడ్డీలో వడ్డీ రాదు", "lang": "te", "explain_lang": "te",
        "key_points": TE_POINTS, "section_text": TE_SECTION})
    assert r.status_code == 200
    out = r.json()
    assert out["caught"] == [TE_POINTS[0]]
    assert out["differently"] == [TE_POINTS[1]]
    assert out["speak"].startswith("మీరు అర్థం చేసుకున్నది:")
    assert "పాఠం దీన్ని కొంచెం వేరేలా చెబుతుంది: “చక్రవడ్డీలో వడ్డీ మీద కూడా వడ్డీ వస్తుంది.”" in out["speak"]
    system, prompt, _ = llm.calls[0]
    assert "మీరు అర్థం చేసుకున్నది: ..." in system
    assert prompt.endswith("Write caught_line in Telugu in Telugu script, whatever language the reader used.")


def test_telugu_score_and_right_wrong_words_are_filtered():
    for line in ("మీకు 2 మార్కులు వచ్చాయి", "మీరు చెప్పింది తప్పు", "సరైన సమాధానం", "మీరు సరిగ్గా చెప్పారు"):
        llm = FakeLLM({"points": [{"n": 0, "status": "caught", "quote_n": 0}], "caught_line": line})
        out = make_client(llm).post("/api/recheck", json={
            "said": "వడ్డీ వస్తుంది", "lang": "te", "explain_lang": "te",
            "key_points": TE_POINTS[:1], "section_text": TE_SECTION}).json()
        assert out["speak"].startswith("మీ మాటల్లో చెప్పినందుకు ధన్యవాదాలు."), line


# --- the real Telugu sample (v-docs) -----------------------------------------------------------

TE_SAMPLE = json.loads((Path(__file__).resolve().parent.parent / "samples" / "te-savings-interest.json").read_text(encoding="utf-8"))
SECTIONS = {s["id"]: s for s in TE_SAMPLE["sections"]}


def window(sentence_id):
    section = SECTIONS[sentence_id.split("-")[0]]
    ids = [s["id"] for s in section["sentences"]]
    i = ids.index(sentence_id)
    return [s["text"] for s in section["sentences"]][max(0, i - 2): i + 1], section["hard_terms"]


def test_sample_hard_terms_stay_distinct():
    for section in TE_SAMPLE["sections"]:
        assert collapse(section["hard_terms"]) == section["hard_terms"], section["id"]


def test_sample_named_terms_resolve_as_the_reader_said_them():
    context, hard = window("s2-1")
    assert anchor("compound interest ante enti?", context, hard).term == "compound interest"
    assert anchor("వడ్డీ అంటే ఏమిటి?", context, hard).term == "interest"
    context, hard = window("s1-2")  # compound interest isn't a hard term of this section
    assert anchor("compound interest ante enti?", context, hard).term == "compound interest"
    context, hard = window("s2-4")
    assert anchor("rule of 72 ante enti?", context, hard).term == "rule of 72"


def test_sample_this_resolves_to_the_latest_term():
    context, hard = window("s2-6")
    assert anchor("ఇది ఏమిటి?", context, hard).term == "compounding"
    context, hard = window("s3-3")
    a = anchor("idi enti", context, hard)
    assert (a.term, context[a.quote_index]) == ("real return", context[-1])


def test_sample_explain_and_recheck_through_the_api():
    context, hard = window("s3-3")
    llm = FakeLLM(te_answer(term="real return", english_term="real return",
                            meaning="real return, అంటే ధరల పెరుగుదల తీసేసిన తర్వాత వచ్చే నిజమైన రాబడి.",
                            topic="investing"),
                  {"points": [{"n": 0, "status": "caught", "quote_n": 0}, {"n": 1, "status": "missed", "quote_n": 1},
                              {"n": 2, "status": "caught", "quote_n": 3}],
                   "caught_line": "మీరు అర్థం చేసుకున్నది: inflation ను లెక్కలోకి తీసుకోవాలి."})
    client = make_client(llm)
    out = client.post("/api/explain", json={"question": "idi enti?", "question_lang": "te", "explain_lang": "te",
                                            "context": context, "hard_terms": hard}).json()
    assert (out["status"], out["term"], out["quoted_sentence"]) == ("answer", "real return", context[-1])
    assert out["general_knowledge_parts"] == ["example"]  # s3-3 defines it ("... అంటే నిజమైన రాబడి అంటారు")
    assert "Telugu in Telugu script" in llm.calls[0][1]

    s3 = SECTIONS["s3"]
    rec = client.post("/api/recheck", json={
        "said": "inflation ni lekkaloki teesukovali, real return kuda chudali", "lang": "te", "explain_lang": "te",
        "key_points": s3["key_points"], "section_text": "\n".join(s["text"] for s in s3["sentences"])}).json()
    assert rec["caught"] == [s3["key_points"][0], s3["key_points"][2]]
    assert rec["also_says"] == [{"point": s3["key_points"][1], "quote": s3["sentences"][1]["text"]}]
    assert rec["speak"].startswith("మీరు అర్థం చేసుకున్నది:") and "పాఠంలో ఇది కూడా ఉంది:" in rec["speak"]



# --- wrong-script slips -----------------------------------------------------------------------

from app.scripts import has_foreign_script, target_script  # noqa: E402


def test_foreign_script_detection():
    assert has_foreign_script("ముఖ്യమో", "te")  # Malayalam letters inside a Telugu word
    assert not has_foreign_script("real return ఎంత ముఖ్యమో", "te")
    assert has_foreign_script("ये తెలుగు", "te")
    assert not has_foreign_script("पाठ में यह भी कहा गया है। EMI", "hi")
    assert not has_foreign_script("আপনি বুঝেছেন। RBI", "bn")  # danda is shared
    assert not has_foreign_script("anything at all ముఖ്യ", None)
    assert target_script("mix", "te") == "te" and target_script("hi-Latn") is None and target_script("en") is None


def test_explain_retries_once_on_a_script_slip():
    llm = FakeLLM(te_answer(why_here="ఇది చాలా ముఖ്യం."), te_answer())
    out = make_client(llm).post("/api/explain", json={
        "question": "రెపో రేటు అంటే ఏమిటి?", "explain_lang": "te", "context": TE_CONTEXT, "hard_terms": TE_HARD}).json()
    assert len(llm.calls) == 2
    assert not has_foreign_script(out["speak"], "te")


def test_explain_does_not_retry_clean_answers_or_unchecked_languages():
    llm = FakeLLM(te_answer(), answer(meaning="repo rate: ముఖ്യ mixed in English is left alone"))
    client = make_client(llm)
    client.post("/api/explain", json={"question": "రెపో రేటు?", "explain_lang": "te", "context": TE_CONTEXT, "hard_terms": TE_HARD})
    client.post("/api/explain", json={"question": "repo rate?", "explain_lang": "en", "context": TE_CONTEXT, "hard_terms": TE_HARD})
    assert len(llm.calls) == 2


def test_recheck_line_in_the_wrong_script_falls_back_to_the_fixed_line():
    llm = FakeLLM({"points": [{"n": 0, "status": "caught", "quote_n": 0}],
                   "caught_line": "మీరు అర్థం చేసుకున్నది: real return ఎంత ముഖ്യమో బాగా చెప్పారు."})
    out = make_client(llm).post("/api/recheck", json={
        "said": "వడ్డీ వస్తుంది", "lang": "te", "explain_lang": "te",
        "key_points": TE_POINTS[:1], "section_text": TE_SECTION}).json()
    assert out["speak"].startswith("మీ మాటల్లో చెప్పినందుకు ధన్యవాదాలు.")
