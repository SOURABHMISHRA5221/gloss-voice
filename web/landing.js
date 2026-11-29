// Landing page behaviour: the theme toggle (same storage key as the app) and the "View as"
// persona demo, which marks the gap terms the real API returns for one lecture passage.

const THEME_KEY = "gloss.theme.v1"; // shared with the app (web/store.js, web/theme-init.js)
const SAMPLE_ID = "en-lecture-repo-emi";
const SECTION_INDEX = 1; // "From the RBI to your bank" is section 0; section 1 shows the difference
const SENTENCE_IDS = ["s2-1", "s2-3", "s2-4"];

// Used only if the API can't be reached; mirrors data/personas.json for this lecture.
const FALLBACK = {
  text: [
    "Most home loans in India are on a floating rate, which means the interest rate can change during the life of the loan.",
    "Most banks chose the repo rate as that external benchmark and add a fixed margin on top of it.",
    "So if your bank charges the repo rate plus 2.75%, and the repo rate rises by 25 basis points, your loan rate rises by the same 25 basis points.",
  ],
  personas: {
    asha: { label: "Asha · commerce student", gaps: ["external benchmark", "floating rate", "loan tenure", "repo rate", "transmission"] },
    ravi: { label: "Ravi · software engineer", gaps: ["basis points", "external benchmark", "Monetary Policy Committee", "transmission"] },
    meena: {
      label: "Meena · first-time investor",
      gaps: ["basis points", "external benchmark", "floating rate", "home loan", "loan tenure", "Monetary Policy Committee", "repo rate", "transmission"],
    },
  },
};

// ---- theme ---------------------------------------------------------------------------------

function readTheme() {
  try {
    return JSON.parse(localStorage.getItem(THEME_KEY)) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme) {
  const dark = theme === "dark";
  if (dark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121212" : "#ffffff");
  document.getElementById("theme-btn")?.setAttribute("aria-pressed", String(dark));
}

function initTheme() {
  const btn = document.getElementById("theme-btn");
  if (!btn) return;
  applyTheme(readTheme());
  btn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  });
}

// ---- persona demo --------------------------------------------------------------------------

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Text nodes and marked-term spans for `text`, marking whole-word, case-insensitive matches. */
export function markTerms(text, terms) {
  const list = [...new Set(terms.filter(Boolean))].sort((a, b) => b.length - a.length);
  const frag = document.createDocumentFragment();
  if (!list.length) {
    frag.append(text);
    return { frag, count: 0 };
  }
  const re = new RegExp(`\\b(${list.map(escapeRegExp).join("|")})\\b`, "gi");
  const found = new Set();
  let last = 0;
  for (const m of text.matchAll(re)) {
    frag.append(text.slice(last, m.index));
    const span = document.createElement("span");
    span.className = "term";
    span.textContent = m[0];
    frag.append(span);
    found.add(m[0].toLowerCase());
    last = m.index + m[0].length;
  }
  frag.append(text.slice(last));
  return { frag, count: found.size };
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadPersonaView(id, labels) {
  try {
    const sample = await getJson(`/api/samples/${SAMPLE_ID}?persona=${encodeURIComponent(id)}`);
    const section = sample.sections[SECTION_INDEX];
    const text = SENTENCE_IDS.map((sid) => section.sentences.find((s) => s.id === sid)?.text).filter(Boolean);
    if (text.length !== SENTENCE_IDS.length || !Array.isArray(section.gaps)) throw new Error("unexpected sample");
    return { text, gaps: section.gaps, label: labels[id] || FALLBACK.personas[id].label };
  } catch {
    const p = FALLBACK.personas[id];
    return { text: FALLBACK.text, gaps: p.gaps, label: p.label };
  }
}

function initPersonas() {
  const group = document.getElementById("persona-switch");
  const textEl = document.getElementById("persona-text");
  const roleEl = document.getElementById("persona-role");
  const noteEl = document.getElementById("persona-note");
  if (!group || !textEl) return;
  const buttons = [...group.querySelectorAll("button[data-persona]")];
  const labels = {};
  const cache = new Map();
  let current = 0;

  getJson("/api/personas")
    .then((list) => list.forEach((p) => { labels[p.id] = p.label; }))
    .catch(() => {}); // labels fall back to the static ones

  async function show(id) {
    const ticket = ++current;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.persona === id)));
    if (!cache.has(id)) cache.set(id, loadPersonaView(id, labels));
    const view = await cache.get(id);
    if (ticket !== current) return; // a newer click won
    const { frag, count } = markTerms(view.text.join(" "), view.gaps);
    textEl.replaceChildren(frag);
    roleEl.textContent = view.label;
    const name = view.label.split(" · ")[0];
    noteEl.textContent = `In these lines: ${count} ${count === 1 ? "term" : "terms"} marked for ${name}.`;
  }

  buttons.forEach((b) => b.addEventListener("click", () => show(b.dataset.persona)));
  group.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    const next = buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    next.focus();
    next.click();
    e.preventDefault();
  });
  show("asha");
}

initTheme();
initPersonas();
