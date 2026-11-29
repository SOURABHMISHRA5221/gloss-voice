"""Check data/graph.json and data/personas.json against samples/*.json.

Verifies: 4-6 domains; unique concept ids; every concept in a known domain; prerequisites exist
and form no cycle; no label or alias shared by two concepts; every sample hard term matches exactly
one concept; exactly the three personas with their fields; each persona's known/unknown lists
split every domain; and on every sample, each pair of personas sees a different set of gap
terms. Prints gap counts per sample
and persona. Exit code 1 on any failure.

Usage: python tools/check_graph.py [repo_root]
"""

import json
import sys
from pathlib import Path

PERSONAS = {
    "asha": ("Asha · commerce student", "hi", "cricket"),
    "ravi": ("Ravi · software engineer", "te", "software"),
    "meena": ("Meena · first-time investor", "ta", "running a household"),
}


def norm(text: str) -> str:
    return " ".join(text.casefold().split())


def load(root: Path) -> tuple[dict, dict, list[dict]]:
    graph = json.loads((root / "data/graph.json").read_text(encoding="utf-8"))
    personas = json.loads((root / "data/personas.json").read_text(encoding="utf-8"))
    samples = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((root / "samples").glob("*.json"))]
    return graph, personas, samples


def check_structure(graph: dict) -> list[str]:
    errors = []
    domains = [d["id"] for d in graph["domains"]]
    if not 4 <= len(domains) <= 6:
        errors.append(f"{len(domains)} domains; expected 4 to 6")
    ids = [c["id"] for c in graph["concepts"]]
    errors += [f"duplicate concept id {i}" for i in sorted({i for i in ids if ids.count(i) > 1})]
    for c in graph["concepts"]:
        if c["domain"] not in domains:
            errors.append(f"{c['id']}: unknown domain {c['domain']}")
        if not c.get("definition", "").strip():
            errors.append(f"{c['id']}: empty definition")
        errors += [f"{c['id']}: unknown prerequisite {p}" for p in c["prerequisites"] if p not in ids]
    return errors


def find_cycle(graph: dict) -> list[str]:
    prereqs = {c["id"]: c["prerequisites"] for c in graph["concepts"]}
    state: dict[str, int] = {}  # 1 = visiting, 2 = done

    def visit(node: str, path: list[str]) -> list[str]:
        if state.get(node) == 1:
            return path[path.index(node):] + [node]
        if state.get(node) == 2 or node not in prereqs:
            return []
        state[node] = 1
        for nxt in prereqs[node]:
            cycle = visit(nxt, path + [node])
            if cycle:
                return cycle
        state[node] = 2
        return []

    for node in prereqs:
        cycle = visit(node, [])
        if cycle:
            return [f"prerequisite cycle: {' -> '.join(cycle)}"]
    return []


def name_index(graph: dict) -> tuple[dict[str, set[str]], list[str]]:
    index: dict[str, set[str]] = {}
    for c in graph["concepts"]:
        for name in [c["label"], *c["aliases"]]:
            index.setdefault(norm(name), set()).add(c["id"])
    clashes = [f"'{n}' names several concepts: {sorted(ids)}" for n, ids in index.items() if len(ids) > 1]
    return index, clashes


def check_coverage(samples: list[dict], index: dict[str, set[str]]) -> tuple[dict[str, str], list[str]]:
    term_to_concept, errors = {}, []
    for s in samples:
        for sec in s["sections"]:
            for term in sec["hard_terms"]:
                hits = index.get(norm(term), set())
                if len(hits) != 1:
                    errors.append(f"{s['id']}/{sec['id']}: '{term}' matches {len(hits)} concepts")
                else:
                    term_to_concept[norm(term)] = next(iter(hits))
    return term_to_concept, errors


def check_personas(data: dict, graph: dict) -> tuple[dict[str, set[str]], list[str]]:
    errors, known = [], {}
    by_domain = {d["id"]: {c["id"] for c in graph["concepts"] if c["domain"] == d["id"]} for d in graph["domains"]}
    ids = [p["id"] for p in data["personas"]]
    if sorted(ids) != sorted(PERSONAS):
        errors.append(f"personas are {ids}; expected exactly {sorted(PERSONAS)}")
    for p in data["personas"]:
        want = PERSONAS.get(p["id"])
        if want and (p["label"], p["think_lang"], p["frame"]) != want:
            errors.append(f"{p['id']}: label/think_lang/frame should be {want}")
        known[p["id"]] = set()
        for dom, concepts in by_domain.items():
            lists = p["domains"].get(dom, {"known": [], "unknown": []})
            k, u = set(lists["known"]), set(lists["unknown"])
            if k & u:
                errors.append(f"{p['id']}/{dom}: both known and unknown: {sorted(k & u)}")
            if (k | u) != concepts:
                errors.append(f"{p['id']}/{dom}: lists don't match the domain's concepts")
            known[p["id"]] |= k
    return known, errors


def gap_terms(sample: dict, known: set[str], term_to_concept: dict[str, str]) -> frozenset[str]:
    """Hard terms (as written, case-folded) that are gaps for a persona."""
    return frozenset(norm(t) for sec in sample["sections"] for t in sec["hard_terms"]
                     if term_to_concept.get(norm(t)) not in known)


def check_differs(samples: list[dict], known: dict[str, set[str]], term_to_concept: dict[str, str]) -> list[str]:
    """Every sample: each pair of personas sees a different set of gap terms."""
    errors = []
    for s in samples:
        gaps = {p: gap_terms(s, k, term_to_concept) for p, k in known.items()}
        names = sorted(gaps)
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                if gaps[a] == gaps[b]:
                    errors.append(f"{s['id']}: {a} and {b} see the same gaps")
    return errors


def min_pair_difference(sample: dict, known: dict[str, set[str]], term_to_concept: dict[str, str]) -> int:
    """Smallest number of terms by which two personas' gap sets differ on this sample."""
    gaps = [gap_terms(sample, k, term_to_concept) for k in known.values()]
    return min(len(x ^ y) for i, x in enumerate(gaps) for y in gaps[i + 1:])


def print_table(samples: list[dict], known: dict[str, set[str]], term_to_concept: dict[str, str]) -> None:
    order = [p for p in PERSONAS if p in known]
    print(f"{'sample':24} {'terms':>5}  " + "  ".join(f"{p:>5}" for p in order)
          + "  min-diff   (gap terms per persona; min-diff = fewest terms separating two personas)")
    for s in samples:
        terms = {norm(t) for sec in s["sections"] for t in sec["hard_terms"]}
        gap_counts = [len(gap_terms(s, known[p], term_to_concept)) for p in order]
        print(f"{s['id']:24} {len(terms):>5}  " + "  ".join(f"{n:>5}" for n in gap_counts)
              + f"  {min_pair_difference(s, known, term_to_concept):>8}")


def main() -> int:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
    graph, personas, samples = load(root)
    errors = check_structure(graph) + find_cycle(graph)
    index, clashes = name_index(graph)
    term_to_concept, coverage = check_coverage(samples, index)
    known, persona_errors = check_personas(personas, graph)
    errors += clashes + coverage + persona_errors + check_differs(samples, known, term_to_concept)
    print(f"{len(graph['concepts'])} concepts in {len(graph['domains'])} domains; "
          f"{len(term_to_concept)} distinct hard terms across {len(samples)} samples")
    print_table(samples, known, term_to_concept)
    for e in errors:
        print("FAIL:", e)
    print("OK" if not errors else f"{len(errors)} problem(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
