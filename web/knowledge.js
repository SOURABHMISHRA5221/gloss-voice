// What the chosen persona knows, and so which terms get a mark (CONTRACT.md "Knowledge graph and
// personas"). A term is marked if it's a server gap and not marked "Knew this", or if marked
// "This is new". Without a persona (or an older server) every hard term is marked, as before.

/**
 * @param {object} o
 * @param {object|null} o.persona   {id, name, frame, known: [conceptId]} from /api/personas
 * @param {object|null} o.graph     {domains, concepts} from /api/graph
 * @param {object} o.sample         sample JSON; with ?persona it carries `terms`
 * @param {object} o.marks          {conceptId: "known" | "new"} for this persona
 * @param {Set<string>} o.moved     concept ids marked during this session
 */
export function createKnowledge({ persona, graph, sample, marks = {}, moved = new Set() }) {
  const concepts = graph?.concepts || [];
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const termsMeta = new Map(Object.entries(sample?.terms || {}).map(([k, v]) => [k.toLowerCase(), v]));
  const knownBase = new Set(persona?.known || []);

  function conceptFor(term) {
    const t = String(term || "").toLowerCase().trim();
    if (!t) return null;
    const meta = termsMeta.get(t);
    if (meta?.concept) return meta.concept;
    const c = concepts.find((x) => x.label.toLowerCase() === t || (x.aliases || []).some((a) => a.toLowerCase() === t));
    return c ? c.id : null;
  }

  function knows(conceptId) {
    if (marks[conceptId] === "known") return true;
    if (marks[conceptId] === "new") return false;
    return knownBase.has(conceptId);
  }

  function isGap(term) {
    const meta = termsMeta.get(String(term || "").toLowerCase());
    const concept = conceptFor(term);
    if (concept && marks[concept] === "new") return true;
    if (concept && marks[concept] === "known") return false;
    if (meta) return meta.gap !== false;
    if (!persona || !concept) return true;
    return !knownBase.has(concept);
  }

  function domainLabel(conceptId, fallback = "") {
    const c = byId.get(conceptId);
    const d = c && (graph?.domains || []).find((x) => x.id === c.domain);
    return d ? d.label : fallback;
  }

  /** Domain dot clusters for "<name>'s map": known, gap, or moved this session. */
  function mapData() {
    return (graph?.domains || []).map((d) => ({
      id: d.id,
      label: d.label,
      dots: concepts
        .filter((c) => c.domain === d.id)
        .map((c) => ({ id: c.id, label: c.label, state: moved.has(c.id) ? "moved" : knows(c.id) ? "known" : "gap" })),
    }));
  }

  const markOf = (conceptId) => marks[conceptId] || null;

  return { persona, conceptFor, isGap, knows, markOf, domainLabel, mapData, hasPersona: Boolean(persona) };
}
