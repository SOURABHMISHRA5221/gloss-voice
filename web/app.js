// Boot: check the server, pick a voice engine, show the home screen, then run a reading session.

import { api, isMock } from "./api.js";
import { isPaste, renderLanguageChoices, renderSamples } from "./home.js";
import { ENGINE_LABELS, MESSAGES } from "./i18n.js";
import { parsePasted } from "./paste.js";
import { createSession } from "./session.js";
import { createTextEngine } from "./speech/engine.js";
import { browserOrText, pickEngine } from "./speech/pick.js";
import { loadPrefs, savePrefs } from "./store.js";
import { bindPushToTalk } from "./voice.js";

const $ = (id) => document.getElementById(id);
const el = {
  home: $("home"), reader: $("reader"), sampleList: $("sample-list"), pasteBox: $("paste-box"),
  pasteText: $("paste-text"), think: $("think-lang"), explain: $("explain-mode"), start: $("start-btn"),
  homeError: $("home-error"), voiceBadge: $("voice-badge"), aiBadge: $("ai-badge"), status: $("status-line"),
  back: $("back-btn"), title: $("passage-title"), body: $("passage-body"), panel: $("answer-panel"),
  notes: $("notes-list"), stuck: $("stuck-list"), hint: $("hint-slot"), play: $("play-btn"),
  prev: $("prev-btn"), next: $("next-btn"), mic: $("mic-btn"), askForm: $("ask-form"), askInput: $("ask-input"),
  offline: $("offline-banner"),
};

// Plan B (Wispr Flow desktop dictation): v-wispr's autosend.js sends a box's text 1.5 s after it
// stops changing. Optional, so the app works before that file lands.
const autosend = await import("./speech/autosend.js").catch(() => null);
const bindAutoSend = autosend?.bindAutoSend ?? null;

let prefs = loadPrefs();
let selectedSample = prefs.sampleId;
let engine = createTextEngine();

function setStatus(text = "") {
  el.status.textContent = text;
  el.status.hidden = !text;
}

function setEngine(next) {
  engine = next;
  el.voiceBadge.textContent = ENGINE_LABELS[engine.name] || ENGINE_LABELS.text;
  el.voiceBadge.dataset.engine = engine.name;
  el.mic.setAttribute("aria-disabled", String(engine.name === "text"));
  document.body.classList.toggle("no-voice", engine.name === "text");
}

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
    setEngine(await browserOrText());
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
}

el.start.addEventListener("click", start);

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
  setEngine(await pickEngine(health));
  if (engine.name === "text") setStatus(MESSAGES.noVoice);
}

boot();
