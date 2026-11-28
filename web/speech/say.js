// Speech out with the browser's speechSynthesis, matching a voice to the language.
// Text is always on screen too, so a missing voice never hides anything.
// Long text is spoken one sentence at a time: Chrome silently stops utterances after ~15 s.

import { langTag } from "../i18n.js";

const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
const CHROME_CANCEL_GAP_MS = 60;
let voices = [];
let token = 0;
let current = null; // keeps the utterance alive; Chrome can garbage-collect it mid-speech

function loadVoices() {
  voices = synth ? synth.getVoices() : [];
}

if (synth) {
  loadVoices();
  synth.addEventListener?.("voiceschanged", loadVoices);
}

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
  return Boolean(synth);
}

/**
 * False when this device has no voice for the language (e.g. no Telugu voice installed). Before
 * the voice list has loaded we can't tell, so we say true and let the browser try.
 */
export function hasVoice(lang) {
  if (!synth) return false;
  if (!voices.length) loadVoices();
  return !voices.length || findVoice(voices, langTag(lang)) !== null;
}

export function cancel() {
  token += 1;
  current = null;
  synth?.cancel();
}

function chunks(text) {
  const parts = text.match(/[^.!?।॥]+[.!?।॥]*["'”’)]*\s*/g) || [text];
  return parts.map((p) => p.trim()).filter(Boolean);
}

function speakOne(text, tag, rate, myToken) {
  return new Promise((resolve) => {
    if (myToken !== token) return resolve(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = tag;
    const voice = pickVoice(tag);
    try {
      if (voice) u.voice = voice;
    } catch {
      // Not a real SpeechSynthesisVoice: keep the lang tag and let the browser choose.
    }
    u.rate = rate;
    u.onend = () => resolve(myToken === token);
    u.onerror = () => resolve(false);
    current = u;
    synth.speak(u);
  });
}

/**
 * Speak text in a language (hi | hi-Latn | ta | mr | bn | en). Cancels anything already playing.
 * Resolves true when it finished, false when cancelled or unavailable.
 */
export async function speak(text, lang, { rate = 1 } = {}) {
  // No voice for this language: stay silent rather than read it in a wrong-language voice.
  if (!synth || !text || !hasVoice(lang)) return false;
  cancel();
  const myToken = token;
  // Chrome drops a speak() issued in the same tick as cancel().
  await new Promise((resolve) => setTimeout(resolve, CHROME_CANCEL_GAP_MS));
  const tag = langTag(lang);
  for (const part of chunks(text)) {
    const finished = await speakOne(part, tag, rate, myToken);
    if (!finished) return false;
  }
  return myToken === token;
}
