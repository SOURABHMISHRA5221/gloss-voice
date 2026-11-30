// "Your knowledge map" on the landing page (CONTRACT.md "Knowledge map on the landing").
// Renders into <section id="knowledge-map">. Live data: /api/graph, /api/personas and
// /api/samples/en-lecture-repo-emi?persona=X. Filled ink = known, teal ring = a gap (same meaning
// as in the app). "Knew this" fills a dot for this page only (memory; the app's marks are untouched).

const SAMPLE_ID = "en-lecture-repo-emi";
const CAPTION = "Gloss keeps a map of what you know. It marks only your gaps, and explains them through your world.";
const SVG_NS = "http://www.w3.org/2000/svg";
const W = 640;
const H = 400;

// Shown only if the API can't be reached, so the section still explains itself.
const FALLBACK = {
  graph: {
    domains: [
      { id: "monetary-policy", label: "Monetary policy" },
      { id: "banking-loans", label: "Banking and loans" },
      { id: "investing", label: "Investing" },
    ],
    concepts: [
      { id: "rbi", label: "RBI", domain: "monetary-policy", prerequisites: [] },
      { id: "repo-rate", label: "repo rate", domain: "monetary-policy", prerequisites: ["rbi"] },
      { id: "inflation", label: "inflation", domain: "monetary-policy", prerequisites: [] },
      { id: "emi", label: "EMI", domain: "banking-loans", prerequisites: [] },
      { id: "floating-rate", label: "floating rate", domain: "banking-loans", prerequisites: ["repo-rate"] },
      { id: "sip", label: "SIP", domain: "investing", prerequisites: [] },
      { id: "expense-ratio", label: "expense ratio", domain: "investing", prerequisites: [] },
    ],
  },
  personas: [
    { id: "asha", name: "Asha", role: "commerce student", known: ["rbi", "inflation", "sip"] },
    { id: "ravi", name: "Ravi", role: "software engineer", known: ["emi", "sip", "rbi"] },
    { id: "meena", name: "Meena", role: "first-time investor", known: ["emi", "inflation"] },
  ],
};

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "class") node.className = v;
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

