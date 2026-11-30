// Boot: check the server, pick a voice engine, show the home screen, then run a reading session.

import { api, isMock } from "./api.js";
import { isPaste, renderLanguageChoices, renderSamples } from "./home.js";
import { ENGINE_LABELS, MESSAGES } from "./i18n.js";
import { parsePasted } from "./paste.js";
import { syncSheetInert } from "./panel.js";
import { createSession } from "./session.js";
import { createAppEngine, createTextEngine } from "./speech/engine.js";
import { chooseMode, engineFor, offeredModes } from "./speech/pick.js";
import { createKnowledge } from "./knowledge.js";
import { renderPersonaControl } from "./persona.js";
import { loadMarks, loadPersonaId, loadPrefs, loadTheme, loadVoiceMode, saveMark, savePersonaId, savePrefs, saveTheme, saveVoiceMode } from "./store.js";
import { bindPushToTalk } from "./voice.js";
import { disableTts } from "./speech/say.js";
import { renderRecs, usableItems } from "./recs.js";

const $ = (id) => document.getElementById(id);
const el = {
  home: $("home"), reader: $("reader"), sampleList: $("sample-list"), pasteBox: $("paste-box"),
  pasteText: $("paste-text"), think: $("think-lang"), explain: $("explain-mode"), start: $("start-btn"),
  homeError: $("home-error"), voiceBadge: $("voice-badge"), aiBadge: $("ai-badge"), status: $("status-line"),
  back: $("back-btn"), title: $("passage-title"), body: $("passage-body"), panel: $("answer-panel"),
  notes: $("notes-list"), stuck: $("stuck-list"), hint: $("hint-slot"), play: $("play-btn"),
  prev: $("prev-btn"), next: $("next-btn"), mic: $("mic-btn"), askForm: $("ask-form"), askInput: $("ask-input"),
  offline: $("offline-banner"), voiceMode: $("voice-mode"), themeBtn: $("theme-btn"),
  viewAsHome: $("view-as-home"), viewAsReader: $("view-as-reader"), map: $("map-panel"), nextPanel: $("next-panel"),
  findForm: $("find-form"), findInput: $("find-input"), findStatus: $("find-status"), findResults: $("find-results"),
  find: $("find"),
};
let recsOn = false; // health: YouTube or web search has a key

// Wispr Flow desktop app dictation: v-wispr's autosend.js sends a box's text 1.5 s after it
// stops changing. Imported optionally so a missing file never breaks the page.
const autosend = await import("./speech/autosend.js").catch(() => null);
const bindAutoSend = autosend?.bindAutoSend ?? null;

let prefs = loadPrefs();
let selectedSample = prefs.sampleId;
let engine = createAppEngine();
let wisprApi = false;

function setStatus(text = "") {
  el.status.textContent = text;
  el.status.hidden = !text;
}

// The header picker always shows the active mode; "Voice: type" appears only when browser
// speech isn't available here.
function renderVoicePicker() {
  const modes = [...offeredModes({ wisprApi }), ...(engine.name === "text" ? ["text"] : [])];
  el.voiceMode.replaceChildren(
    ...modes.map((m) => {
      const option = document.createElement("option");
      option.value = m;
      option.textContent = ENGINE_LABELS[m];
      option.selected = m === engine.name;
      return option;
    }),
  );
}

// The question box shows the full Wispr Flow hint where it fits (README wording) and a short
// form where it would be clipped; the help line above always carries the full hint.
const SHORT_APP_HINT = "Ask in any language";
let measureCtx = null;
function fitAskPlaceholder() {
  if (engine.name !== "wispr-app") {
    el.askInput.placeholder = "Or type / dictate here";
    return;
  }
  const s = getComputedStyle(el.askInput);
  const room = el.askInput.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
  measureCtx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  const fits = room > 0 && measureCtx.measureText(MESSAGES.appHint).width <= room;
  el.askInput.placeholder = fits || room <= 0 ? MESSAGES.appHint : SHORT_APP_HINT;
}
new ResizeObserver(() => fitAskPlaceholder()).observe(el.askInput);
document.fonts?.ready.then(() => fitAskPlaceholder());

