// The SpeechEngine interface every voice-in engine implements (see CONTRACT.md):
//
//   name: "wispr" | "browser" | "text"
//   start({ lang, contextTerms, contextText?, onInterim? }): void | Promise<void>   push-to-talk pressed
//   stop(): Promise<{ text, lang, confidence }>     released; confidence 0..1 or null; "" = nothing heard
//   available(): Promise<boolean>
//
// Failures are thrown as SpeechError with code "mic-blocked" | "network" | "wispr" | "unavailable".
// Audio never goes to the Gloss server; only the recognised text does.

export class SpeechError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * The Wispr Flow desktop app dictates into any focused text box, so this engine records nothing:
 * the mic button and Space just focus the question (or recheck) box, and autosend.js sends the
 * text 1.5 s after it lands. voice.js checks the name and never calls start/stop for it.
 */
export function createAppEngine() {
  return {
    name: "wispr-app",
    start() {},
    async stop() {
      return { text: "", lang: null, confidence: null };
    },
    async available() {
      return true;
    },
  };
}

/** No voice input at all: the reader types. */
export function createTextEngine() {
  return {
    name: "text",
    start() {},
    async stop() {
      return { text: "", lang: null, confidence: null };
    },
    async available() {
      return true;
    },
  };
}
