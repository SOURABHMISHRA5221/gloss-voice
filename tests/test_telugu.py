"""Telugu (te) everywhere: codes, script, lexicon, explain, recheck. Model faked."""

from app.anchor import anchor, is_deictic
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
    return answer(
        meaning="repo rate, అంటే RBI బ్యాంకులకు అప్పు ఇచ్చే వడ్డీ రేటు.",
        why_here="అందుకే ఇక్కడ బ్యాంకులు కూడా వడ్డీ రేట్లు పెంచుతాయి.",
        example="మీ బైక్ EMI కొంచెం పెరగడం లాంటిది.",
        **overrides,
    )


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
    assert [h.term for h in find_terms("చక్రవడ్డీలో డబ్బు పెరుగుతుంది")] == ["compounding"]  # not "interest rate"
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