function setEngine(next) {
  engine = next;
  el.voiceBadge.dataset.engine = engine.name;
  el.mic.setAttribute("aria-disabled", String(engine.name === "text"));
  el.mic.querySelector(".sr-only").textContent =
    engine.name === "wispr-app" ? "Ask with Wispr Flow: focuses the question box" : "Ask a question";
  fitAskPlaceholder();
  document.body.classList.toggle("no-voice", engine.name === "text");
  document.body.classList.toggle("voice-app", engine.name === "wispr-app");
  renderVoicePicker();
}

async function switchMode(mode, { remember }) {
  if (remember) saveVoiceMode(mode);
  setStatus("");
  const next = await engineFor(mode);
  setEngine(next);
  if (mode === "wispr" && next.name !== "wispr") setStatus(MESSAGES.wisprFallback);
  if (mode === "browser" && next.name === "text") setStatus(MESSAGES.noVoice);
}

el.voiceMode.addEventListener("change", () => {
  if (el.voiceMode.value !== "text") switchMode(el.voiceMode.value, { remember: true });
});

// App mode: focus the box Wispr Flow will type into (recheck box when a recheck is open).
function focusDictationBox() {
  setStatus("");
  session.holdPlayback();
  dictation.armed = true;
  (session.dictationBox() || el.askInput).focus();
}

// "Typed by Wispr Flow": only when we can tell. In app mode, after the mic or Space armed the box,
// text that arrives as a multi-character insert (not single key presses) came from dictation.
const dictation = { armed: false, lastKey: 0, dictated: false };
const dictatedTag = document.getElementById("dictated-tag");
function setDictated(on) {
  dictation.dictated = on;
  dictatedTag.hidden = !on;
}
el.askInput.addEventListener("keydown", (e) => {
  if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) dictation.lastKey = performance.now();
});
el.askInput.addEventListener("input", (e) => {
  if (!el.askInput.value.trim()) return setDictated(false);
  const typedKey = performance.now() - dictation.lastKey < 100 && (e.data || "").length <= 1;
  const bulkInsert = e.inputType === "insertFromPaste" || e.inputType === "insertReplacementText" || (e.data || "").length > 1;
  if (engine.name === "wispr-app" && dictation.armed && bulkInsert && !typedKey) setDictated(true);
  else if (typedKey && !dictation.dictated) setDictated(false);
});
el.askInput.addEventListener("blur", () => {
  dictation.armed = false;
});

// Focus guard: Wispr Flow pastes into whatever has focus. If the reader started dictating with
// nothing focused (or a button focused), the text would vanish; catch the paste and put it in the
// box it was meant for, where auto-send picks it up as usual.
document.addEventListener("paste", (e) => {
  if (engine.name !== "wispr-app" || !session.isActive()) return;
  const t = e.target;
  if (t instanceof HTMLElement && t.closest("input, textarea, select, [contenteditable]")) return;
  const text = e.clipboardData?.getData("text/plain")?.trim();
  if (!text) return;
  e.preventDefault();
  const box = session.dictationBox() || el.askInput;
  box.focus();
  box.value = text.slice(0, Number(box.maxLength) > 0 ? Number(box.maxLength) : 600);
  if (box === el.askInput) setDictated(true);
  box.dispatchEvent(new Event("input", { bubbles: true }));
});

const isDictationBox = (t) => t instanceof HTMLElement && (t.id === "ask-input" || t.id === "recheck-input");
document.addEventListener("focusin", (e) => {
  if (isDictationBox(e.target)) document.body.classList.add("is-dictating");
});
document.addEventListener("focusout", (e) => {
  if (isDictationBox(e.target)) document.body.classList.remove("is-dictating");
});

function focusAsk(force) {
  if (force || !matchMedia("(pointer: coarse)").matches) el.askInput.focus();
}

