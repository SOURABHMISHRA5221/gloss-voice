"""Load sample content from samples/<id>.json (format in CONTRACT.md).

Files are read on each request so content can be edited without a restart. A file that doesn't
match the format is skipped with a warning, never a crash.
"""

import json
import logging
import re
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

log = logging.getLogger("gloss.samples")

SAMPLE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
MAX_SAMPLE_BYTES = 512_000


class Sentence(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(min_length=1)
    text: str = Field(min_length=1)


class Section(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(min_length=1)
    heading: str = ""
    sentences: list[Sentence] = Field(min_length=1)
    key_points: list[str] = Field(default_factory=list)
    hard_terms: list[str] = Field(default_factory=list)


class Sample(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(pattern=SAMPLE_ID.pattern)
    title: str = Field(min_length=1)
    language: str = Field(pattern=r"^[a-z]{2}(-[A-Za-z]{4})?$")
    kind: Literal["lecture", "article"]
    sections: list[Section] = Field(min_length=1)


def _load(path: Path) -> Sample | None:
    try:
        if path.stat().st_size > MAX_SAMPLE_BYTES:
            log.warning("Skipping sample %s: file too large", path.name)
            return None
        sample = Sample.model_validate(json.loads(path.read_text(encoding="utf-8")))
    except (OSError, ValueError, ValidationError) as exc:
        log.warning("Skipping sample %s: %s", path.name, type(exc).__name__)
        return None
    if sample.id != path.stem:
        log.warning("Skipping sample %s: id %r doesn't match the file name", path.name, sample.id)
        return None
    return sample


def list_samples(samples_dir: Path) -> list[Sample]:
    if not samples_dir.is_dir():
        return []
    return [s for s in (_load(p) for p in sorted(samples_dir.glob("*.json"))) if s is not None]


def get_sample(samples_dir: Path, sample_id: str) -> Sample | None:
    if not SAMPLE_ID.match(sample_id):
        return None
    path = samples_dir / f"{sample_id}.json"
    return _load(path) if path.is_file() else None
