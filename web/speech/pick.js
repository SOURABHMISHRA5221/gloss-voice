// Voice modes (CONTRACT.md, decided 29 Nov):
//   "wispr-app"  default: the Wispr Flow desktop app dictates into the focused box
//   "browser"    toggle: Chrome's speech recognition, push-to-talk (falls back to typing)
//   "wispr"      the Wispr Flow API engine, offered only when /api/health says wispr:true
// web/speech/wispr.js belongs to v-wispr and is loaded only for the "wispr" mode.

import { createBrowserEngine } from "./browser.js";
import { createAppEngine, createTextEngine } from "./engine.js";

export const DEFAULT_MODE = "wispr-app";
const MODES = ["wispr-app", "browser", "wispr"];

/** Modes to offer in the picker. */
export function offeredModes({ wisprApi }) {
  return wisprApi ? MODES : MODES.filter((m) => m !== "wispr");
}

/** The mode to use: the stored choice if it's still offered, else the default. */
export function chooseMode({ stored, wisprApi }) {
  return offeredModes({ wisprApi }).includes(stored) ? stored : DEFAULT_MODE;
}

async function loadWispr() {
  try {
    const mod = await import("./wispr.js");
    const engine = mod.createWisprEngine ? mod.createWisprEngine() : new mod.WisprEngine();
    return (await engine.available()) ? engine : null;
  } catch {
    return null;
  }
}

export async function browserOrText() {
  const browser = createBrowserEngine();
  return (await browser.available()) ? browser : createTextEngine();
}

/** @returns {Promise<{name: string}>} a SpeechEngine for the mode; the API engine falls back to app mode. */
export async function engineFor(mode) {
  if (mode === "browser") return browserOrText();
  if (mode === "wispr") return (await loadWispr()) || createAppEngine();
  return createAppEngine();
}
