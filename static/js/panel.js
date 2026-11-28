// The answer panel's states: idle, thinking, retry, choices, answer, error, recheck, hint.

import { clear, h } from "./dom.js";

const PART_LABELS = { meaning: "What it means", why_here: "Why it matters here", example: "An example from home" };

function gkTag(part, gk) {
  return gk.includes(part) ? h("span", { class: "gk" }, "general knowledge") : null;
}

export function showIdle(panel, examples) {
  clear(panel).dataset.state = "idle";
  panel.append(
    h("p", { class: "panel-kicker" }, "Ask about anything here"),
    h("p", { class: "idle-text" }, "Hold the mic, or hold Space, and ask the way you talk."),
    h("ul", { class: "examples" }, examples.map((e) => h("li", {}, `“${e}”`))),
  );
}

export function showThinking(panel, text) {
  clear(panel).dataset.state = "thinking";
  panel.append(h("p", { class: "thinking" }, h("span", { class: "dots", "aria-hidden": "true" }), text));
}

export function showMessage(panel, text, { kind = "info", actions = [] } = {}) {
  clear(panel).dataset.state = kind;
  panel.append(h("p", { class: kind === "error" ? "error-text" : "message" }, text));
  if (actions.length) panel.append(h("div", { class: "actions" }, actions));
}

export function showChoices(panel, message, choices, onPick) {
  clear(panel).dataset.state = "choices";
  panel.append(
    h("p", { class: "message" }, message),
    h(
      "div",
      { class: "choice-row" },
      choices.map((c) => h("button", { type: "button", class: "choice", onclick: () => onPick(c) }, c)),
    ),
  );
}

export function showAnswer(panel, answer, { onResume, onSimpler }) {
  clear(panel).dataset.state = "answer";
  const gk = answer.general_knowledge || [];
  panel.append(
    h("p", { class: "panel-kicker" }, answer.simpler ? "Simpler" : "You asked about"),
    h("h2", { class: "answer-term" }, answer.term),
    ...["meaning", "why_here", "example"]
      .filter((part) => answer[part])
      .map((part) =>
        h(
          "div",
          { class: `part part-${part}` },
          h("p", { class: "part-label" }, PART_LABELS[part], gkTag(part, gk)),
          h("p", { class: "part-text", lang: answer.lang }, answer[part]),
        ),
      ),
    h("figure", { class: "quote" }, h("figcaption", {}, "From the text"), h("blockquote", {}, answer.quote)),
    h(
      "div",
      { class: "actions" },
      h("button", { type: "button", class: "primary small", onclick: onResume }, "Got it, continue"),
      h("button", { type: "button", class: "ghost small", onclick: onSimpler }, "Simpler"),
    ),
    h("p", { class: "say-hint" }, "Or hold the mic and say “theek hai” / “got it”, or “aur simple”."),
  );
}

export function showRecheck(panel, { prompt, lang, onSubmit, onSkip, bindAutoSend }) {
  clear(panel).dataset.state = "recheck";
  const input = h("textarea", {
    id: "recheck-input",
    rows: "3",
    maxlength: "1200",
    placeholder: "Hold the mic and say it, or type / dictate here — sends after a pause",
    "aria-label": "What you understood",
  });
  panel.append(
    h("p", { class: "panel-kicker" }, "Quick recheck · no score"),
    h("h2", { class: "recheck-prompt", lang }, prompt),
    input,
    h(
      "div",
      { class: "actions" },
      h("button", { type: "button", class: "primary small", onclick: () => onSubmit(input.value) }, "Send"),
      h("button", { type: "button", class: "ghost small", onclick: onSkip }, "Skip"),
    ),
  );
  bindAutoSend(input, onSubmit);
}

export function showRecheckReply(panel, reply, onContinue) {
  clear(panel).dataset.state = "recheck-reply";
  panel.append(
    h("p", { class: "panel-kicker" }, "What you took away"),
    h("p", { class: "recheck-got", lang: reply.lang }, reply.got),
    reply.quote
      ? h("figure", { class: "quote" }, h("figcaption", {}, "The text also says"), h("blockquote", {}, reply.quote))
      : h("p", { class: "message" }, reply.reply.replace(reply.got, "").trim()),
    h("div", { class: "actions" }, h("button", { type: "button", class: "primary small", onclick: onContinue }, "Continue reading")),
  );
}

export function renderHint(slot, text, { onYes, onDismiss }) {
  clear(slot);
  if (!text) {
    slot.hidden = true;
    return;
  }
  slot.hidden = false;
  slot.append(
    h("button", { type: "button", class: "hint-yes", onclick: onYes }, text),
    h("button", { type: "button", class: "hint-x", "aria-label": "Dismiss hint", onclick: onDismiss }, "×"),
  );
}
