// Notes, "where I get stuck" counts and preferences live only in this browser (localStorage).
// Every access is guarded: private windows or blocked storage must not break the app.

const KEYS = {
  notes: "gloss.notes.v1", stuck: "gloss.stuck.v1", prefs: "gloss.prefs.v1", voice: "gloss.voice.v1",
  theme: "gloss.theme.v1", // read early by theme-init.js too
  persona: "gloss.persona.v1",
  marks: "gloss.marks.v1",
  audio: "gloss.audio.v1",
};

const RATES = [0.9, 1, 1.15];

/** Read-aloud settings: answers spoken automatically (default on) and the speed (0.9 | 1 | 1.15). */
export function loadAudio() {
  const a = read(KEYS.audio, {}) || {};
  return { readAnswers: a.readAnswers !== false, rate: RATES.includes(a.rate) ? a.rate : 1 };
}

export function saveAudio(patch) {
  return write(KEYS.audio, { ...loadAudio(), ...patch });
}

/** The "View as" persona chosen in this browser, or null. */
export function loadPersonaId() {
  const id = read(KEYS.persona, null);
  return typeof id === "string" ? id : null;
}

export function savePersonaId(id) {
  return write(KEYS.persona, id);
}

/** Per-persona "Knew this" / "This is new" choices: { conceptId: "known" | "new" }. */
export function loadMarks(personaId) {
  const all = read(KEYS.marks, {});
  return (all && typeof all === "object" && all[personaId]) || {};
}

export function saveMark(personaId, conceptId, value) {
  const all = read(KEYS.marks, {}) || {};
  const mine = { ...(all[personaId] || {}), [conceptId]: value };
  write(KEYS.marks, { ...all, [personaId]: mine });
  return mine;
}
const MAX_NOTES = 200;
// The parts of an answer a note keeps, so the full card can open again later.
const NOTE_FIELDS = ["status", "term", "english_term", "meaning", "why_here", "example", "quoted_sentence",
  "general_knowledge", "general_knowledge_parts", "speak", "topic", "frame", "concept"];

function compactAnswer(answer) {
  if (!answer || typeof answer !== "object") return null;
  return Object.fromEntries(NOTE_FIELDS.filter((k) => answer[k] !== undefined && answer[k] !== null).map((k) => [k, answer[k]]));
}
const SUMMARY_CHARS = 160;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the session still works, it just won't persist.
  }
  return value;
}

export function loadPrefs() {
  const p = read(KEYS.prefs, {});
  return { thinkLang: p.thinkLang || "hi", explainMode: p.explainMode || "native", sampleId: p.sampleId || null };
}

export function savePrefs(prefs) {
  return write(KEYS.prefs, prefs);
}

/** "dark" only if the reader chose it with the toggle; otherwise "light". */
export function loadTheme() {
  return read(KEYS.theme, "light") === "dark" ? "dark" : "light";
}

export function saveTheme(theme) {
  return write(KEYS.theme, theme === "dark" ? "dark" : "light");
}

/** The reader's voice mode choice in this browser ("wispr-app" | "browser" | "wispr"), or null. */
export function loadVoiceMode() {
  return read(KEYS.voice, null);
}

export function saveVoiceMode(mode) {
  return write(KEYS.voice, mode);
}

export function loadNotes(passageId) {
  return read(KEYS.notes, []).filter((n) => n.passageId === passageId);
}

function summarize(text) {
  const t = text || "";
  return t.length > SUMMARY_CHARS ? `${t.slice(0, SUMMARY_CHARS - 1)}…` : t;
}

export function addNote({ passageId, sentenceIndex, sentenceId, term, meaning, answer = null }) {
  const note = { passageId, sentenceIndex, sentenceId, term, summary: summarize(meaning), answer: compactAnswer(answer), at: Date.now() };
  const others = read(KEYS.notes, []).filter(
    (n) => !(n.passageId === passageId && n.sentenceIndex === sentenceIndex && n.term === term),
  );
  write(KEYS.notes, [...others, note].slice(-MAX_NOTES));
  return loadNotes(passageId);
}

// Shape: { topics: {topic: count}, terms: {term: {count, topic}} }
export function loadStuck() {
  const s = read(KEYS.stuck, {});
  return { topics: s.topics || {}, terms: s.terms || {} };
}

export function bumpStuck(topic, term) {
  const s = loadStuck();
  const key = (term || "").toLowerCase().trim();
  const t = (topic || term || "other").trim();
  const prev = s.terms[key] || { count: 0, topic: t };
  return write(KEYS.stuck, {
    topics: { ...s.topics, [t]: (s.topics[t] || 0) + 1 },
    terms: key ? { ...s.terms, [key]: { count: prev.count + 1, topic: t } } : s.terms,
  });
}

export function topStuckTopics(stuck, n = 5) {
  return Object.entries(stuck.topics)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([topic]) => topic);
}

export function stuckTerms(stuck) {
  return Object.keys(stuck.terms);
}
