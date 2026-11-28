// Renders the passage, notes and "where you get stuck". No state lives here.

import { clear, h } from "./dom.js";

function sentenceNodes(sentence) {
  // Underline hard terms using the offsets the server found.
  const parts = [];
  let cursor = 0;
  for (const t of [...sentence.terms].sort((a, b) => a.start - b.start)) {
    if (t.start < cursor) continue;
    if (t.start > cursor) parts.push(sentence.text.slice(cursor, t.start));
    parts.push(h("span", { class: "term", title: t.term }, sentence.text.slice(t.start, t.end)));
    cursor = t.end;
  }
  parts.push(sentence.text.slice(cursor));
  return parts;
}

export function renderPassage(container, passage, onSelect) {
  clear(container);
  for (const section of passage.sections) {
    const block = h("section", { class: "passage-section", dataset: { section: section.index } });
    if (section.heading) block.append(h("h2", { class: "section-heading" }, section.heading));
    const para = h("p", { class: "section-body", lang: passage.lang });
    for (const s of section.sentences) {
      para.append(
        h(
          "span",
          {
            class: "sentence",
            tabindex: "0",
            role: "button",
            dataset: { index: s.index },
            onclick: () => onSelect(s.index),
            onkeydown: (e) => {
              if (e.key === "Enter") onSelect(s.index);
            },
          },
          sentenceNodes(s),
        ),
        " ",
      );
    }
    block.append(para);
    container.append(block);
  }
}

export function markCurrent(container, index, { scroll = true } = {}) {
  container.querySelectorAll(".sentence.current").forEach((el) => el.classList.remove("current"));
  const el = container.querySelector(`.sentence[data-index="${index}"]`);
  if (!el) return;
  el.classList.add("current");
  el.setAttribute("aria-current", "true");
  if (scroll) el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

export function markNotes(container, notes) {
  container.querySelectorAll(".sentence.has-note").forEach((el) => el.classList.remove("has-note"));
  for (const n of notes) container.querySelector(`.sentence[data-index="${n.sentenceIndex}"]`)?.classList.add("has-note");
}

export function renderNotes(list, notes, onJump) {
  clear(list);
  if (!notes.length) {
    list.append(h("li", { class: "empty" }, "Answers you get are pinned here, at the sentence you asked about."));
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
          h("span", { class: "note-term" }, n.term),
          h("span", { class: "note-text" }, n.summary),
          h("span", { class: "note-where" }, `Sentence ${n.sentenceIndex + 1}`),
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
    list.append(
      h("li", {}, h("span", { class: "stuck-topic" }, topic.replaceAll("-", " ")), bar, h("span", { class: "stuck-count" }, `${count}×`)),
    );
  }
}
