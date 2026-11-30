"""Request and response bodies for /api/explain and /api/recheck, exactly as in CONTRACT.md."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

_QUESTION_LANGS = ("hi", "en", "ta", "te", "mr", "bn", "auto")
_EXPLAIN_LANGS = ("hi", "hi-Latn", "en", "ta", "te", "mr", "bn", "mix")
_LANG_NAMES = {
    "hindi": "hi", "english": "en", "tamil": "ta", "telugu": "te", "marathi": "mr", "bengali": "bn",
    "bangla": "bn",
}


def _base_code(value: Any) -> str:
    """"hi-IN", "HI_in", "Hindi" -> "hi"; anything unusable -> ""."""
    if not isinstance(value, str):
        return ""
    text = value.strip().lower()
    return _LANG_NAMES.get(text, text.replace("_", "-").split("-")[0])


def coerce_question_lang(value: Any) -> str:
    """Speech engines report codes we don't list (Wispr may say "ur" or "pa"): never reject, use auto."""
    code = _base_code(value)
    return code if code in _QUESTION_LANGS else "auto"


def coerce_explain_lang(value: Any) -> str:
    """Unknown explanation languages fall back to English rather than failing the request."""
    if isinstance(value, str):
        exact = {lang.lower(): lang for lang in _EXPLAIN_LANGS}.get(value.strip().lower())
        if exact:
            return exact
        if value.strip().lower() == "hinglish":
            return "hi-Latn"
    code = _base_code(value)
    return code if code in _EXPLAIN_LANGS else "en"


QuestionLang = Annotated[Literal[_QUESTION_LANGS], BeforeValidator(coerce_question_lang)]  # type: ignore[valid-type]
ExplainLang = Annotated[Literal[_EXPLAIN_LANGS], BeforeValidator(coerce_explain_lang)]  # type: ignore[valid-type]
Status = Literal["answer", "choose", "not_in_content", "resume"]

MAX_QUESTION = 600
MAX_SENTENCE = 800
MAX_TERM = 80
MAX_CONTEXT = 6  # the contract sends 3; older sentences beyond 6 are dropped, not rejected
MAX_SAID = 2_000
MAX_SECTION = 8_000
MAX_KEY_POINT = 400
MAX_TTS_TEXT = 600

Sentence = Annotated[str, Field(max_length=MAX_SENTENCE)]
Term = Annotated[str, Field(max_length=MAX_TERM)]


def _tail(limit: int):
    """Dictation into a box that wasn't cleared runs on ("what is repo rate ... and EMI ..."). The
    latest words are the question, so over-long text keeps its end (from a word boundary) instead of
    failing the request (a 422 the reader saw as "no answer")."""

    def keep(value: Any) -> Any:
        if not isinstance(value, str):
            return value
        text = value.strip()
        if len(text) <= limit:
            return text
        cut = text[-limit:]
        space = cut.find(" ")
        return cut[space + 1 :] if 0 <= space < limit // 4 else cut

    return BeforeValidator(keep)


def _first(limit: int):
    """Extra list items (hard terms, stuck topics) are dropped, not rejected; over-long ones too."""

    def keep(value: Any) -> Any:
        if not isinstance(value, list):
            return value
        return [v for v in value if not isinstance(v, str) or len(v.strip()) <= MAX_TERM][:limit]

    return BeforeValidator(keep)


def _keep_latest(value: Any) -> Any:
    """Context is oldest first, so extra sentences are cut from the front instead of failing."""
    return value[-MAX_CONTEXT:] if isinstance(value, list) else value


class _In(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class ExplainRequest(_In):
    question: Annotated[str, _tail(MAX_QUESTION)] = Field(default="", max_length=MAX_QUESTION)
    question_lang: QuestionLang = "auto"
    explain_lang: ExplainLang = "en"
    context: Annotated[list[Sentence], BeforeValidator(_keep_latest)] = Field(min_length=1, max_length=MAX_CONTEXT)
    hard_terms: Annotated[list[Term], _first(40)] = Field(default_factory=list, max_length=40)
    stuck_topics: Annotated[list[Term], _first(30)] = Field(default_factory=list, max_length=30)
    simpler: bool = False
    persona: str | None = Field(default=None, max_length=64)
    # A term note: the reader clicked this underlined term. "question" may then be empty.
    term: str = Field(default="", max_length=MAX_TERM)


class ExplainResponse(BaseModel):
    status: Status
    term: str = ""
    choices: list[str] = Field(default_factory=list)
    meaning: str = ""
    why_here: str = ""
    example: str = ""
    english_term: str = ""
    quoted_sentence: str = ""
    general_knowledge: bool = False
    general_knowledge_parts: list[str] = Field(default_factory=list)  # of meaning|why_here|example
    speak: str = ""
    topic: str = "general"
    frame: str | None = None  # the persona's analogy world, e.g. "cricket"
    concept: str | None = None  # knowledge-graph concept id of the answered term


class RecheckRequest(_In):
    said: Annotated[str, _tail(MAX_SAID)] = Field(max_length=MAX_SAID)
    lang: QuestionLang = "auto"
    explain_lang: ExplainLang = "en"
    key_points: list[Annotated[str, Field(max_length=MAX_KEY_POINT)]] = Field(min_length=1, max_length=5)
    section_text: str = Field(min_length=1, max_length=MAX_SECTION)


class AlsoSays(BaseModel):
    point: str
    quote: str


class RecheckResponse(BaseModel):
    caught: list[str]
    also_says: list[AlsoSays]
    speak: str
    differently: list[str]


class TTSRequest(_In):
    text: str = Field(min_length=1, max_length=MAX_TTS_TEXT)
    lang: str = Field(default="en", max_length=16)