async function getJSON(path) {
  const r = await fetch(path, { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

// ---------- layout: domain clusters on a grid, concepts spiralled inside each cluster ----------
function layout(graph) {
  const domains = graph.domains || [];
  const cols = domains.length <= 4 ? 2 : 3;
  const rows = Math.ceil(domains.length / cols);
  const cellW = W / cols;
  const cellH = (H - 20) / rows;
  const pos = new Map();
  const centers = domains.map((d, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, domains.length - row * cols);
    const offset = (cols - inRow) * cellW / 2; // centre a short last row
    const cx = offset + cellW * (i % cols) + cellW / 2;
    const cy = cellH * row + cellH / 2 - 8;
    const members = (graph.concepts || []).filter((c) => c.domain === d.id);
    members.forEach((c, k) => {
      const angle = k * 2.39996; // golden angle
      const radius = 12.5 * Math.sqrt(k + 0.6);
      pos.set(c.id, { x: cx + radius * Math.cos(angle) * 1.25, y: cy + radius * Math.sin(angle) });
    });
    const spread = 12.5 * Math.sqrt(members.length + 0.6);
    return { id: d.id, label: d.label, x: cx, y: cy + spread + 24 };
  });
  return { pos, centers };
}

// ---------- the lecture sentence where the three personas' gaps differ most ----------
function gapTermsIn(sentence, sample) {
  const text = sentence.toLowerCase();
  return Object.entries(sample.terms || {})
    .filter(([term, meta]) => meta.gap && text.includes(term.toLowerCase()))
    .map(([term]) => term);
}

function pickSentence(samples) {
  const first = Object.values(samples)[0];
  if (!first) return null;
  const sentences = first.sections.flatMap((s) => s.sentences.map((x) => x.text));
  let best = null;
  for (const text of sentences) {
    const sets = Object.values(samples).map((smp) => gapTermsIn(text, smp).sort().join("|"));
    const distinct = new Set(sets).size;
    const total = sets.reduce((n, s) => n + (s ? s.split("|").length : 0), 0);
    const score = distinct * 100 + total - text.length / 1000;
    if (!best || score > best.score) best = { text, score };
  }
  return best && best.text;
}

// ---------- component ----------
function mount(root, data, { live }) {
  const { graph, personas, samples } = data;
  const conceptsById = new Map((graph.concepts || []).map((c) => [c.id, c]));
  const knewLocally = new Map(personas.map((p) => [p.id, new Set()]));
  let current = personas[0]?.id;
  const sentence = live ? pickSentence(samples) : null;
  const { pos, centers } = layout(graph);

  const persona = () => personas.find((p) => p.id === current);
  const knows = (cid) => persona().known.includes(cid) || knewLocally.get(current).has(cid);
  const termGap = (term) => {
    const meta = samples[current]?.terms?.[term];
    return Boolean(meta && meta.gap && !knewLocally.get(current).has(meta.concept));
  };

  root.classList.add("km");
  root.replaceChildren();
  const titleId = "km-title";
  root.setAttribute("aria-labelledby", titleId);
  const status = el("p", { class: "km-status", role: "status", "aria-live": "polite", tabindex: "-1" });

  // View as: radios, updated in place so arrow keys keep focus.
  const group = el("div", { class: "km-segmented", role: "radiogroup", "aria-label": "View as" },
    personas.map((p) =>
      el("label", { class: "km-segment" },
        el("input", { type: "radio", name: "km-persona", value: p.id, class: "km-sr", checked: p.id === current || null,
          onchange: () => { current = p.id; update(); } }),
        el("span", { class: "km-seg-name" }, p.name),
        el("span", { class: "km-seg-role" }, p.role || ""))));

  const line = el("p", { class: "km-line", lang: "en" });
  const knewList = el("ul", { class: "km-knew", "aria-label": "Gaps in this line" });
  const svgEl = svg("svg", { class: "km-svg", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-labelledby": `${titleId}-svg-title ${titleId}-svg-desc` });
  const svgTitle = svg("title", { id: `${titleId}-svg-title` });
  const svgDesc = svg("desc", { id: `${titleId}-svg-desc` });
  const edges = svg("g", { class: "km-edges", "aria-hidden": "true" });
  const nodes = svg("g", { class: "km-nodes", "aria-hidden": "true" });
  const labels = svg("g", { class: "km-labels", "aria-hidden": "true" });
  svgEl.append(svgTitle, svgDesc, edges, nodes, labels);

  for (const c of graph.concepts || []) {
    for (const pre of c.prerequisites || []) {
      const a = pos.get(pre);
      const b = pos.get(c.id);
      if (a && b) edges.append(svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
    }
  }
  const dots = new Map();
  for (const c of graph.concepts || []) {
    const p = pos.get(c.id);
    if (!p) continue;
    const dot = svg("circle", { cx: p.x, cy: p.y, r: 6, class: "km-dot" });
    const tip = svg("title");
    dot.append(tip);
    nodes.append(dot);
    dots.set(c.id, { dot, tip });
  }
  for (const d of centers) {
    const t = svg("text", { x: d.x, y: d.y, "text-anchor": "middle", class: "km-domain" });
    // Long topic names go on two lines so they fit their column, even when the map is scaled down.
    const words = d.label.split(" ");
    const lines = d.label.length > 14 && words.length > 1
      ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")]
      : [d.label];
    lines.forEach((text, i) => {
      const span = svg("tspan", { x: d.x, dy: i === 0 ? 0 : "1.15em" });
      span.textContent = text;
      t.append(span);
    });
    labels.append(t);
  }

  const list = el("div", { class: "km-list" });
  const details = el("details", { class: "km-details" }, el("summary", {}, "Show the map as a list"), list);

  root.append(
    el("div", { class: "km-inner" },
      el("div", { class: "km-copy" },
        el("p", { class: "km-kicker" }, "Your knowledge map"),
        el("h2", { class: "km-caption", id: titleId }, CAPTION),
        el("div", { class: "km-viewas" }, el("span", { class: "km-viewas-label", "aria-hidden": "true" }, "View as"), group),
        live && sentence
          ? el("figure", { class: "km-demo" }, el("figcaption", {}, "One line from a lecture in Gloss, marked for this reader"), line, knewList)
          : el("p", { class: "km-note" }, "The live map couldn't load right now, so this is a small example."),
        status),
      el("div", { class: "km-map" },
        el("div", { class: "km-legend", "aria-hidden": "true" },
          el("span", {}, el("i", { class: "km-key km-key-known" }), "Known"),
          el("span", {}, el("i", { class: "km-key km-key-gap" }), "New to them")),
        svgEl,
        details)));

  function renderLine() {
    if (!(live && sentence)) return;
    const gaps = Object.keys(samples[current]?.terms || {}).filter(termGap)
      .filter((t) => sentence.toLowerCase().includes(t.toLowerCase()))
      .sort((a, b) => b.length - a.length);
    line.replaceChildren();
    if (!gaps.length) {
      line.append(sentence);
    } else {
      // Whole words only, plurals included ("home loans" is marked as one word, not "home loan" + "s").
      const re = new RegExp(`\\b(${gaps.map((g) => g.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?:es|s)?\\b`, "gi");
      const parts = [];
      let last = 0;
      for (const m of sentence.matchAll(re)) {
        parts.push(sentence.slice(last, m.index), el("mark", { class: "km-term" }, m[0]));
        last = m.index + m[0].length;
      }
      parts.push(sentence.slice(last));
      line.append(...parts);
      return finishLine(gaps);
    }
    finishLine(gaps);
  }

  function finishLine(gaps) {
    knewList.replaceChildren(
      ...[...new Set(gaps.map((g) => samples[current].terms[g].concept))].map((cid) => {
        const label = conceptsById.get(cid)?.label || cid;
        return el("li", {},
          el("span", { class: "km-knew-term" }, label),
          el("button", { type: "button", class: "km-knew-btn", "aria-label": `Knew this: ${label}`, onclick: (event) => {
            const index = [...knewList.querySelectorAll(".km-knew-btn")].indexOf(event.currentTarget);
            knewLocally.get(current).add(cid);
            status.textContent = `${label}: marked as known for ${persona().name}. Its dot is filled.`;
            update({ keepStatus: true });
            // The list was rebuilt: keep focus on the next "Knew this", or the status line if none is left.
            const buttons = knewList.querySelectorAll(".km-knew-btn");
            (buttons[Math.min(index, buttons.length - 1)] || status).focus();
          } }, "Knew this"));
      }));
  }

  function renderMap() {
    let known = 0;
    for (const [cid, { dot, tip }] of dots) {
      const k = knows(cid);
      known += k ? 1 : 0;
      dot.setAttribute("class", `km-dot ${k ? "km-dot-known" : "km-dot-gap"}`);
      tip.textContent = `${conceptsById.get(cid)?.label}: ${k ? "known" : "new to " + persona().name}`;
    }
    const total = dots.size;
    svgTitle.textContent = `${persona().name}'s knowledge map`;
    svgDesc.textContent = `${known} of ${total} concepts known, ${total - known} new to ${persona().name}, across ${centers.length} topics. The list below has every concept.`;
    list.replaceChildren(
      ...(graph.domains || []).map((d) => {
        const members = (graph.concepts || []).filter((c) => c.domain === d.id);
        return el("section", { class: "km-list-domain" },
          el("h3", {}, d.label),
          el("ul", {}, members.map((c) => el("li", { class: knows(c.id) ? "is-known" : "is-gap" }, c.label, " — ", knows(c.id) ? "known" : "new to them"))));
      }));
  }

  function update({ keepStatus = false } = {}) {
    for (const input of group.querySelectorAll("input")) input.checked = input.value === current;
    if (!keepStatus) status.textContent = "";
    renderLine();
    renderMap();
  }

  update();
}

async function init() {
  const root = document.getElementById("knowledge-map");
  if (!root) return;
  try {
    const [graph, personas] = await Promise.all([getJSON("/api/graph"), getJSON("/api/personas")]);
    if (!graph?.concepts?.length || !personas?.length) throw new Error("empty graph or personas");
    const samples = {};
    await Promise.all(personas.map(async (p) => {
      samples[p.id] = await getJSON(`/api/samples/${SAMPLE_ID}?persona=${encodeURIComponent(p.id)}`);
    }));
    mount(root, { graph, personas, samples }, { live: true });
  } catch {
    mount(root, { ...FALLBACK, samples: {} }, { live: false });
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
