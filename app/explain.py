"""POST /api/explain: anchor the question, ask the model, shape a safe answer."""

import re

from app import messages
from app.anchor import Anchor, Candidate, anchor, collapse, named_term, present_in, window_candidates
from app.errors import ApiError, key_not_set
from app.graph import Knowledge, Persona
from app.intents import is_resume
from app.lexicon import LEXICON
from app.llm import LLM
from app.models import ExplainRequest, ExplainResponse
from app.prompts import ANSWER_PARTS, ExplainOut, explain_prompt
from app.scripts import has_foreign_script, target_script
from app.text import topic_for

MAX_SPOKEN_WORDS = 60
MAX_CHOICES = 3
MIN_USABLE_CHARS = 3
DIDNT_CATCH = "Didn't catch that. Try again, or type it."

# Phrases that mark a sentence as defining a term, in the supported languages. If the quoted
# sentence holds the term and one of these, the meaning comes from the content.
DEFINITION_CUES = re.compile(
    r"\b(is called|are called|is known as|known as|refers to|means|meaning|that is|i\.e\.)\b"
    r"|कहते हैं|कहा जाता है|कहलाता|यानी|मतलब|अर्थात|म्हणजे|म्हणतात|என்பது|என்று அழைக்கப்படுகிறது"
    r"|অর্থাৎ|মানে|বলা হয়|అంటే|అని అంటారు|అనగా|yaani|matlab|kehte hain",
    re.IGNORECASE,
)


def defines(sentence: str, term: str) -> bool:
    return bool(term) and present_in(sentence, term) and bool(DEFINITION_CUES.search(sentence))


def topic_label(topic: str) -> str:
    return topic.replace("-", " ")


def first_sentence(text: str) -> str:
    match = re.match(r"(.+?[.!?।])(\s|$)", text.strip())
    return match.group(1) if match else text.strip()


def word_count(*parts: str) -> int:
    return sum(len(p.split()) for p in parts)


def fit_spoken(parts: list[str], limit: int = MAX_SPOKEN_WORDS) -> list[str]:
    """Keep the spoken answer short: first sentences only if too long, then a hard word cap."""
    parts = [p.strip() for p in parts]
    if word_count(*parts) > limit:
        parts = [first_sentence(p) for p in parts]
    if word_count(*parts) > limit:
        kept, left = [], limit
        for p in parts:
            words = p.split()
            if left <= 0:
                kept.append("")
                continue
            kept.append(" ".join(words[:left]) + ("…" if len(words) > left else ""))
            left -= len(words)
        parts = kept
    return parts


def _quote_index_for(term: str, context: list[str], cands: tuple[Candidate, ...], default: int) -> int:
    for c in reversed(cands):
        if c.term.lower() == term.lower():
            return c.index
    for i in range(len(context) - 1, -1, -1):
        if term and present_in(context[i], term):
            return i
    return default


def choose_response(choices: list[str], req: ExplainRequest, context: list[str], cands: tuple[Candidate, ...]) -> ExplainResponse:
    prompt = messages.say(messages.CHOOSE, req.explain_lang, req.question_lang)
    index = _quote_index_for(choices[0], context, cands, len(context) - 1) if choices else len(context) - 1
    return ExplainResponse(
        status="choose",
        choices=choices,
        quoted_sentence=context[index],
        speak=f"{prompt} {', '.join(choices)}",
    )


def not_in_content(req: ExplainRequest) -> ExplainResponse:
    # "meaning" carries the message too, so no renderer can ever show an empty card.
    message = messages.say(messages.NOT_IN_CONTENT, req.explain_lang, req.question_lang)
    return ExplainResponse(status="not_in_content", meaning=message, speak=message)


def usable(text: str, english_term: str = "") -> bool:
    """Real words, not just punctuation or the term repeated back."""
    body = text.lower().replace(english_term.lower(), "", 1) if english_term else text.lower()
    return sum(ch.isalnum() for ch in body) >= MIN_USABLE_CHARS


def didnt_catch() -> ApiError:
    return ApiError("empty_question", DIDNT_CATCH, 422)


def asks_about_a_term(req: ExplainRequest, context: list[str]) -> bool:
    terms = [c.term for c in window_candidates(context, list(req.hard_terms))]
    return bool(named_term(req.question, [*terms, *req.hard_terms, *(e.term for e in LEXICON)]))


def term_anchor(term: str, context: list[str], hard_terms: list[str]) -> Anchor:
    """A clicked term: explain exactly it, quoting the latest sentence in view that holds it."""
    cands = tuple(window_candidates(context, hard_terms))
    index = next((i for i in range(len(context) - 1, -1, -1) if present_in(context[i], term)), len(context) - 1)
    return Anchor("term", term, index, candidates=cands)


def valid_choices(proposed: list[str], found: Anchor, context: list[str]) -> list[str]:
    """Choices must be terms really in view: model picks that appear in the context, topped up
    with the most recent candidates."""
    joined = " ".join(context)
    in_view = [t.strip() for t in [*proposed, *found.choices] if t.strip() and present_in(joined, t.strip())]
    return collapse(in_view)[:MAX_CHOICES]


