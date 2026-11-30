// Speech out. First choice: natural voice from POST /api/tts (Google Cloud TTS, MP3 played through
// one <audio> element). On ANY failure it falls back to the browser's speechSynthesis with a voice
// matching the language. Text is always on screen too, so a missing voice never hides anything.
// One speech at a time: speak() cancels whatever is playing. Pause / resume / stop and the speed
// apply to either backend, and listeners hear "idle" | "speaking" | "paused".

import { langTag } from "../i18n.js";

const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
const hasAudio = typeof Audio !== "undefined";
// ?mock=1 has no server: skip the TTS call so tests keep exercising the browser voice.
const ttsAllowed = hasAudio && typeof location !== "undefined" && !new URLSearchParams(location.search).has("mock");

const CHROME_CANCEL_GAP_MS = 60;
const TTS_MAX_CHARS = 600;
const TTS_CACHE_SIZE = 40;
export const RATES = [0.9, 1, 1.15];
const SKIP = "skip"; // a part the server says has nothing to say (422 nothing_to_say)

let voices = [];
let token = 0;
let rate = 1;
let ttsDown = !ttsAllowed; // after a 503 we stop asking for the rest of the page session
let state = "idle";
let backend = null; // "tts" | "synth" while speaking
let audio = null;
let stopCurrent = null; // resolves the part that is playing as "stopped"
let current = null; // keeps the utterance alive; Chrome can garbage-collect it mid-speech
const listeners = new Set();
const ttsCache = new Map(); // `${lang}|${text}` -> Promise<objectURL | null>

function loadVoices() {
  voices = synth ? synth.getVoices() : [];
}

if (synth) {
  loadVoices();
  synth.addEventListener?.("voiceschanged", loadVoices);
}

function setState(next) {
  if (state === next) return;
  state = next;
  for (const cb of listeners) cb(state);
}

/** Subscribe to "idle" | "speaking" | "paused". Returns an unsubscribe function. */
export function onState(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const speechState = () => state;

/** Best voice for a BCP-47 tag from a voice list, or null. Pure, so it can be tested without a browser. */
export function findVoice(list, tag) {
  const want = tag.toLowerCase();
  const prefix = want.split("-")[0];
  const norm = (v) => String(v.lang || "").toLowerCase().replace("_", "-");
  return (
    list.find((v) => norm(v) === want && /google/i.test(v.name)) ||
    list.find((v) => norm(v) === want) ||
    list.find((v) => norm(v).split("-")[0] === prefix) ||
    null
  );
}

const pickVoice = (tag) => findVoice(voices, tag);

export function canSpeak() {
  return Boolean(synth) || !ttsDown;
}

/** True when the browser has a voice for the language. Before the list loads we can't tell: true. */
export function hasBrowserVoice(lang) {
  if (!synth) return false;
  if (!voices.length) loadVoices();
  return !voices.length || findVoice(voices, langTag(lang)) !== null;
}

/** Can this page produce speech in the language at all (natural voice still possible, or a browser voice)? */
export function hasVoice(lang) {
  return !ttsDown || hasBrowserVoice(lang);
}

/** The server said it has no natural voice (health "tts": false): use the browser voice directly. */
export function disableTts() {
  ttsDown = true;
}

export function setRate(r) {
  rate = RATES.includes(Number(r)) ? Number(r) : 1;
  if (audio) audio.playbackRate = rate;
}

export const getRate = () => rate;

export function cancel() {
  token += 1;
  current = null;
  stopCurrent?.();
  stopCurrent = null;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
  }
  synth?.cancel();
  backend = null;
  setState("idle");
}

export function pause() {
  if (state !== "speaking") return;
  if (backend === "tts") audio?.pause();
  else synth?.pause();
  setState("paused");
}

export function resume() {
  if (state !== "paused") return;
  if (backend === "tts") audio?.play().catch(() => {});
  else synth?.resume();
  setState("speaking");
}

