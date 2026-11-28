// In Wispr Flow app mode the mic button and Space only focus the dictation box (onAppFocus).
// Otherwise push-to-talk: hold the mic button or the Space bar to talk, release to send. A quick tap (or
// Enter on the focused button) starts hands-free listening instead; tap again to send. Escape
// cancels. Background noise never triggers anything because nothing listens until pressed.

const TAP_MS = 350;

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/**
 * @param {object} o
 * @param {HTMLButtonElement} o.button   the mic button
 * @param {() => object} o.getEngine     current SpeechEngine
 * @param {() => object} o.startOptions  {lang, contextTerms, contextText, onInterim}
 * @param {() => void} o.onStart         pressed: pause playback, show "Listening"
 * @param {(r: {text: string, lang: string|null, confidence: number|null}) => void} o.onResult
 * @param {(err: Error, engineName: string) => void} o.onError
 * @param {() => void} o.onTextOnly      pressed while there is no voice engine
 * @param {() => void} o.onAppFocus      pressed in Wispr Flow app mode: focus the dictation box
 * @param {() => void} o.onCancel        Escape while listening
 * @param {() => boolean} [o.isEnabled]  Space only works while this is true (the reader is open)
 */
export function bindPushToTalk({ button, getEngine, startOptions, onStart, onResult, onError, onTextOnly, onAppFocus, onCancel, isEnabled = () => true }) {
  let state = "idle"; // idle | listening | stopping
  let pressedAt = 0;
  let handsFree = false;
  let started = Promise.resolve();
  let startError = null;

  function setUi(listening) {
    button.setAttribute("aria-pressed", String(listening));
    document.body.classList.toggle("is-listening", listening);
    document.body.classList.toggle("is-handsfree", listening && handsFree);
  }

  function press({ toggle = false } = {}) {
    if (state === "stopping") return;
    if (state === "listening") {
      if (handsFree || toggle) release({ force: true });
      return;
    }
    const engine = getEngine();
    // Wispr Flow app mode: nothing to record here; focus the box the app will dictate into.
    // Space reaches this from a keydown whose default was prevented, so no space is typed.
    if (engine.name === "wispr-app") {
      onAppFocus();
      return;
    }
    if (engine.name === "text") {
      onTextOnly();
      return;
    }
    state = "listening";
    pressedAt = performance.now();
    handsFree = toggle;
    startError = null;
    setUi(true);
    onStart();
    started = Promise.resolve()
      .then(() => engine.start(startOptions()))
      .catch((err) => {
        startError = err;
      });
  }

  async function release({ force = false, cancel = false } = {}) {
    if (state !== "listening") return;
    if (!force && !cancel && performance.now() - pressedAt < TAP_MS) {
      handsFree = true;
      setUi(true);
      return;
    }
    state = "stopping";
    handsFree = false;
    setUi(false);
    const engine = getEngine();
    let result;
    try {
      await started;
      if (startError) throw startError;
      result = await engine.stop();
    } catch (err) {
      state = "idle";
      if (cancel) onCancel();
      else onError(err, engine.name);
      return;
    }
    state = "idle";
    // Outside the try: a bug in the result handler must not look like an engine failure.
    if (cancel) onCancel();
    else onResult(result);
  }

  button.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    button.setPointerCapture?.(e.pointerId);
    press();
  });
  button.addEventListener("pointerup", () => release());
  button.addEventListener("pointercancel", () => release());
  button.addEventListener("contextmenu", (e) => e.preventDefault());
  // Keyboard activation (Enter, or a screen reader's click) has detail 0: toggle hands-free.
  // Space on the focused button is handled by the key listeners below, so skip its synthetic click.
  let lastSpaceUp = 0;
  button.addEventListener("click", (e) => {
    if (e.detail === 0 && performance.now() - lastSpaceUp > 500) press({ toggle: true });
  });

  // Wispr Flow app mode: Space means "get ready to dictate" (pause playback, focus the box) only
  // from Read aloud, the mic button, an empty dictation box, or when no button or field has focus.
  // Every other button (Back, Next, choices, Simpler, Continue, Skip, the hint) keeps native Space.
  function appSpace(e) {
    const t = e.target instanceof HTMLElement ? e.target : null;
    if (t && isTypingTarget(t)) {
      const isEmptyBox = (t.id === "ask-input" || t.id === "recheck-input") && !t.value;
      if (!isEmptyBox) return;
    } else if (t) {
      const control = t.closest("button, a, summary, label");
      if (control && control !== button && control.id !== "play-btn") return;
    }
    e.preventDefault();
    if (!e.repeat) onAppFocus();
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state === "listening") {
      release({ cancel: true });
      return;
    }
    if (e.code !== "Space" || !isEnabled()) return;
    if (getEngine().name === "wispr-app") {
      appSpace(e);
      return;
    }
    if (isTypingTarget(e.target)) return;
    const onOtherButton = e.target instanceof HTMLElement && e.target.closest("button, a, summary") && e.target !== button;
    if (onOtherButton) return;
    e.preventDefault();
    if (!e.repeat) press();
  });
  window.addEventListener("keyup", (e) => {
    if (e.code !== "Space" || isTypingTarget(e.target)) return;
    lastSpaceUp = performance.now();
    if (state === "listening") {
      e.preventDefault();
      release();
    }
  });
  window.addEventListener("blur", () => {
    if (state === "listening" && !handsFree) release();
  });

  return {
    isListening: () => state === "listening",
  };
}