def shape_answer(out: ExplainOut, found: Anchor, req: ExplainRequest, context: list[str]) -> ExplainResponse:
    term = found.term or out.term.strip() or out.english_term.strip()
    english_term = out.english_term.strip() or term
    meaning, why_here, example = fit_spoken([out.meaning, out.why_here, out.example])
    if not usable(meaning, english_term):
        raise didnt_catch()  # never an answer card with an empty body
    if english_term and english_term.lower() not in meaning.lower():
        meaning = f"{english_term}: {meaning}"
    if found.kind == "term":
        index = found.quote_index
    elif 0 <= out.quote_n < len(context):
        index = out.quote_n
    else:
        index = _quote_index_for(term, context, found.candidates, len(context) - 1)
    texts = {"meaning": meaning, "why_here": why_here, "example": example}
    gk_parts = [p for p in ANSWER_PARTS if p in out.general_knowledge_parts and texts[p]]
    if defines(context[index], term) or defines(context[index], english_term):
        gk_parts = [p for p in gk_parts if p != "meaning"]
    known_topic = topic_for(english_term) if english_term else "general"
    if known_topic == "general":
        known_topic = topic_for(term)
    topic = known_topic if known_topic != "general" else out.topic
    return ExplainResponse(
        status="answer",
        term=term,
        meaning=meaning,
        why_here=why_here,
        example=example,
        english_term=english_term,
        quoted_sentence=context[index],
        general_knowledge=bool(gk_parts),
        general_knowledge_parts=gk_parts,
        speak=" ".join(p for p in (meaning, why_here, example) if p),
        topic=topic_label(topic),
    )


def reference_definition(knowledge: Knowledge | None, term: str) -> str | None:
    """Our checked definition for a term known before the model call (named, or 'this')."""
    concept = knowledge.concept_for(term) if knowledge is not None and term else None
    return concept.definition.strip() or None if concept else None


def with_persona(resp: ExplainResponse, knowledge: Knowledge | None, persona: Persona | None) -> ExplainResponse:
    """Add the persona's frame, and the graph concept of an answered term."""
    concept = None
    if knowledge is not None and resp.status == "answer":
        found = knowledge.concept_for(resp.term) or knowledge.concept_for(resp.english_term)
        concept = found.id if found else None
    return resp.model_copy(update={"frame": persona.frame if persona else None, "concept": concept})


async def explain(req: ExplainRequest, llm: LLM | None, knowledge: Knowledge | None = None) -> ExplainResponse:
    # An unknown persona (e.g. remembered by a browser from older data) is treated as none.
    persona = knowledge.persona(req.persona) if knowledge is not None else None
    return with_persona(await _explain(req, llm, knowledge, persona), knowledge, persona)


async def _explain(req: ExplainRequest, llm: LLM | None, knowledge: Knowledge | None, persona: Persona | None) -> ExplainResponse:
    context = [s for s in req.context if s][-3:]
    if not context:
        raise ApiError("no_context", "No content sentence was sent with the question.", 422)
    note_term = req.term.strip()
    if note_term:  # a term note: the reader clicked an underlined term
        req = req.model_copy(update={"question": req.question or note_term})
        found = term_anchor(note_term, context, list(req.hard_terms))
    else:
        if not req.question:
            raise didnt_catch()
        if is_resume(req.question) and not asks_about_a_term(req, context):
            return ExplainResponse(status="resume")  # "understood, thanks": carry on, no model call
        found = anchor(req.question, context, list(req.hard_terms))
        if found.kind == "choose":  # ambiguous "this": no model needed
            return choose_response(list(found.choices), req, context, found.candidates)
    if llm is None:
        raise key_not_set("GEMINI_API_KEY")

    system, prompt = explain_prompt(
        question=req.question,
        question_lang=req.question_lang,
        explain_lang=req.explain_lang,
        context=context,
        hard_terms=list(req.hard_terms),
        stuck_topics=list(req.stuck_topics),
        candidates=list(found.choices),
        term=found.term,
        term_index=found.quote_index,
        simpler=req.simpler,
        frame=persona.frame if persona else None,
        known=knowledge.known_labels(persona) if knowledge is not None and persona else None,
        reference=reference_definition(knowledge, found.term),
    )
    out = await llm.generate(system, prompt, ExplainOut)
    script = target_script(req.explain_lang, req.question_lang)
    if out.status == "answer" and has_foreign_script(" ".join([out.meaning, out.why_here, out.example]), script):
        out = await llm.generate(system, prompt, ExplainOut)  # one retry for a script slip
    elif note_term and out.status != "answer":
        out = await llm.generate(system, prompt, ExplainOut)  # a clicked term always gets a note

    if note_term:
        if out.status != "answer":
            raise ApiError("model_error", "Couldn't explain this term just now. Try again.", 502)
        return shape_answer(out, found, req, context)

    if out.status == "not_in_content":
        return not_in_content(req)
    if out.status == "choose":
        choices = valid_choices([found.term, *out.choices] if found.term else out.choices, found, context)
        return choose_response(choices, req, context, found.candidates) if choices else not_in_content(req)
    return shape_answer(out, found, req, context)