// ---------- personas ("View as") and what each one knows ----------
let personas = [];
let graph = null;
let personaId = null;
let currentSample = null;
const movedThisSession = new Map(); // personaId -> Set(conceptId)

const currentPersona = () => personas.find((p) => p.id === personaId) || null;
const movedFor = (id) => movedThisSession.get(id) || movedThisSession.set(id, new Set()).get(id);

function buildKnowledge(sample) {
  const persona = currentPersona();
  return createKnowledge({
    persona, graph, sample,
    marks: persona ? loadMarks(persona.id) : {},
    moved: persona ? movedFor(persona.id) : new Set(),
  });
}

function onMark(conceptId, value) {
  const persona = currentPersona();
  if (!persona || !conceptId) return;
  saveMark(persona.id, conceptId, value);
  movedFor(persona.id).add(conceptId);
  session.setKnowledge(buildKnowledge(currentSample));
}

function renderPersonaControls() {
  renderPersonaControl(el.viewAsHome, personas, personaId, (id) => pickPersona(id, { fromHome: true }));
  renderPersonaControl(el.viewAsReader, personas, personaId, (id) => pickPersona(id, { fromHome: false }));
}

async function fetchSample(id) {
  if (!personaId) return api.sample(id);
  try {
    return await api.sample(id, personaId);
  } catch (err) {
    if (err.code === "unknown_persona" || err.status === 404 || err.status === 422) return api.sample(id);
    throw err;
  }
}

async function pickPersona(id, { fromHome }) {
  personaId = id;
  savePersonaId(id);
  const persona = currentPersona();
  // On home, a persona also sets the think-language default (the reader can still change it).
  if (fromHome && persona?.think_lang) {
    updatePrefs({ thinkLang: persona.think_lang });
    renderLanguageChoices(el, prefs, updatePrefs);
  }
  renderPersonaControls();
  if (!session.isActive() || !currentSample) return;
  const at = session.currentIndex();
  try {
    currentSample = isPaste(selectedSample) ? currentSample : await fetchSample(currentSample.id);
  } catch {
    // keep the current sample; marks still follow the persona's known list
  }
  session.open(currentSample, prefs, { knowledge: buildKnowledge(currentSample), at });
}

const session = createSession({ el, bindAutoSend, setStatus, focusAsk, onMark, recsEnabled: () => recsOn });

// ---------- voice ----------
async function onVoiceError(err, engineName) {
  const code = err?.code;
  session.onListenCancel();
  if (err?.message === "Cancelled") return; // wispr.js: a newer start superseded this one
  if (code === "mic-blocked") {
    setStatus(MESSAGES.micBlocked);
    focusAsk(true);
    return;
  }
  if (code === "network") {
    // No focus move: the reader may just retry with Space once the connection is back.
    setStatus(navigator.onLine ? MESSAGES.network : MESSAGES.offline);
    return;
  }
  if (engineName === "wispr") {
    setEngine(createAppEngine());
    setStatus(MESSAGES.wisprFallback);
    return;
  }
  setEngine(createTextEngine());
  setStatus(MESSAGES.noVoice);
  focusAsk(false);
}

bindPushToTalk({
  button: el.mic,
  getEngine: () => engine,
  startOptions: () => ({ ...session.startOptions(), onInterim: session.onInterim }),
  onStart: () => {
    setStatus("");
    session.onListenStart();
  },
  onResult: (r) => session.handleUtterance(r),
  onError: onVoiceError,
  onTextOnly: () => {
    setStatus(MESSAGES.noVoice);
    focusAsk(true);
  },
  onAppFocus: focusDictationBox,
  onCancel: () => session.onListenCancel(),
  isEnabled: () => session.isActive(),
});

// ---------- typed / dictated questions ----------
function submitTyped(text) {
  const value = (text || "").trim();
  if (!value) return;
  el.askInput.value = "";
  const dictated = dictation.dictated;
  setDictated(false);
  session.handleUtterance({ text: value, lang: null, confidence: null }, { typed: true, dictated });
}

