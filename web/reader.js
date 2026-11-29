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

/** Marks only the terms `isMarked(term)` says are gaps (teal underline + dot). */
export function applyMarks(container, isMarked) {
  for (const el of container.querySelectorAll(".hard")) el.classList.toggle("term", Boolean(isMarked(el.dataset.term)));
}

/** The term the open note is about gets a soft accent-wash; null clears it. */
export function setActiveTerm(container, term) {
  const t = term ? term.toLowerCase() : null;
  for (const el of container.querySelectorAll(".hard")) {
    el.classList.toggle("term-active", Boolean(t) && el.dataset.term.toLowerCase() === t);
  }
}

export function renderPassage(container, sample, flat, onSelect) {
  clear(container);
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
            onclick: () => onSelect(s.index),
            onkeydown: (e) => {
              if (e.key === "Enter") onSelect(s.index);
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

export function markNotes(container, notes) {
  container.querySelectorAll(".sentence.has-note").forEach((el) => el.classList.remove("has-note"));
  for (const n of notes) container.querySelector(`.sentence[data-index="${n.sentenceIndex}"]`)?.classList.add("has-note");
}

export function renderNotes(list, notes, onJump) {
  clear(list);
  if (!notes.length) {
    list.append(h("li", { class: "empty" }, "Answers are pinned here, at the sentence you asked about. Tap one to jump back."));
    return;
  }
  for (const n of [...notes].sort((a, b) => a.sentenceIndex - b.sentenceIndex)) {
    list.append(
      h(
        "li",
        {},
        h(
          "button",
          { type: "button", class: "note", onclick: () => onJump(n.sentenceIndex) },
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
