"""The core flow behind the endpoints: ask, recheck, hint. Pure functions plus one model call."""

import re

from app import intents
from app.anchor import Anchor, anchor, anchor_chosen
from app.lexicon import TOPICS
from app.llm import LLM, ModelError
from app.prompts import AnswerOut, RecheckOut, answer_prompt, recheck_prompt
from app.schemas import AskRequest, HintRequest, RecheckRequest
from app.text import find_terms

KEY_MISSING = {"type": "error", "code": "key_missing", "message": "Key not set: GEMINI_API_KEY"}
ANSWER_PARTS = ("meaning", "why_here", "example")
MAX_SPOKEN_WORDS = 60

_JUDGEMENT = re.compile(
    r"\b(score[sd]?|marks?|grade[sd]?|percent|wrong|incorrect|correct(ly)?|right answer)\b"
    r"|\d+\s*(/|out of)\s*\d+|गलत|सही|अंक|नंबर|प्रतिशत|தவறு|சரியான|மதிப்பெண்|चूक|बरोबर|गुण|ভুল|সঠিক|নম্বর",
    re.IGNORECASE,
)


def _first_sentence(text: str) -> str:
    match = re.match(r"(.+?[.!?।])(\s|$)", text.strip())
    return match.group(1) if match else text.strip()


def _word_count(*parts: str) -> int:
    return sum(len(p.split()) for p in parts)


def shape_answer(out: AnswerOut, found: Anchor, sentences: list[str], lang: str, simpler: bool) -> dict:
    term = found.term or out.term_en.strip() or "this"
    meaning, why, example = out.meaning.strip(), out.why_here.strip(), out.example.strip()
    english_term = out.term_en.strip() or term
    if english_term.lower() not in meaning.lower() and term.lower() not in meaning.lower():
        meaning = f"{english_term}: {meaning}"
    if _word_count(meaning, why, example) > MAX_SPOKEN_WORDS:
        meaning, why, example = _first_sentence(meaning), _first_sentence(why), _first_sentence(example)
    topic = found.topic if found.topic != "general" else (out.topic if out.topic in TOPICS else "general")
    quote_index = found.quote_index if 0 <= found.quote_index < len(sentences) else len(sentences) - 1
    return {
        "type": "answer",
        "term": term,
        "topic": topic,
        "lang": lang,
        "simpler": simpler,
        "meaning": meaning,
        "why_here": why,
        "example": example,
        "general_knowledge": [p for p in out.general_knowledge if p in ANSWER_PARTS],
        "quote": sentences[quote_index],
        "quote_offset": quote_index - (len(sentences) - 1),
        "spoken": " ".join(p for p in (meaning, why, example) if p),
    }


async def ask(req: AskRequest, llm: LLM | None) -> dict:
    lang = intents.explain_lang(req.think_lang, req.explain_mode)
    utterance = req.utterance.strip()
    simpler = req.mode == "simpler"

    if req.term:
        found = anchor_chosen(req.term, req.sentences)
    else:
        if intents.is_noise(utterance):
            return {"type": "retry", "message": intents.message(intents.RETRY_MESSAGES, lang)}
        if intents.is_simpler(utterance) and req.last_term:
            simpler = True
            found = anchor_chosen(req.last_term, req.sentences)
        elif intents.is_resume(utterance):
            return {"type": "resume"}
        else:
            found = anchor(utterance, req.sentences, req.confidence)

    if found.kind == "choices":
        return {
            "type": "choices",
            "message": intents.message(intents.CHOICE_PROMPTS, lang),
            "choices": list(found.choices),
        }
    if llm is None:
        return KEY_MISSING

    system, prompt = answer_prompt(
        req.sentences, found.quote_index, utterance, found.term, req.think_lang, req.explain_mode, simpler
    )
    try:
        out = await llm.generate(system, prompt, AnswerOut)
    except ModelError as exc:
        return {"type": "error", "code": "model_error", "message": str(exc)}
    return shape_answer(out, found, req.sentences, lang, simpler)


def shape_recheck(out: RecheckOut, section: list[str], lang: str) -> dict:
    got = out.got.strip()
    if not got or _JUDGEMENT.search(got):
        got = intents.message(intents.RECHECK_GIST, lang)
    key_points = [section[i] for i in out.key_point_indexes if 0 <= i < len(section)][:3]
    missed = out.missed_index if 0 <= out.missed_index < len(section) else -1
    if missed >= 0:
        quote = section[missed]
        reply = f"{got} {intents.message(intents.RECHECK_ALSO, lang)} “{quote}”"
    else:
        quote = None
        reply = f"{got} {intents.message(intents.RECHECK_ALL_COVERED, lang)}"
    return {"type": "recheck", "lang": lang, "got": got, "quote": quote, "reply": reply, "key_points": key_points}


async def recheck(req: RecheckRequest, llm: LLM | None) -> dict:
    lang = intents.explain_lang(req.think_lang, req.explain_mode)
    summary = req.summary.strip()
    if intents.is_skip(summary):
        return {"type": "skip"}
    if intents.is_noise(summary):
        return {"type": "retry", "message": intents.message(intents.RETRY_MESSAGES, lang)}
    if llm is None:
        return KEY_MISSING
    system, prompt = recheck_prompt(req.section, summary, req.think_lang, req.explain_mode)
    try:
        out = await llm.generate(system, prompt, RecheckOut)
    except ModelError as exc:
        return {"type": "error", "code": "model_error", "message": str(exc)}
    return shape_recheck(out, req.section, lang)


def hint(req: HintRequest) -> dict:
    """At most one hint per section: the first upcoming term from a topic the person got stuck on."""
    if req.section_has_hint:
        return {"hint": None}
    stuck = {topic for topic, count in req.stuck_topics.items() if count > 0 and topic != "general"}
    asked = {t.lower() for t in req.asked_terms}
    for sentence in req.upcoming:
        for hit in find_terms(sentence.text):
            if hit.topic in stuck and hit.term.lower() not in asked:
                return {"hint": {"term": hit.term, "topic": hit.topic, "sentence_index": sentence.index}}
    return {"hint": None}
