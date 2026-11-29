// Boot: check the server, pick a voice engine, show the home screen, then run a reading session.

import { api, isMock } from "./api.js";
import { isPaste, renderLanguageChoices, renderSamples } from "./home.js";
import { ENGINE_LABELS, MESSAGES } from "./i18n.js";
import { parsePasted } from "./paste.js";
import { syncSheetInert } from "./panel.js";
import { createSession } from "./session.js";
import { createAppEngine, createTextEngine } from "./speech/engine.js";
import { chooseMode, engineFor, offeredModes } from "./speech/pick.js";
import { loadPrefs, loadTheme, loadVoiceMode, savePrefs, saveTheme, saveVoiceMode } from "./store.js";
import { bindPushToTalk } from "./voice.js";

const $ = (id) => document.getElementById(id);
const el = {
  home: $("home"), reader: $("reader"), sampleList: $("sample-list"), pasteBox: $("paste-box"),
  pasteText: $("paste-text"), think: $("think-lang"), explain: $("explain-mode"), start: $("start-btn"),
  homeError: $("home-error"), voiceBadge: $("voice-badge"), aiBadge: $("ai-badge"), status: $("status-line"),
  back: $("back-btn"), title: $("passage-title"), body: $("passage-body"), panel: $("answer-panel"),
  notes: $("notes-list"), stuck: $("stuck-list"), hint: $("hint-slot"), play: $("play-btn"),
  prev: $("prev-btn"), next: $("next-btn"), mic: $("mic-btn"), askForm: $("ask-form"), askInput: $("ask-input"),
  offline: $("offline-banner"), voiceMode: $("voice-mode"), themeBtn: $("theme-btn"),
};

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
  (session.dictationBox() || el.askInput).focus();
}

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

const session = createSession({ el, bindAutoSend, setStatus, focusAsk });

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
  session.handleUtterance({ text: value, lang: null, confidence: null }, { typed: true });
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
      sample = await api.sample(selectedSample);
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
  session.open(sample, prefs);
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
}).observe(dock);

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
  el.aiBadge.textContent = health.gemini ? "Answers: Gemini" : "Key not set: GEMINI_API_KEY";
  el.aiBadge.dataset.ok = String(Boolean(health.gemini));
  if (isMock) el.aiBadge.textContent += " · mock";
  await loadSamples();
  el.start.disabled = false;
  wisprApi = Boolean(health.wispr);
  // Default is the Wispr Flow app mode, even when the API engine is available.
  await switchMode(chooseMode({ stored: loadVoiceMode(), wisprApi }), { remember: false });
}

boot();
