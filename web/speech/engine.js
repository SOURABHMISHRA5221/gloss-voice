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

/** No voice input at all: the reader types (or dictates with the Wispr Flow desktop app). */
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
