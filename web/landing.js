// Landing page behaviour: the theme toggle (same storage key as the app) and the hero's "Answer in"
// chips, which swap in real answers captured from the app (web/landing/answers.json). The persona
// demo lives in v-web's knowledge map (landing-map.js).

const THEME_KEY = "gloss.theme.v1"; // shared with the app (web/store.js, web/theme-init.js)
const ANSWERS_URL = "/landing/answers.json";
const PARTS = ["meaning", "why_here", "example"];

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

// ---- hero language chips -------------------------------------------------------------------

/**
 * Fill the hero note with one captured answer; every string goes in as text, never HTML.
 * @param {HTMLElement} body the note's Background panel
 * @param {{meaning?: string, why_here?: string, example?: string, general_knowledge_parts?: string[]}} answer
 * @param {string} lang BCP 47 tag for the answer text (hi, hi-Latn, ta, te, en)
 */
export function renderAnswer(body, answer, lang) {
  body.setAttribute("lang", lang);
  const gk = new Set(answer.general_knowledge_parts || []);
  for (const part of PARTS) {
    const p = body.querySelector(`[data-part="${part}"]`);
    const tag = body.querySelector(`[data-part-tag="${part}"]`);
    if (p) p.textContent = answer[part] || "";
    if (tag) {
      const isGk = gk.has(part);
      tag.textContent = isGk ? "General knowledge" : "From the text";
      tag.className = `tag ${isGk ? "tag-gk" : "tag-text"}`;
    }
  }
}

function initLanguages() {
  const group = document.getElementById("lang-chips");
  const body = document.getElementById("note-body");
  if (!group || !body) return;
  const chips = () => [...group.querySelectorAll("button[data-lang]")];
  let answers = null;

  fetch(ANSWERS_URL, { headers: { Accept: "application/json" } })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => {
      answers = data.answers || {};
      // A chip without a captured answer is dropped rather than faked.
      chips().forEach((b) => { if (!answers[b.dataset.lang]) b.remove(); });
      reserveHeight();
      window.addEventListener("resize", reserveHeight);
    })
    .catch(() => {
      // The static Hinglish answer stays; without the other answers the chips would mislead.
      group.closest(".lang-row")?.remove();
    });

  // Hold the note at its tallest answer so switching languages never moves the page below it.
  function reserveHeight() {
    const current = chips().find((b) => b.getAttribute("aria-pressed") === "true")?.dataset.lang;
    if (!current || !answers?.[current]) return;
    body.style.minHeight = "";
    let tallest = 0;
    for (const b of chips()) {
      renderAnswer(body, answers[b.dataset.lang], b.dataset.lang);
      tallest = Math.max(tallest, body.offsetHeight);
    }
    renderAnswer(body, answers[current], current);
    body.style.minHeight = `${tallest}px`;
  }

  function show(lang) {
    if (!answers?.[lang]) return;
    chips().forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    renderAnswer(body, answers[lang], lang);
  }

  group.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-lang]");
    if (b) show(b.dataset.lang);
  });
  group.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const live = chips();
    const i = live.indexOf(document.activeElement);
    if (i < 0) return;
    const next = live[(i + (e.key === "ArrowRight" ? 1 : live.length - 1)) % live.length];
    next.focus();
    show(next.dataset.lang);
    e.preventDefault();
  });
}

initTheme();
initLanguages();
