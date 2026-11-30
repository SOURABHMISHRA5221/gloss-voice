// The answer panel's states: idle, listening, thinking, message, key not set, choices, answer,
// recheck, recheck reply; plus the one-per-section hint chip. Text always goes in as text nodes.

import { clear, h } from "./dom.js";

// Replaces the panel's content. Empty slots (null/false) are dropped: native append() would
// otherwise print them as the text "null".
function setState(panel, state, ...children) {
  clear(panel).dataset.state = state;
  document.body.classList.toggle("sheet-open", state !== "idle");
  syncSheetInert();
  panel.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  // A new card (e.g. a reopened note on the phone sheet) starts at its heading. Only after the sheet
  // class is on: before that the panel isn't a scroll container and Chrome restores the old offset.
  panel.scrollTop = 0;
  return panel;
}

const NARROW = typeof matchMedia === "function" ? matchMedia("(max-width: 959px)") : null;

/**
 * Below 960px the open answer is a sheet over the passage and notes. While it's open, the content
 * it covers is inert, so Tab can't land on something hidden under it (the dock stays usable).
 */
export function syncSheetInert() {
  if (typeof document === "undefined") return;
  const covered = document.body.classList.contains("sheet-open") && document.body.dataset.view === "reader" && Boolean(NARROW?.matches);
  for (const el of document.querySelectorAll(".passage, .side > .panel:not(.answer-panel)")) el.inert = covered;
}
NARROW?.addEventListener?.("change", syncSheetInert);

function actions(...buttons) {
  return h("div", { class: "actions" }, buttons.filter(Boolean));
}

function button(label, onclick, kind = "ghost") {
  return h("button", { type: "button", class: `btn ${kind}`, onclick }, label);
}

export function showIdle(panel) {
  const appMode = document.body.classList.contains("voice-app");
  setState(panel, "idle",
    h("p", { class: "panel-kicker idle-kicker" }, margo("idle", { size: 32 }), "Stuck on something?"),
    h(
      "p",
      { class: "idle-text" },
      appMode
        ? "Press the mic (or Space), hold your Wispr Flow key and ask the way you talk."
        : "Hold the mic (or Space) and ask the way you talk.",
    ),
    h("ul", { class: "examples", "aria-label": "Things you can say" }, [
      h("li", { lang: "hi-Latn" }, "“ruko, ye repo rate kya hai?”"),
      h("li", { lang: "ta" }, "“இது என்ன, expense ratio?”"),
      h("li", {}, "“Wait, what does this mean?”"),
    ]),
  );
}

