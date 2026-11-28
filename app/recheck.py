"""POST /api/recheck: compare what the reader said with the section's key points. No score."""

import re

from app import messages
from app.errors import ApiError, key_not_set
from app.llm import LLM
from app.models import AlsoSays, RecheckRequest, RecheckResponse
from app.prompts import RecheckOut, recheck_prompt
from app.scripts import has_foreign_script, target_script
from app.text import split_sentences

MAX_SPOKEN_WORDS = 70

# Score or right/wrong words in any supported language. A caught_line with one is replaced.
JUDGEMENT = re.compile(
    r"\b(scor(e|es|ed|ing)|marks?|grades?|graded|percent(age)?|wrong|incorrect|correct(ly)?|right answer)\b"
    r"|\d+\s*(/|out of)\s*\d+|गलत|ग़लत|सही|अंक|नंबर|प्रतिशत|galat|sahi"
    r"|தவறு|சரியான|மதிப்பெண்|चूक|बरोबर|गुण|ভুল|সঠিক|নম্বর"
    r"|మార్కు|తప్పు|సరైన|సరిగ్గా|శాతం|స్కోర్",
    re.IGNORECASE,
)


def section_sentences(section_text: str) -> list[str]:
    return [s for line in section_text.splitlines() for s in split_sentences(line) if s.strip()]


def shape_recheck(out: RecheckOut, req: RecheckRequest, sentences: list[str]) -> RecheckResponse:
    status = {i: "missed" for i in range(len(req.key_points))}
    quote_for: dict[int, str] = {}
    for p in out.points:
        if p.n in status:
            status[p.n] = p.status
            if 0 <= p.quote_n < len(sentences):
                quote_for[p.n] = sentences[p.quote_n]

    caught = [req.key_points[i] for i, s in status.items() if s == "caught"]
    differently = [req.key_points[i] for i, s in status.items() if s == "differently"]
    also_says = [
        AlsoSays(point=req.key_points[i], quote=quote_for.get(i, req.key_points[i]))
        for i, s in status.items() if s == "missed"
    ]

    def say(table: dict[str, str]) -> str:
        return messages.say(table, req.explain_lang, req.lang)

    line = out.caught_line.strip()
    wrong_script = has_foreign_script(line, target_script(req.explain_lang, req.lang))
    if not line or JUDGEMENT.search(line) or wrong_script:
        line = say(messages.RECHECK_GIST)
    parts = [line]
    first_diff = next((i for i, s in status.items() if s == "differently"), None)
    extras = []
    if first_diff is not None:
        extras.append(f"{say(messages.RECHECK_DIFFERENTLY)} “{quote_for.get(first_diff, req.key_points[first_diff])}”")
    if also_says:
        extras.append(f"{say(messages.RECHECK_ALSO)} “{also_says[0].quote}”")
    for n, extra in enumerate(extras):
        if n == 0 or len(" ".join([*parts, extra]).split()) <= MAX_SPOKEN_WORDS:
            parts.append(extra)
    if not extras:
        parts.append(say(messages.RECHECK_ALL_COVERED))
    return RecheckResponse(caught=caught, also_says=also_says, speak=" ".join(parts), differently=differently)


async def recheck(req: RecheckRequest, llm: LLM | None) -> RecheckResponse:
    if not req.said:
        raise ApiError("empty_said", "Didn't catch that. Try again, or type it.", 422)
    key_points = [k for k in req.key_points if k]
    if not key_points:
        raise ApiError("no_key_points", "This section has no key points to compare with.", 422)
    req = req.model_copy(update={"key_points": key_points})
    if llm is None:
        raise key_not_set("GEMINI_API_KEY")
    sentences = section_sentences(req.section_text)
    system, prompt = recheck_prompt(
        said=req.said, lang=req.lang, explain_lang=req.explain_lang, key_points=key_points, sentences=sentences
    )
    out = await llm.generate(system, prompt, RecheckOut)
    return shape_recheck(out, req, sentences)
