// Fallback voice engine: the browser's Web Speech API (Chrome). One language per session, taken
// from the reader's "I think in" choice; it can't follow mid-sentence switches the way Wispr does.

import { baseLang, langTag } from "../i18n.js";
import { SpeechError } from "./engine.js";

const STOP_TIMEOUT_MS = 4000;

export function createBrowserEngine() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let session = null;

  function begin({ lang, onInterim }) {
    const s = { finals: [], confidences: [], interim: "", error: null, ended: false, waiters: [], lang: baseLang(lang) };
    const rec = new SR();
    rec.lang = langTag(lang);
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          s.finals.push(result[0].transcript);
          if (result[0].confidence > 0) s.confidences.push(result[0].confidence);
        } else {
          interim += result[0].transcript;
        }
      }
      s.interim = interim;
      onInterim?.(`${s.finals.join(" ")} ${interim}`.trim());
    };
    rec.onerror = (event) => {
      s.error = event.error;
    };
    rec.onend = () => {
      s.ended = true;
      s.waiters.forEach((resolve) => resolve());
    };
    s.rec = rec;
    try {
      rec.start();
    } catch {
      s.error = "start-failed";
      s.ended = true;
    }
    return s;
  }

  async function finish(s) {
    if (!s.ended) {
      await new Promise((resolve) => {
        s.waiters.push(resolve);
        // A recogniser that never ends must not keep the mic live or block the next press.
        setTimeout(() => {
          try {
            s.rec.abort();
          } catch {
            // already ended
          }
          resolve();
        }, STOP_TIMEOUT_MS);
        try {
          s.rec.stop();
        } catch {
          resolve();
        }
      });
    }
    if (s.error === "not-allowed" || s.error === "service-not-allowed") {
      throw new SpeechError("mic-blocked", "Microphone blocked");
    }
    if (s.error === "audio-capture") throw new SpeechError("unavailable", "No microphone found");
    if (s.error === "network") throw new SpeechError("network", "Speech service unreachable");
    if (s.error === "start-failed") throw new SpeechError("unavailable", "Speech recognition could not start");
    const text = (s.finals.join(" ") || s.interim).trim();
    const confidence = s.confidences.length ? s.confidences.reduce((a, b) => a + b, 0) / s.confidences.length : null;
    return { text, lang: s.lang, confidence };
  }

  return {
    name: "browser",
    async available() {
      return Boolean(SR);
    },
    start(options) {
      if (session && !session.ended) {
        try {
          session.rec.abort();
        } catch {
          // already stopped
        }
      }
      session = begin(options);
    },
    async stop() {
      if (!session) return { text: "", lang: null, confidence: null };
      const s = session;
      session = null;
      return finish(s);
    },
  };
}