export function showListening(panel, interim = "") {
  setState(panel, "listening", 
    h("p", { class: "panel-kicker" }, "Listening"),
    h("p", { class: "live-text" }, h("span", { class: "wave", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i")), interim || "Go ahead, I'm listening…"),
  );
}

export function updateListening(panel, interim) {
  const el = panel.querySelector(".live-text");
  if (el && interim) el.lastChild.textContent = interim;
}

export function showThinking(panel, heard, { label = "You asked", dictated = false } = {}) {
  setState(panel, "thinking",
    heard
      ? h("p", { class: "heard" },
          h("span", { class: "heard-label" }, label, dictated ? h("span", { class: "dictated-tag is-inline" }, "Typed by Wispr Flow") : null),
          h("span", {}, `“${heard}”`))
      : null,
    h("p", { class: "thinking" }, margo("think", { size: 44 }), h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), "Thinking…"),
  );
}

export function showMessage(panel, text, { kind = "info", lang, buttons = [] } = {}) {
  setState(panel, kind, h("p", { class: kind === "error" ? "error-text" : "message", lang }, text), actions(...buttons));
}

export function showKeyNotSet(panel, keyName, onBack) {
  setState(panel, "error", 
    h("p", { class: "panel-kicker" }, "Answers are off"),
    h("p", { class: "key-missing" }, `Key not set: ${keyName}`),
    h("p", { class: "message" }, "Reading, voice and notes still work. Add the key to .env and restart; the README shows how to get a free key from Google AI Studio."),
    actions(button("Back to reading", onBack)),
  );
}

export function showChoices(panel, { prompt, lang, heard, choices, onPick, onCancel }) {
  setState(panel, "choices", 
    heard ? h("p", { class: "heard" }, h("span", { class: "heard-label" }, "You asked"), h("span", {}, `“${heard}”`)) : null,
    h("p", { class: "choose-prompt", lang }, prompt),
    h("div", { class: "choice-row", role: "group", "aria-label": prompt }, choices.map((c) => button(c, () => onPick(c), "choice"))),
    actions(button("None of these", onCancel)),
  );
}

const ANSWER_PARTS = ["meaning", "why_here", "example"];

/** Which parts are NOT from the content. Older backends only send the bool: then just the example. */
export function generalKnowledgeParts(answer) {
  if (Array.isArray(answer.general_knowledge_parts)) {
    return answer.general_knowledge_parts.filter((p) => ANSWER_PARTS.includes(p));
  }
  return answer.general_knowledge ? ["example"] : [];
}

function part(label, text, cls, lang, isGeneral) {
  if (!text) return null;
  return h(
    "div",
    { class: `part ${cls}` },
    h("p", { class: "part-label" }, label, isGeneral ? h("span", { class: "gk" }, "General knowledge · not from the text") : null),
    h("p", { class: "part-text", lang }, text),
  );
}

/** Margo, the Gloss mascot, in a mood: idle | think | happy (brand files, never redrawn). */
export function margo(mood, { hero = false, size = 40 } = {}) {
  const file = hero ? `margo-hero-${mood}.svg` : `margo-${mood}.svg`;
  return h("img", { class: `margo margo-${mood}${hero ? " margo-hero" : ""}`, src: `/brand/${file}`, alt: "", width: String(size), height: String(size) });
}

function familiarity(isGap) {
  return h(
    "p",
    { class: "note-familiarity" },
    h("span", { class: `dashes${isGap ? "" : " dashes-known"}`, "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"), h("i")),
    isGap ? "New to you, so this note starts from zero" : "You may know this, so here's a quick refresher",
  );
}

/** "Knew this" / "This is new"; the accessible name carries the term ("Knew this: repo rate"). */
function markButton(label, term, active, onclick) {
  const name = term ? `${label}: ${term}` : label;
  return h("button", { type: "button", class: "note-mark", "aria-label": name, "aria-pressed": String(Boolean(active)), onclick }, label);
}

/**
 * The answer as BRAND.md's note card. `note` carries the persona view:
 * {domain, isGap, frame, canMark, mark: "known"|"new"|null, onKnew, onNew}.
 */
const SPEEDS = [0.9, 1, 1.15];
let audioGroupSeq = 0;

/**
 * Read-aloud controls for a card: Listen / Pause / Resume / Stop (shown by the speech state),
 * speed, and the remembered "Read answers aloud" switch. `audio` =
 * {speech, readAnswers, rate, onListen, onPause, onResume, onStop, onAuto(bool), onRate(n)}.
 */
function audioBar(audio) {
  if (!audio) return null;
  const name = `speed-${(audioGroupSeq += 1)}`;
  return h(
    "div",
    { class: "audio-bar", dataset: { speech: audio.speech || "idle" }, role: "group", "aria-label": "Read aloud" },
    h(
      "div",
      { class: "ab-transport" },
      button("Listen", audio.onListen, "ab ab-listen"),
      button("Pause", audio.onPause, "ab ab-pause"),
      button("Resume", audio.onResume, "ab ab-resume"),
      button("Stop", audio.onStop, "ab ab-stop"),
    ),
    h(
      "div",
      { class: "ab-speed", role: "radiogroup", "aria-label": "Speed" },
      SPEEDS.map((r) =>
        h(
          "label",
          { class: "ab-rate" },
          h("input", { type: "radio", name, value: String(r), class: "sr-only-input", checked: r === audio.rate || null, onchange: () => audio.onRate(r) }),
          h("span", {}, `${r}×`),
        ),
      ),
    ),
    h(
      "label",
      { class: "ab-auto" },
      h("input", { type: "checkbox", role: "switch", checked: audio.readAnswers || null, onchange: (e) => audio.onAuto(e.target.checked) }),
      h("span", {}, "Read answers aloud"),
    ),
  );
}

/** Shows the right read-aloud buttons for "idle" | "speaking" | "paused" without re-rendering the card. */
export function updateAudioBar(panel, speech) {
  const bar = panel.querySelector(".audio-bar");
  if (!bar || bar.dataset.speech === speech) return;
  const hadFocus = bar.contains(document.activeElement) && document.activeElement.classList.contains("ab");
  bar.dataset.speech = speech;
  // Keep keyboard focus on the bar when the button under it hides (Pause -> Resume).
  if (hadFocus) {
    const next = { idle: ".ab-listen", speaking: ".ab-pause", paused: ".ab-resume" }[speech];
    bar.querySelector(next)?.focus();
  }
}

export function showAnswer(panel, answer, { lang, contentLang, simpler, sayHint, onResume, onSimpler, audio, revisit = false, note = {} }) {
  const english = answer.english_term && answer.english_term.toLowerCase() !== (answer.term || "").toLowerCase() ? answer.english_term : null;
  const general = generalKnowledgeParts(answer);
  const frame = answer.frame || note.frame || null;
  const kicker = simpler ? "Said more simply" : revisit ? "Your saved note" : null;
  setState(panel, "answer",
    margo("happy", { hero: true, size: 56 }),
    h(
      "header",
      { class: "answer-head" },
      h("p", { class: "note-domain" }, note.domain || (answer.topic ? capitalize(answer.topic) : "Your note")),
      kicker ? h("p", { class: "panel-kicker" }, kicker) : null,
      h("h2", { class: "answer-term", lang }, answer.term || answer.english_term || "Answer", english ? h("span", { class: "english-term", lang: "en" }, english) : null),
      familiarity(note.isGap !== false),
    ),
    audioBar(audio),
    h(
      "div",
      { class: "note-background" },
      h(
        "div",
        { class: "note-bg-head" },
        h("span", { class: "note-bg-label" }, "Background"),
        frame ? h("span", { class: "analogy-pill" }, `Analogy · ${frame}`) : null,
      ),
      part("What it means", answer.meaning, "part-meaning", lang, general.includes("meaning")),
      part(frame ? "In your world" : "An example from home", answer.example, "part-example", lang, general.includes("example")),
    ),
    part("What the speaker is saying", answer.why_here, "part-why note-speaker", lang, general.includes("why_here")),
    answer.quoted_sentence
      ? h("figure", { class: "quote" }, h("figcaption", {}, "From the text"), h("blockquote", { lang: contentLang }, answer.quoted_sentence))
      : null,
    actions(button(revisit ? "Back to reading" : "Got it, continue", onResume, "primary"), onSimpler ? button("Simpler", onSimpler) : null),
    h("section", { class: "learn-more rec-slot", hidden: true }), // filled by session (Learn more)
    h(
      "footer",
      { class: "note-foot" },
      note.canMark
        ? h(
            "span",
            { class: "note-marks", role: "group", "aria-label": "Is this new to you?" },
            markButton("Knew this", answer.term || answer.english_term, note.mark === "known", note.onKnew),
            markButton("This is new", answer.term || answer.english_term, note.mark === "new", note.onNew),
          )
        : null,
      h("span", { class: "note-disclaimer" }, "Explanation — not the speaker's words"),
    ),
    h("p", { class: "say-hint", lang }, sayHint),
  );
}

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Updates the Knew this / This is new buttons in place after a choice. */
export function setNoteMark(panel, mark) {
  const [knew, isNew] = panel.querySelectorAll(".note-mark");
  if (knew) knew.setAttribute("aria-pressed", String(mark === "known"));
  if (isNew) isNew.setAttribute("aria-pressed", String(mark === "new"));
  // Keep the "New to you…" line in step with the choice.
  panel.querySelector(".note-familiarity")?.replaceWith(familiarity(mark !== "known"));
}

export function showRecheck(panel, { prompt, lang, onSubmit, onSkip }) {
  const input = h("textarea", {
    id: "recheck-input",
    rows: "3",
    maxlength: "1500",
    placeholder: document.body.classList.contains("voice-app")
      ? "Hold your Wispr Flow key and say what you understood"
      : "Hold the mic and say it, or type / dictate here",
    "aria-label": "What you understood",
  });
  const form = h(
    "form",
    {
      class: "recheck-form",
      onsubmit: (e) => {
        e.preventDefault();
        onSubmit(input.value);
      },
    },
    input,
    actions(h("button", { type: "submit", class: "btn primary" }, "Send"), button("Skip", onSkip)),
  );
  setState(panel, "recheck",
    h("p", { class: "panel-kicker" }, "Quick recheck · no score"),
    h("h2", { class: "recheck-prompt", lang }, prompt),
    h("p", { class: "recheck-live live-text", hidden: true }),
    form,
  );
  return input;
}

/** Small note under whatever the panel shows, e.g. "No Telugu voice on this device". Never twice. */
export function noteNoVoice(panel, text) {
  if (panel.querySelector(".no-voice-note")) return;
  // Near the top, so it shows without scrolling the card on a phone.
  const note = h("p", { class: "no-voice-note", role: "note" }, text);
  const head = panel.querySelector(".answer-head, .recheck-prompt, .choose-prompt");
  if (head) head.after(note);
  else panel.prepend(note);
}

/** Live transcript while the reader holds the mic during a recheck (kept out of the typing box). */
export function updateRecheckLive(panel, text) {
  const live = panel.querySelector(".recheck-live");
  if (!live || !text) return;
  live.hidden = false;
  live.textContent = `“${text}”`;
}

export function showRecheckReply(panel, reply, { lang, contentLang, onContinue, audio }) {
  const caught = reply.caught || [];
  const also = reply.also_says || [];
  const differently = reply.differently || [];
  setState(panel, "recheck-reply", 
    h("p", { class: "panel-kicker" }, "What you took away"),
    caught.length
      ? h("div", { class: "part part-caught" }, h("p", { class: "part-label" }, "You got"), h("ul", { lang }, caught.map((c) => h("li", {}, c))))
      : null,
    ...also.map((a) =>
      h(
        "figure",
        { class: "quote" },
        h("figcaption", {}, "The text also says"),
        h("p", { class: "also-point", lang }, a.point),
        a.quote ? h("blockquote", { lang: contentLang }, a.quote) : null,
      ),
    ),
    differently.length
      ? h("div", { class: "part part-diff" }, h("p", { class: "part-label" }, "You put it a little differently"), h("ul", { lang }, differently.map((d) => h("li", {}, d))))
      : null,
    !caught.length && !also.length && reply.speak ? h("p", { class: "message", lang }, reply.speak) : null,
    audioBar(audio),
    h("section", { class: "next-inline rec-slot", hidden: true }), // filled by session (What's next)
    actions(button("Continue reading", onContinue, "primary")),
  );
}

export function renderHint(slot, { text, lang, onYes, onDismiss } = {}) {
  clear(slot);
  slot.hidden = !text;
  if (!text) return;
  slot.append(
    h("button", { type: "button", class: "hint-yes", lang, onclick: onYes }, h("span", { class: "hint-spark", "aria-hidden": "true" }, "✦"), text),
    h("button", { type: "button", class: "hint-x", "aria-label": "Dismiss hint", onclick: onDismiss }, "×"),
  );
}
