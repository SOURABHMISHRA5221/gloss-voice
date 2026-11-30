// "What's next", "Learn more" and "Find something to learn": cards for videos, articles and
// podcasts suggested by YouTube and web search (v-core's /api/next, /api/learn-more, /api/search).
// Labelled honestly ("Suggested from YouTube / from the web"); links open in a new tab. Text always
// goes in as text nodes, and only https links are ever rendered.

import { clear, h } from "./dom.js";

const TYPE_LABEL = { video: "Video", article: "Article", podcast: "Podcast" };
const LANG_LABEL = { hi: "Hindi", ta: "Tamil", te: "Telugu", mr: "Marathi", bn: "Bengali", en: "English" };
const PROVIDER_LABEL = { youtube: "Suggested from YouTube", web: "Suggested from the web" };

const ICON_PATHS = {
  video: "M8 5.5v13l11-6.5-11-6.5Z",
  article: "M6 3h9l4 4v14H6V3Zm9 0v4h4M9 11h7M9 14.5h7M9 18h5",
  podcast: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-6 8a6 6 0 0 0 12 0M12 17v4M9 21h6",
};

/** "12 min", "45 s" or "1 h 5 min"; null when unknown. */
export function formatDuration(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return null;
  if (s < 60) return `${Math.round(s)} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

/** Only well-formed https links with a known type are shown. */
export function usableItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter((it) => {
    if (!it || typeof it.title !== "string" || !it.title.trim() || !TYPE_LABEL[it.type]) return false;
    try {
      return new URL(it.url).protocol === "https:";
    } catch {
      return false;
    }
  });
}

/** The "covers" line: "Explains repo rate" / "Explains repo rate and inflation". */
export function coversLine(covers) {
  const list = (Array.isArray(covers) ? covers : []).filter((c) => typeof c === "string" && c.trim());
  if (!list.length) return null;
  const named = list.length > 2 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list.join(" and ");
  return `Explains ${named}`;
}

function typeIcon(type) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "rec-icon-svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICON_PATHS[type]);
  if (type === "video") path.setAttribute("fill", "currentColor");
  else {
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.8");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
  }
  svg.append(path);
  return h("span", { class: `rec-icon rec-icon-${type}` }, svg);
}

/** One suggestion as a link card. `compact` drops the covers and readiness lines. */
export function recCard(item, { compact = false } = {}) {
  const meta = [TYPE_LABEL[item.type], item.source, formatDuration(item.duration_s), LANG_LABEL[item.lang]].filter(Boolean);
  const covers = compact ? null : coversLine(item.covers);
  const ready = item.readiness && typeof item.readiness.text === "string" ? item.readiness : null;
  return h(
    "li",
    { class: `rec${compact ? " is-compact" : ""}` },
    h(
      "a",
      { class: "rec-link", href: item.url, target: "_blank", rel: "noopener noreferrer" },
      typeIcon(item.type),
      h(
        "span",
        { class: "rec-body" },
        h("span", { class: "rec-title" }, item.title, h("span", { class: "sr-only" }, " (opens in a new tab)")),
        h("span", { class: "rec-meta" }, meta.join(" · ")),
        covers ? h("span", { class: "rec-covers" }, covers) : null,
        !compact && ready ? h("span", { class: `rec-ready${ready.ready ? "" : " is-stretch"}` }, ready.text) : null,
      ),
    ),
  );
}

function providerNote(items) {
  const providers = [...new Set(items.map((it) => it.provider).filter((p) => PROVIDER_LABEL[p]))];
  if (!providers.length) return null;
  const text = providers.length === 2 ? "Suggested from YouTube and the web" : PROVIDER_LABEL[providers[0]];
  return h("p", { class: "rec-provider" }, text);
}

/**
 * Fills a container with a titled list of suggestions. Hidden when there's nothing to show.
 * state: {loading: true} | {items: [...]}; options: {title, compact, max}.
 */
export function renderRecs(container, state, { title, intro = null, compact = false, max = 6, headingLevel = "h2" } = {}) {
  clear(container);
  if (state.loading) {
    container.hidden = false;
    container.setAttribute("aria-busy", "true");
    container.append(
      ...[
        title ? h(headingLevel, { class: "rec-heading" }, title) : null,
        h("p", { class: "rec-loading" }, h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), "Finding something for you…"),
      ].filter(Boolean),
    );
    return;
  }
  container.removeAttribute("aria-busy");
  const items = usableItems(state.items).slice(0, max);
  container.hidden = !items.length;
  if (!items.length) return;
  container.append(
    ...[
      title ? h(headingLevel, { class: "rec-heading" }, title) : null,
      intro ? h("p", { class: "rec-intro" }, intro) : null,
      h("ul", { class: "recs" }, items.map((it) => recCard(it, { compact }))),
      providerNote(items),
    ].filter(Boolean),
  );
}
