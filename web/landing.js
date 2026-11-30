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

// ---- hero looping demo ---------------------------------------------------------------------

// Step n reveals every [data-show] <= n. Step 0 is the empty card; 5 is the full note, then a hold.
const LOOP_STEPS = [
  { ms: 500, caption: "Asha asks out loud; Wispr Flow types it into the question box.", margo: "idle" },
  { ms: 1800, caption: "Asha asks out loud; Wispr Flow types it into the question box.", margo: "idle" },
  { ms: 1400, caption: "Gloss finds the term in the sentence she's on.", margo: "think" },
  { ms: 2200, caption: "What it means, in the language she chose.", margo: "think" },
  { ms: 2200, caption: "Why it matters in this sentence.", margo: "think" },
  { ms: 5000, caption: "An example from her world, cricket. Anything not from the text is labelled.", margo: "happy" },
];
const FULL_STEP = LOOP_STEPS.length - 1;
const MARGO = (mood) => `/brand/margo-hero-${mood}.svg`;

/** The hero loop with pause, off-screen and hidden-tab suspension, and a static frame under reduced motion. */
function initLoop() {
  const card = document.getElementById("hero-card");
  const bar = document.getElementById("loop-bar");
  const btn = document.getElementById("loop-btn");
  const stepEl = document.getElementById("loop-step");
  const textEl = document.getElementById("loop-text");
  const margo = card?.querySelector(".margo-peek");
  const idle = { showAnswerNow() {} };
  if (!card || !bar || !btn || !stepEl || !textEl) return idle;
  const parts = [...card.querySelectorAll("[data-show]")];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let step = 0;
  let timer = 0;
  let paused = false;
  let onScreen = true;
  ["idle", "think", "happy"].forEach((m) => { new Image().src = MARGO(m); });

  function setStep(n) {
    step = n;
    parts.forEach((el) => el.classList.toggle("is-on", Number(el.dataset.show) <= n));
    const s = LOOP_STEPS[n];
    stepEl.textContent = `${Math.max(n, 1)}/${FULL_STEP}`;
    textEl.textContent = s.caption;
    if (margo) margo.src = MARGO(s.margo);
  }

  const running = () => !paused && onScreen && !document.hidden && !reduce.matches;

  function schedule() {
    clearTimeout(timer);
    if (!running()) return;
    timer = setTimeout(() => {
      setStep((step + 1) % LOOP_STEPS.length);
      schedule();
    }, LOOP_STEPS[step].ms);
  }

  function setPaused(value) {
    paused = value;
    btn.classList.toggle("is-paused", paused);
    btn.querySelector(".loop-btn-label").textContent = paused ? "Play demo" : "Pause demo";
    if (paused) setStep(FULL_STEP); // a paused demo shows the whole note
    else setStep(0);
    schedule();
  }

  function applyMotionPreference() {
    clearTimeout(timer);
    if (reduce.matches) {
      // Static frame: the full note, no loop, no controls.
      bar.hidden = true;
      card.classList.remove("is-looping");
      setStep(FULL_STEP);
      return;
    }
    bar.hidden = false;
    card.classList.add("is-looping");
    setStep(paused ? FULL_STEP : 0);
    schedule();
  }

  btn.addEventListener("click", () => setPaused(!paused));
  reduce.addEventListener?.("change", applyMotionPreference);
  document.addEventListener("visibilitychange", schedule);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      schedule();
    }, { threshold: 0.25 }).observe(card);
  }
  applyMotionPreference();

  return {
    /** A chip was chosen: pause on that answer, in full, so the reader can take it in. */
    showAnswerNow() {
      if (card.classList.contains("is-looping")) setPaused(true);
    },
  };
}

function initLanguages(loop) {
  const group = document.getElementById("lang-chips");
  const body = document.getElementById("note-body");
  const status = document.getElementById("lang-status");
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
    loop.showAnswerNow();
    const name = chips().find((b) => b.dataset.lang === lang)?.textContent.trim();
    if (status && name) status.textContent = `Showing the real ${name} answer.`;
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
initLanguages(initLoop());
