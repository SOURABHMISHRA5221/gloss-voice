"""Request and response bodies for /api/explain and /api/recheck, exactly as in CONTRACT.md."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

QuestionLang = Literal["hi", "en", "ta", "mr", "bn", "auto"]
ExplainLang = Literal["hi", "hi-Latn", "en", "ta", "mr", "bn", "mix"]
Status = Literal["answer", "choose", "not_in_content"]

MAX_QUESTION = 600
MAX_SENTENCE = 800
MAX_TERM = 80
MAX_CONTEXT = 6  # the contract sends 3; extra older sentences are dropped, not rejected
MAX_SAID = 2_000
MAX_SECTION = 8_000
MAX_KEY_POINT = 400

Sentence = Annotated[str, Field(max_length=MAX_SENTENCE)]
Term = Annotated[str, Field(max_length=MAX_TERM)]


class _In(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class ExplainRequest(_In):
    question: str = Field(max_length=MAX_QUESTION)
    question_lang: QuestionLang = "auto"
    explain_lang: ExplainLang = "en"
    context: list[Sentence] = Field(min_length=1, max_length=MAX_CONTEXT)
    hard_terms: list[Term] = Field(default_factory=list, max_length=40)
    stuck_topics: list[Term] = Field(default_factory=list, max_length=30)
    simpler: bool = False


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


class RecheckRequest(_In):
    said: str = Field(max_length=MAX_SAID)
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
