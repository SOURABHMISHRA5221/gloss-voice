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

function pickVoice(tag) {
  const want = tag.toLowerCase();
  const prefix = want.split("-")[0];
  const norm = (v) => v.lang.toLowerCase().replace("_", "-");
  return (
    voices.find((v) => norm(v) === want && /google/i.test(v.name)) ||
    voices.find((v) => norm(v) === want) ||
    voices.find((v) => norm(v).startsWith(prefix)) ||
    null
  );
}

export function canSpeak() {
  return Boolean(synth);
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
    if (voice) u.voice = voice;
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
  if (!synth || !text) return false;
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
