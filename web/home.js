// Home: pick a sample or paste text, then say which language you think in and how to explain.

import { clear, h } from "./dom.js";
import { EXPLAIN_MODES, THINK_LANGS } from "./i18n.js";

const LANG_NAMES = { hi: "Hindi", en: "English", ta: "Tamil", te: "Telugu", mr: "Marathi", bn: "Bengali" };
const KIND_NAMES = { lecture: "Lecture", article: "Article" };
const PASTE_ID = "__paste__";

function radio(name, value, checked, onchange) {
  return h("input", { type: "radio", name, value, checked: checked || null, class: "sr-only-input", onchange });
}

export function renderSamples(container, samples, selectedId, onSelect) {
  clear(container);
  const options = [...samples, { id: PASTE_ID, title: "Paste your own text", language: null, kind: "yours" }];
  const chosen = options.some((o) => o.id === selectedId) ? selectedId : options[0].id;
  for (const s of options) {
    const isPasteCard = s.id === PASTE_ID;
    const meta = isPasteCard ? "Your article, exam notes or a lecture transcript, in any language" : `${LANG_NAMES[s.language] || s.language} · ${KIND_NAMES[s.kind] || s.kind}`;
    container.append(
      h(
        "label",
        { class: `sample-card${isPasteCard ? " is-paste" : ""}` },
        radio("sample", s.id, s.id === chosen, () => onSelect(s.id)),
        isPasteCard ? h("span", { class: "paste-icon", "aria-hidden": "true" }, "+") : null,
        h("span", { class: "sample-title", lang: s.language || undefined }, s.title),
        h("span", { class: "sample-meta" }, meta),
      ),
    );
  }
  return chosen;
}

export function renderChips(container, name, options, selected, onSelect) {
  clear(container);
  for (const o of options) {
    container.append(
      h(
        "label",
        { class: "chip" },
        radio(name, o.code, o.code === selected, () => onSelect(o.code)),
        h("span", { lang: o.code.length === 2 ? o.code : undefined }, o.label),
        o.name ? h("span", { class: "chip-sub" }, o.name) : null,
      ),
    );
  }
}

export function renderLanguageChoices(el, prefs, onChange) {
  renderChips(el.think, "think", THINK_LANGS, prefs.thinkLang, (code) => onChange({ thinkLang: code }));
  renderChips(el.explain, "explain", EXPLAIN_MODES, prefs.explainMode, (code) => onChange({ explainMode: code }));
}

export const isPaste = (id) => id === PASTE_ID;
