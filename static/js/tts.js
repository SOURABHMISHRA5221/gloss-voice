// Speech out with the browser's speechSynthesis, matching a voice to the language.
// Text is always shown on screen too, so a missing voice never hides an answer.

import { langTag } from "./i18n.js";

const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
let voices = [];
let speakToken = 0;

function loadVoices() {
  voices = synth ? synth.getVoices() : [];
}

if (synth) {
  loadVoices();
  synth.addEventListener?.("voiceschanged", loadVoices);
}

export function pickVoice(code) {
  const tag = langTag(code).toLowerCase();
  const prefix = tag.split("-")[0];
  const norm = (v) => v.lang.toLowerCase().replace("_", "-");
  return (
    voices.find((v) => norm(v) === tag && /google/i.test(v.name)) ||
    voices.find((v) => norm(v) === tag) ||
    voices.find((v) => norm(v).startsWith(prefix)) ||
    null
  );
}

export function hasVoice(code) {
  return Boolean(synth) && (voices.length === 0 || pickVoice(code) !== null);
}

export function cancel() {
  speakToken += 1;
  synth?.cancel();
}

// Resolves true when the text finished, false when cancelled or unavailable.
export function speak(text, code, { rate = 1 } = {}) {
  if (!synth || !text) return Promise.resolve(false);
  cancel();
  const token = speakToken;
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langTag(code);
    const voice = pickVoice(code);
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.onend = () => resolve(token === speakToken);
    utterance.onerror = () => resolve(false);
    // Chrome drops a speak() issued in the same tick as cancel().
    setTimeout(() => {
      if (token === speakToken) synth.speak(utterance);
      else resolve(false);
    }, 60);
  });
}
