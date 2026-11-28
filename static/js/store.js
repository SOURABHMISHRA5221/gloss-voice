// Notes, "where I get stuck" counts and preferences live only in this browser (localStorage).
// Every access is guarded: private windows or blocked storage must not break the app.

const KEYS = { notes: "gloss.notes.v1", stuck: "gloss.stuck.v1", prefs: "gloss.prefs.v1" };
const MAX_NOTES = 300;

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
  const prefs = read(KEYS.prefs, {});
  return { thinkLang: prefs.thinkLang || "hi", explainMode: prefs.explainMode || "native", sampleId: prefs.sampleId || null };
}

export function savePrefs(prefs) {
  return write(KEYS.prefs, prefs);
}

export function loadNotes(passageId) {
  return read(KEYS.notes, []).filter((n) => n.passageId === passageId);
}

export function addNote(note) {
  const all = read(KEYS.notes, []);
  const others = all.filter(
    (n) => !(n.passageId === note.passageId && n.sentenceIndex === note.sentenceIndex && n.term === note.term),
  );
  write(KEYS.notes, [...others, note].slice(-MAX_NOTES));
  return loadNotes(note.passageId);
}

export function loadStuck() {
  const s = read(KEYS.stuck, {});
  return { topics: s.topics || {}, terms: s.terms || {} };
}

export function bumpStuck(topic, term) {
  const s = loadStuck();
  const next = {
    topics: { ...s.topics, [topic]: (s.topics[topic] || 0) + 1 },
    terms: { ...s.terms, [term]: (s.terms[term] || 0) + 1 },
  };
  return write(KEYS.stuck, next);
}