/** Splits text into sentences (also Devanagari danda). */
export function sentences(text) {
  const parts = String(text).match(/[^.!?।॥]+[.!?।॥]*["'”’)]*\s*/g) || [String(text)];
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Groups sentences into parts of at most `max` characters (a lone longer sentence is cut). */
export function ttsParts(text, max = TTS_MAX_CHARS) {
  const out = [];
  let buf = "";
  for (const s of sentences(text)) {
    for (let i = 0; i < s.length; i += max) {
      const piece = s.slice(i, i + max);
      if (buf && buf.length + 1 + piece.length > max) {
        out.push(buf);
        buf = piece;
      } else {
        buf = buf ? `${buf} ${piece}` : piece;
      }
    }
  }
  if (buf) out.push(buf);
  return out;
}

// ---------- natural voice (/api/tts) ----------
async function fetchTts(text, lang) {
  if (ttsDown || !navigator.onLine) return null;
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
    });
    if (res.status === 503) ttsDown = true; // tts_unavailable: no credentials, cap reached or Google error
    if (res.status === 422) {
      const body = await res.json().catch(() => ({}));
      if (body.code === "nothing_to_say") return SKIP; // only punctuation or emoji: nothing to read
    }
    if (!res.ok || !/audio/.test(res.headers.get("Content-Type") || "")) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

/** Starts (or reuses) the TTS request for this text; resolves to an object URL or null. */
function ttsUrl(text, lang) {
  if (ttsDown) return Promise.resolve(null);
  const key = `${lang}|${text}`;
  if (ttsCache.has(key)) {
    const hit = ttsCache.get(key);
    ttsCache.delete(key);
    ttsCache.set(key, hit); // most recent last
    return hit;
  }
  const p = fetchTts(text, lang).then((url) => {
    if (!url) ttsCache.delete(key); // don't cache failures
    return url;
  });
  ttsCache.set(key, p);
  while (ttsCache.size > TTS_CACHE_SIZE) {
    const [oldKey, oldP] = ttsCache.entries().next().value;
    ttsCache.delete(oldKey);
    oldP.then((u) => u && URL.revokeObjectURL(u));
  }
  return p;
}

/** Warms the cache for text likely to be spoken next (the next sentence of the passage). */
export function prefetch(text, lang) {
  if (!text || ttsDown) return;
  for (const part of ttsParts(text)) ttsUrl(part, lang);
}

function playUrl(url, myToken) {
  return new Promise((resolve) => {
    if (myToken !== token) return resolve("stopped");
    audio = audio || new Audio();
    audio.preload = "auto";
    audio.src = url;
    audio.playbackRate = rate;
    const done = (result) => {
      audio.onended = null;
      audio.onerror = null;
      if (stopCurrent === stop) stopCurrent = null;
      resolve(result);
    };
    const stop = () => done("stopped");
    stopCurrent = stop;
    audio.onended = () => done(myToken === token ? "done" : "stopped");
    audio.onerror = () => done("failed");
    audio.play().catch(() => done("failed")); // e.g. autoplay blocked: fall back to the browser voice
  });
}

// ---------- browser voice (speechSynthesis) ----------
function speakOne(text, tag, myToken) {
  return new Promise((resolve) => {
    if (myToken !== token) return resolve("stopped");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = tag;
    const voice = pickVoice(tag);
    try {
      if (voice) u.voice = voice;
    } catch {
      // Not a real SpeechSynthesisVoice: keep the lang tag and let the browser choose.
    }
    u.rate = rate;
    const stop = () => resolve("stopped");
    stopCurrent = stop;
    u.onend = () => resolve(myToken === token ? "done" : "stopped");
    u.onerror = () => resolve("stopped");
    current = u;
    synth.speak(u);
  });
}

async function speakBrowser(text, lang, myToken) {
  // No voice for this language: stay silent rather than read it in a wrong-language voice.
  if (!synth || !hasBrowserVoice(lang)) return "novoice";
  backend = "synth";
  // Chrome drops a speak() issued in the same tick as cancel().
  await new Promise((resolve) => setTimeout(resolve, CHROME_CANCEL_GAP_MS));
  const tag = langTag(lang);
  for (const part of sentences(text)) {
    const result = await speakOne(part, tag, myToken);
    if (result !== "done") return "stopped";
  }
  return myToken === token ? "done" : "stopped";
}

/**
 * Speak text in a language (hi | hi-Latn | ta | te | mr | bn | en | mix). Cancels anything playing.
 * Resolves "done" when it finished, "stopped" when cancelled, "novoice" when nothing can speak it.
 */
export async function speak(text, lang) {
  if (!text) return "stopped";
  cancel();
  const myToken = token;
  setState("speaking");
  const finish = (result) => {
    if (myToken === token) {
      backend = null;
      setState("idle");
    }
    return result;
  };
  const parts = ttsParts(text);
  let i = 0;
  if (!ttsDown) {
    backend = "tts";
    parts.forEach((p) => ttsUrl(p, lang)); // request every part at once; they play in order
    for (; i < parts.length; i += 1) {
      const url = await ttsUrl(parts[i], lang);
      if (myToken !== token) return "stopped";
      if (url === SKIP) continue;
      if (!url) break; // fall back for the rest
      const result = await playUrl(url, myToken);
      if (result === "stopped") return finish("stopped");
      if (result === "failed") break;
    }
    if (i === parts.length) return finish("done");
  }
  return finish(await speakBrowser(parts.slice(i).join(" "), lang, myToken));
}
