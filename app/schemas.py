"""Request bodies. Limits keep pasted text and transcripts to sane sizes."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field

Lang = Literal["hi", "ta", "mr", "bn", "en"]
ExplainMode = Literal["native", "english", "mix"]

MAX_UTTERANCE = 600
MAX_SENTENCE = 800
MAX_PASSAGE = 20_000


class AskRequest(BaseModel):
    utterance: str = Field(default="", max_length=MAX_UTTERANCE)
    confidence: float | None = Field(default=None, ge=0, le=1)
    sentences: list[Annotated[str, Field(max_length=MAX_SENTENCE)]] = Field(min_length=1, max_length=3)
    think_lang: Lang = "en"
    explain_mode: ExplainMode = "native"
    term: str | None = Field(default=None, max_length=80)
    mode: Literal["normal", "simpler"] = "normal"
    last_term: str | None = Field(default=None, max_length=80)


class RecheckRequest(BaseModel):
    summary: str = Field(default="", max_length=MAX_UTTERANCE * 2)
    section: list[Annotated[str, Field(max_length=MAX_SENTENCE)]] = Field(min_length=1, max_length=12)
    think_lang: Lang = "en"
    explain_mode: ExplainMode = "native"


class UpcomingSentence(BaseModel):
    index: int
    text: str = Field(max_length=MAX_SENTENCE)


class HintRequest(BaseModel):
    upcoming: list[UpcomingSentence] = Field(max_length=12)
    stuck_topics: dict[str, int] = Field(default_factory=dict)
    asked_terms: list[str] = Field(default_factory=list, max_length=200)
    section_has_hint: bool = False


class PassageRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_PASSAGE)
    title: str | None = Field(default=None, max_length=120)
