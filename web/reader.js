// Renders the passage, the notes list and "where you get stuck". Holds no state of its own.

import { clear, h } from "./dom.js";

/** Flattens a sample into a sentence list with section indexes, for "where you are". */
export function flatten(sample) {
  return sample.sections.flatMap((section, sectionIndex) =>
    section.sentences.map((s, i) => ({
      id: s.id,
      text: s.text,
      sectionIndex,
      isSectionEnd: i === section.sentences.length - 1,
    })),
  ).map((s, index) => ({ ...s, index }));
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Underlines the section's hard terms inside a sentence (purely visual).
function sentenceNodes(text, terms) {
  const usable = terms.filter((t) => t && t.length > 1).sort((a, b) => b.length - a.length);
  if (!usable.length) return [text];
  const re = new RegExp(`(${usable.map(escapeRe).join("|")})`, "giu");
  // Every hard term is wrapped; applyMarks() decides which ones carry the visible mark.
  const canonical = new Map(usable.map((t) => [t.toLowerCase(), t]));
  return text
    .split(re)
    .map((part, i) => (i % 2 === 1 ? h("span", { class: "hard term", dataset: { term: canonical.get(part.toLowerCase()) || part } }, part) : part));
}

/** Marks only the terms `isMarked(term)` says are gaps (teal underline + dot). Marked terms are buttons. */
export function applyMarks(container, isMarked) {
  for (const el of container.querySelectorAll(".hard")) {
    const marked = Boolean(isMarked(el.dataset.term));
    el.classList.toggle("term", marked);
    if (marked) {
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", `Note: ${el.dataset.term}`);
    } else {
      el.removeAttribute("role");
      el.removeAttribute("tabindex");
      el.removeAttribute("aria-label");
    }
  }
}

/** The term the open note is about gets a soft accent-wash; null clears it. */
export function setActiveTerm(container, term) {
  const t = term ? term.toLowerCase() : null;
  for (const el of container.querySelectorAll(".hard")) {
    el.classList.toggle("term-active", Boolean(t) && el.dataset.term.toLowerCase() === t);
  }
}

/**
 * Clicking (or Enter / Space on) a marked term opens its note; the pin after a sentence opens that
 * sentence's note; anywhere else in a sentence moves "where you are" there.
 */
export function renderPassage(container, sample, flat, onSelect, { onTerm = () => {} } = {}) {
  clear(container);
  const route = (e, index) => {
    const term = e.target.closest?.(".hard.term");
    if (term) return onTerm(term.dataset.term, index);
    return onSelect(index);
  };
  sample.sections.forEach((section, sectionIndex) => {
    const block = h("section", { class: "passage-section", dataset: { section: sectionIndex } });
    if (section.heading) block.append(h("h2", { class: "section-heading" }, section.heading));
    const para = h("p", { class: "section-body", lang: sample.language });
    for (const s of flat.filter((x) => x.sectionIndex === sectionIndex)) {
      para.append(
        h(
          "span",
          {
            class: "sentence",
            tabindex: "0",
            role: "button",
            dataset: { index: s.index },
            "aria-label": `Sentence ${s.index + 1}: ${s.text}`,
            onclick: (e) => route(e, s.index),
            onkeydown: (e) => {
              const onControl = e.target.closest?.(".hard.term");
              if (e.key === "Enter" || (e.key === " " && onControl)) {
                e.preventDefault();
                e.stopPropagation(); // Space on a term is a click here, not push-to-talk
                route(e, s.index);
              }
            },
          },
          sentenceNodes(s.text, section.hard_terms || []),
        ),
        " ",
      );
    }
    block.append(para);
    container.append(block);
  });
}

export function markCurrent(container, index, { scroll = true } = {}) {
  container.querySelectorAll(".sentence.current").forEach((el) => {
    el.classList.remove("current");
    el.removeAttribute("aria-current");
  });
  const el = container.querySelector(`.sentence[data-index="${index}"]`);
  if (!el) return;
  el.classList.add("current");
  el.setAttribute("aria-current", "true");
  if (scroll) {
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
  }
}

/** A pin after each sentence that has a note; it is a button that opens the note again. */
export function markNotes(container, notes, onPin = () => {}) {
  container.querySelectorAll(".sentence.has-note").forEach((el) => el.classList.remove("has-note"));
  container.querySelectorAll(".note-pin").forEach((el) => el.remove());
  const bySentence = new Map();
  for (const n of notes) bySentence.set(n.sentenceIndex, [...(bySentence.get(n.sentenceIndex) || []), n.term]);
  for (const [index, terms] of bySentence) {
    const sentence = container.querySelector(`.sentence[data-index="${index}"]`);
    if (!sentence) continue;
    sentence.classList.add("has-note");
    const label = `Open note: ${terms.join(", ")}`;
    // A sibling of the sentence (itself a button), so controls are never nested.
    sentence.after(h("button", { type: "button", class: "note-pin", "aria-label": label, title: label, onclick: () => onPin(index) }));
  }
}

/** One small inline hint chip right after its sentence; `null` removes it. Never covers the text. */
export function renderInlineHint(container, hint) {
  container.querySelectorAll(".hint-chip").forEach((el) => el.remove());
  if (!hint) return;
  const sentence = container.querySelector(`.sentence[data-index="${hint.index}"]`);
  if (!sentence) return;
  const chip = h(
    "span",
    { class: "hint-chip" },
    h("button", { type: "button", class: "hint-chip-yes", lang: hint.lang, onclick: hint.onYes },
      h("span", { class: "hint-spark", "aria-hidden": "true" }, "✦"), hint.text),
    h("button", { type: "button", class: "hint-chip-x", "aria-label": "Dismiss hint", onclick: hint.onDismiss }, "×"),
  );
  sentence.after(" ", chip);
}

export function renderNotes(list, notes, onOpen) {
  clear(list);
  if (!notes.length) {
    list.append(h("li", { class: "empty" }, "Notes are pinned here, at the sentence you asked about. Tap one to open it again."));
    return;
  }
  for (const n of [...notes].sort((a, b) => a.sentenceIndex - b.sentenceIndex)) {
    list.append(
      h(
        "li",
        {},
        h(
          "button",
          { type: "button", class: "note", onclick: () => onOpen(n) },
          h("span", { class: "note-where" }, `Sentence ${n.sentenceIndex + 1}`),
          h("span", { class: "note-term" }, n.term),
          h("span", { class: "note-text" }, n.summary),
        ),
      ),
    );
  }
}

export function renderStuck(list, stuck) {
  clear(list);
  const entries = Object.entries(stuck.topics).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!entries.length) {
    list.append(h("li", { class: "empty" }, "Topics you ask about add up here, across everything you read."));
    return;
  }
  const max = entries[0][1];
  for (const [topic, count] of entries) {
    const bar = h("span", { class: "stuck-bar", "aria-hidden": "true" });
    bar.style.setProperty("--fill", String(count / max));
    list.append(h("li", {}, h("span", { class: "stuck-topic" }, topic), bar, h("span", { class: "stuck-count" }, `${count}×`)));
  }
}
