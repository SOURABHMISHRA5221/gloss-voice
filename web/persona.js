// "View as" persona control and "<name>'s map" panel. Text only ever goes in as text nodes.

import { clear, h } from "./dom.js";

let groupSeq = 0;

/** Segmented pill control (a radio group). Renders nothing when there are no personas. */
export function renderPersonaControl(container, personas, selectedId, onPick) {
  // Same personas as last time: only move the selection. Rebuilding would drop keyboard focus
  // mid-arrow (ArrowRight picks the next persona, which re-renders this control).
  const ids = personas.map((p) => p.id).join(",");
  if (ids && container.dataset.personas === ids) {
    for (const input of container.querySelectorAll("input[type=radio]")) input.checked = input.value === selectedId;
    return;
  }
  const hadFocus = container.contains(document.activeElement);
  clear(container);
  container.dataset.personas = ids;
  container.hidden = !personas.length;
  if (!personas.length) return;
  const name = `persona-${(groupSeq += 1)}`;
  container.append(
    h("span", { class: "view-as-label", id: `${name}-label` }, "View as"),
    h(
      "div",
      { class: "segmented", role: "radiogroup", "aria-labelledby": `${name}-label` },
      personas.map((p) =>
        h(
          "label",
          { class: "segment" },
          h("input", {
            type: "radio", name, value: p.id, class: "sr-only-input",
            checked: p.id === selectedId || null,
            onchange: () => onPick(p.id),
          }),
          h("span", { class: "seg-name" }, p.name || p.label),
          p.role ? h("span", { class: "seg-role" }, p.role) : null,
        ),
      ),
    ),
  );
  if (hadFocus) container.querySelector("input:checked")?.focus();
}

const STATE_LABEL = { known: "known", gap: "new to you", moved: "moved this session" };

/** Domain dot clusters: filled = known, hollow = gap, ringed = moved this session. */
export function renderMap(section, { name, domains }) {
  // In the reader the map is a <details> ("Your map", closed by default): fill its body, keep its
  // open/closed state. Anywhere else it is a plain section with a heading.
  const body = section.querySelector(".map-body");
  const target = body || section;
  clear(target);
  section.hidden = !domains.length;
  if (!domains.length) return;
  const moved = domains.reduce((n, d) => n + d.dots.filter((x) => x.state === "moved").length, 0);
  const nameEl = section.querySelector(".map-summary-name");
  if (nameEl) nameEl.textContent = `· ${name}'s map${moved ? ` · ${moved} moved` : ""}`;
  target.append(...[
    body ? null : h("h2", { class: "panel-title" }, `${name}'s map`),
    h(
      "ul",
      { class: "map-grid" },
      domains.map((d) =>
        h(
          "li",
          { class: "map-domain" },
          h(
            "span",
            { class: "map-dots", role: "img", "aria-label": summary(d) },
            d.dots.map((x) => h("i", { class: `dot dot-${x.state}`, title: `${x.label}: ${STATE_LABEL[x.state]}` })),
          ),
          h("span", { class: "map-label" }, d.label),
        ),
      ),
    ),
    h("p", { class: "map-note" }, moved ? `${moved} moved this session` : "Nothing moved yet this session"),
    h(
      "p",
      { class: "map-legend", "aria-hidden": "true" },
      h("span", {}, h("i", { class: "dot dot-known" }), " Known"),
      h("span", {}, h("i", { class: "dot dot-gap" }), " New to you"),
      h("span", {}, h("i", { class: "dot dot-moved" }), " Moved"),
    ),
  ].filter(Boolean));
}

function summary(d) {
  const count = (s) => d.dots.filter((x) => x.state === s).length;
  return `${d.label}: ${count("known")} known, ${count("gap")} new to you, ${count("moved")} moved this session`;
}
