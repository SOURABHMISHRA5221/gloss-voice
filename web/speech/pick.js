// Chooses the voice engine: Wispr Flow if the server has a key and it starts, else the browser's
// recognition, else typing. web/speech/wispr.js belongs to the v-wispr stream; it is loaded only
// when /api/health says wispr:true, so the app works without it.

import { createBrowserEngine } from "./browser.js";
import { createTextEngine } from "./engine.js";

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

/** @param {{wispr?: boolean}} health  @returns {Promise<{name: string}>} a SpeechEngine */
export async function pickEngine(health) {
  if (health?.wispr) {
    const wispr = await loadWispr();
    if (wispr) return wispr;
  }
  return browserOrText();
}
