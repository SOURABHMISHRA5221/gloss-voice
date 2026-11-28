// Plan B: make a text box a first-class dictation target for the Wispr Flow desktop app (or typing).
// When the text stops changing for `delayMs`, call send(text). Usage (v-web, one line):
//   const unbind = bindAutoSend(questionInput, { send: (text) => ask(text) });
// - Empty text and the text just sent are never sent again (clear the box to ask the same again).
// - Waits out IME composition, so Indic keyboards don't send half a word.
// - On an <input>, Enter (without Shift) sends at once and stops the form's own submit.
// - A light poll catches text inserted without an input event and the app clearing the box.
// - A disabled box keeps the text and retries; blur ends a composition whose end event was lost.

export const AUTO_SEND_MS = 1500;
const POLL_MS = 300;

/**
 * @param {HTMLInputElement | HTMLTextAreaElement} el
 * @param {{ send: (text: string) => unknown, delayMs?: number, sendOnEnter?: boolean }} options
 * @returns {() => void} unbind
 */
export function bindAutoSend(el, { send, delayMs = AUTO_SEND_MS, sendOnEnter = true } = {}) {
  if (!el || typeof send !== "function") throw new TypeError("bindAutoSend needs an element and send()");
  let timer = null;
  let composing = false;
  let lastSent = null;
  let lastSeen = el.value;

  const current = () => String(el.value || "").trim();

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const fire = () => {
    cancel();
    const text = current();
    if (!text || text === lastSent || composing) return;
    if (el.disabled) {
      timer = setTimeout(fire, delayMs); // busy (e.g. an answer is loading): try again shortly
      return;
    }
    lastSent = text;
    Promise.resolve()
      .then(() => send(text))
      .catch((err) => {
        lastSent = null; // let the same text be retried
        if (typeof globalThis.reportError === "function") globalThis.reportError(err);
      });
  };

  const changed = () => {
    lastSeen = el.value;
    cancel();
    const text = current();
    if (!text) {
      lastSent = null;
      return;
    }
    if (composing || text === lastSent) return;
    timer = setTimeout(fire, delayMs);
  };

  const onInput = (event) => {
    if (event && event.isComposing) return;
    changed();
  };
  const onCompositionStart = () => {
    composing = true;
    cancel();
  };
  const onCompositionEnd = () => {
    composing = false;
    changed();
  };
  const onKeyDown = (event) => {
    if (!sendOnEnter || el.tagName !== "INPUT") return;
    if (event.key !== "Enter" || event.shiftKey || event.isComposing || composing) return;
    event.preventDefault();
    fire();
  };
  const onBlur = () => {
    if (!composing) return;
    composing = false; // compositionend can be lost when focus leaves mid-word
    changed();
  };

  const listeners = [
    ["input", onInput],
    ["compositionstart", onCompositionStart],
    ["compositionend", onCompositionEnd],
    ["keydown", onKeyDown],
    ["blur", onBlur],
  ];
  listeners.forEach(([type, fn]) => el.addEventListener(type, fn));
  // Catches text set without an input event, and the app clearing the box after a send.
  const poll = setInterval(() => {
    if (el.value !== lastSeen) changed();
  }, POLL_MS);

  return function unbind() {
    cancel();
    clearInterval(poll);
    listeners.forEach(([type, fn]) => el.removeEventListener(type, fn));
  };
}