el.askForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitTyped(el.askInput.value);
});
el.askInput.addEventListener("focus", () => session.holdPlayback());
// Text landing in the box (Wispr Flow pastes it while reading may still be playing) pauses reading.
el.askInput.addEventListener("input", () => {
  if (el.askInput.value.trim()) session.holdPlayback();
});
bindAutoSend?.(el.askInput, { send: submitTyped });

// ---------- reader controls ----------
el.play.addEventListener("click", () => session.togglePlay());
el.next.addEventListener("click", () => session.next());
el.prev.addEventListener("click", () => session.prev());
el.back.addEventListener("click", showHome);
window.addEventListener("keydown", (e) => {
  if (!session.isActive() || e.target.closest?.("input, textarea, select")) return;
  if (e.key === "ArrowRight" && !e.altKey) session.next();
  if (e.key === "ArrowLeft" && !e.altKey) session.prev();
});

// ---------- home ----------
function updatePrefs(patch) {
  prefs = { ...prefs, ...patch };
  savePrefs(prefs);
}

function selectSample(id) {
  selectedSample = id;
  updatePrefs({ sampleId: id });
  el.pasteBox.hidden = !isPaste(id);
  if (isPaste(id)) el.pasteText.focus();
}

async function loadSamples() {
  try {
    const samples = await api.samples();
    selectedSample = renderSamples(el.sampleList, samples, selectedSample, selectSample);
  } catch (err) {
    selectedSample = renderSamples(el.sampleList, [], null, selectSample);
    el.homeError.textContent = `Couldn't load the samples (${err.message}). You can still paste your own text.`;
  }
  el.pasteBox.hidden = !isPaste(selectedSample);
}

async function start() {
  el.homeError.textContent = "";
  let sample = null;
  if (isPaste(selectedSample)) {
    sample = parsePasted(el.pasteText.value, prefs.thinkLang);
    if (!sample) {
      el.homeError.textContent = "Paste some text first.";
      el.pasteText.focus();
      return;
    }
  } else {
    el.start.disabled = true;
    try {
      sample = await fetchSample(selectedSample);
    } catch (err) {
      el.homeError.textContent = `Couldn't open that sample: ${err.message}`;
      return;
    } finally {
      el.start.disabled = false;
    }
  }
  el.home.hidden = true;
  el.reader.hidden = false;
  document.body.dataset.view = "reader";
  currentSample = sample;
  session.open(sample, prefs, { knowledge: buildKnowledge(sample) });
  window.scrollTo(0, 0);
  el.title.focus({ preventScroll: true });
}

function showHome() {
  session.close();
  setStatus("");
  document.body.classList.remove("sheet-open");
  el.reader.hidden = true;
  el.home.hidden = false;
  document.body.dataset.view = "home";
  syncSheetInert();
}

el.start.addEventListener("click", start);

// ---------- "Or find something to learn": topic search (only the typed words are sent) ----------
let findSeq = 0;
async function find(q) {
  const query = q.trim().slice(0, 80);
  if (!query) {
    el.findStatus.textContent = "Type a topic first.";
    el.findInput.focus();
    return;
  }
  const seq = ++findSeq;
  el.findStatus.textContent = "";
  renderRecs(el.findResults, { loading: true });
  try {
    const res = await api.search({ q: query, lang: prefs.thinkLang });
    if (seq !== findSeq) return;
    const items = usableItems(res.items);
    renderRecs(el.findResults, { items }, { max: 8 });
    el.findStatus.textContent = items.length ? `${items.length} suggestions for “${query}”` : `Nothing found for “${query}” right now. Try other words.`;
  } catch (err) {
    if (seq !== findSeq) return;
    renderRecs(el.findResults, { items: [] });
    el.findStatus.textContent = err.code === "rate_limited" ? MESSAGES.busy
      : err.code === "invalid_request" ? "Type a topic of up to 80 characters."
      : "Search isn't available right now. You can still read a sample or paste your own text.";
  }
}
el.findForm.addEventListener("submit", (e) => {
  e.preventDefault();
  find(el.findInput.value);
});

