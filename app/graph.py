"""Pre-seeded knowledge graph and personas (data/graph.json, data/personas.json; CONTRACT.md).

Validation is strict, so bad data fails loudly in tests: unknown domains or prerequisite ids,
cycles, a label or alias claimed by two concepts, and personas naming unknown concepts all raise.
`load_knowledge` catches the same errors at startup, logs them, and returns None (personas off)
so the app itself never crashes on data.
"""

import json
import logging
import re
from pathlib import Path
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

log = logging.getLogger("gloss.graph")

ID = r"^[a-z0-9][a-z0-9-]{0,63}$"
MAX_DATA_BYTES = 1_000_000


def _key(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


class Domain(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(pattern=ID)
    label: str = Field(min_length=1)


class Concept(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(pattern=ID)
    label: str = Field(min_length=1)
    domain: str
    definition: str = ""
    prerequisites: list[str] = Field(default_factory=list)
    aliases: list[str] = Field(default_factory=list)


class Graph(BaseModel):
    model_config = ConfigDict(extra="allow")
    domains: list[Domain] = Field(min_length=1)
    concepts: list[Concept] = Field(min_length=1)

    @model_validator(mode="after")
    def _check(self) -> "Graph":
        domain_ids = [d.id for d in self.domains]
        _no_duplicates(domain_ids, "domain id")
        concept_ids = [c.id for c in self.concepts]
        _no_duplicates(concept_ids, "concept id")
        known = set(concept_ids)
        for c in self.concepts:
            if c.domain not in domain_ids:
                raise ValueError(f"concept {c.id!r} has unknown domain {c.domain!r}")
            missing = [p for p in c.prerequisites if p not in known]
            if missing:
                raise ValueError(f"concept {c.id!r} has unknown prerequisites {missing}")
        _no_cycles({c.id: c.prerequisites for c in self.concepts})
        owner: dict[str, str] = {}
        for c in self.concepts:
            for name in {_key(n) for n in (c.label, *c.aliases)}:
                if name in owner and owner[name] != c.id:
                    raise ValueError(f"{name!r} names both {owner[name]!r} and {c.id!r}")
                owner[name] = c.id
        return self


class DomainKnowledge(BaseModel):
    known: list[str] = Field(default_factory=list)
    unknown: list[str] = Field(default_factory=list)


class Persona(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(pattern=ID)
    name: str = Field(min_length=1)
    role: str = ""
    label: str = ""
    think_lang: str = "en"
    frame: str = Field(min_length=1, max_length=60)
    domains: dict[str, DomainKnowledge] = Field(default_factory=dict)

    @property
    def known(self) -> set[str]:
        return {cid for d in self.domains.values() for cid in d.known}


class Personas(BaseModel):
    model_config = ConfigDict(extra="allow")
    personas: list[Persona] = Field(min_length=1)

    @model_validator(mode="after")
    def _check(self) -> "Personas":
        _no_duplicates([p.id for p in self.personas], "persona id")
        return self


def _no_duplicates(ids: list[str], what: str) -> None:
    seen: set[str] = set()
    for i in ids:
        if i in seen:
            raise ValueError(f"duplicate {what} {i!r}")
        seen.add(i)


def _no_cycles(edges: dict[str, list[str]]) -> None:
    state: dict[str, int] = {}  # 1 = on the current path, 2 = done

    def visit(node: str, path: list[str]) -> None:
        if state.get(node) == 2:
            return
        if state.get(node) == 1:
            raise ValueError(f"prerequisite cycle: {' -> '.join([*path, node])}")
        state[node] = 1
        for nxt in edges.get(node, []):
            visit(nxt, [*path, node])
        state[node] = 2

    for node in edges:
        visit(node, [])


def check_personas(personas: Personas, graph: Graph) -> None:
    """Personas may only name domains and concepts that exist in the graph."""
    domains = {d.id for d in graph.domains}
    concepts = {c.id for c in graph.concepts}
    for p in personas.personas:
        for domain_id, lists in p.domains.items():
            if domain_id not in domains:
                raise ValueError(f"persona {p.id!r} names unknown domain {domain_id!r}")
            missing = [c for c in (*lists.known, *lists.unknown) if c not in concepts]
            if missing:
                raise ValueError(f"persona {p.id!r} names unknown concepts {missing}")


class Knowledge:
    """Validated graph and personas with lookups built once. Never changed after construction."""

    def __init__(self, graph: Graph, personas: Personas) -> None:
        self.graph = graph
        self.personas = personas
        self._index = {_key(n): c for c in graph.concepts for n in (c.label, *c.aliases)}
        self._personas = {p.id: p for p in personas.personas}

    def concept_for(self, term: str | None) -> Concept | None:
        return self._index.get(_key(term)) if term else None

    def persona(self, persona_id: str | None) -> Persona | None:
        return self._personas.get(persona_id) if persona_id else None

    def known_labels(self, persona: Persona) -> list[str]:
        by_id = {c.id: c.label for c in self.graph.concepts}
        return sorted(by_id[c] for c in persona.known if c in by_id)

    def persona_summaries(self) -> list[dict[str, Any]]:
        return [
            {"id": p.id, "name": p.name, "role": p.role, "label": p.label or f"{p.name} · {p.role}",
             "think_lang": p.think_lang, "frame": p.frame, "known": sorted(p.known)}
            for p in self.personas.personas
        ]

    def annotate(self, sample: dict[str, Any], persona: Persona) -> dict[str, Any]:
        """The sample plus persona, a terms map and per-section gaps (a new dict; input untouched)."""
        known = persona.known
        terms: dict[str, dict[str, Any]] = {}
        sections = []
        for section in sample.get("sections", []):
            gaps = []
            for term in section.get("hard_terms", []):
                concept = self.concept_for(term)
                gap = concept is None or concept.id not in known
                terms[term] = {"concept": concept.id if concept else None,
                               "domain": concept.domain if concept else None, "gap": gap}
                if gap:
                    gaps.append(term)
            sections.append({**section, "gaps": gaps})
        return {**sample, "persona": persona.id, "terms": terms, "sections": sections}


def _read_json(path: Path) -> Any:
    if path.stat().st_size > MAX_DATA_BYTES:
        raise ValueError(f"{path.name} is too large")
    return json.loads(path.read_text(encoding="utf-8"))


def parse_knowledge(data_dir: Path) -> Knowledge:
    """Strict: raises on any problem. Tests call this directly."""
    graph = Graph.model_validate(_read_json(data_dir / "graph.json"))
    personas = Personas.model_validate(_read_json(data_dir / "personas.json"))
    check_personas(personas, graph)
    return Knowledge(graph, personas)


def load_knowledge(data_dir: Path) -> Knowledge | None:
    """For the app: None (personas off) when data/ is missing or invalid, with a log line."""
    if not (data_dir / "graph.json").is_file() or not (data_dir / "personas.json").is_file():
        log.warning("Knowledge graph data not found in %s; personas are off", data_dir.name)
        return None
    try:
        return parse_knowledge(data_dir)
    except (OSError, ValueError, ValidationError) as exc:
        log.error("Knowledge graph data is invalid (%s); personas are off: %s", type(exc).__name__, str(exc)[:300])
        return None