/** No YouTube or web search key: say which keys are missing instead of offering a dead search box. */
function setupFind(health) {
  // A server without the suggestions API at all (no youtube / web_search in health): no search box.
  if (!("youtube" in health) && !("web_search" in health)) return;
  el.find.hidden = false;
  const missing = [!health.web_search && "TAVILY_API_KEY", !health.youtube && "YOUTUBE_API_KEY"].filter(Boolean);
  const off = missing.length === 2;
  el.findInput.disabled = off;
  el.findForm.querySelector("button").disabled = off;
  el.findStatus.textContent = off ? `Key not set: ${missing.join(", ")}` : "";
  el.find.classList.toggle("is-off", off);
}

// ---------- theme (light by default; dark only through this toggle) ----------
function applyTheme(theme) {
  const dark = theme === "dark";
  if (dark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  el.themeBtn.setAttribute("aria-pressed", String(dark));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121212" : "#ffffff");
}
applyTheme(loadTheme());
el.themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  saveTheme(next);
  applyTheme(next);
});

// ---------- connectivity ----------
function updateOnline() {
  el.offline.hidden = navigator.onLine;
}
window.addEventListener("online", updateOnline);
window.addEventListener("offline", updateOnline);

// The dock grows when a hint or status line shows; keep the page padding and phone sheet above it.
const dock = document.querySelector(".dock");
new ResizeObserver(() => {
  if (dock.offsetHeight) document.documentElement.style.setProperty("--dock-h", `${dock.offsetHeight}px`);
  fitSide();
}).observe(dock);

// Desktop: the sticky answer column must end above the dock from wherever it starts (before the page
// scrolls it sits lower than its sticky top), or the dock covers the card's buttons.
const side = document.querySelector(".side");
const SIDE_GAP = 16;
let sideFrame = 0;
function fitSide() {
  if (sideFrame) return;
  sideFrame = requestAnimationFrame(() => {
    sideFrame = 0;
    const top = Math.max(side.getBoundingClientRect().top, SIDE_GAP);
    const room = window.innerHeight - (dock.offsetHeight || 0) - top - SIDE_GAP;
    document.documentElement.style.setProperty("--side-max", `${Math.max(room, 240)}px`);
  });
}
window.addEventListener("scroll", fitSide, { passive: true });
window.addEventListener("resize", fitSide);

// ---------- boot ----------
async function boot() {
  updateOnline();
  renderLanguageChoices(el, prefs, updatePrefs);
  document.body.dataset.view = "home";
  let health = { ok: false, gemini: false, wispr: false };
  try {
    health = await api.health();
  } catch {
    el.homeError.textContent = MESSAGES.serverDown;
  }
  // No natural voice on this server (e.g. local docker without Google credentials): browser voice only.
  if (health.tts === false) disableTts();
  recsOn = Boolean(health.youtube || health.web_search);
  if (health.ok) setupFind(health); // server down: the home error already says so
  el.aiBadge.textContent = health.gemini ? "Answers: Gemini" : "Key not set: GEMINI_API_KEY";
  el.aiBadge.dataset.ok = String(Boolean(health.gemini));
  if (isMock) el.aiBadge.textContent += " · mock";
  await Promise.all([
    api.personas().then((list) => { personas = Array.isArray(list) ? list : []; }).catch(() => { personas = []; }),
    api.graph().then((g) => { graph = g && Array.isArray(g.concepts) ? g : null; }).catch(() => { graph = null; }),
  ]);
  const stored = loadPersonaId();
  personaId = personas.some((p) => p.id === stored) ? stored : personas[0]?.id || null;
  renderPersonaControls();
  await loadSamples();
  el.start.disabled = false;
  wisprApi = Boolean(health.wispr);
  // Default is the Wispr Flow app mode, even when the API engine is available.
  await switchMode(chooseMode({ stored: loadVoiceMode(), wisprApi }), { remember: false });
}

boot();
