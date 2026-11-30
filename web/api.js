// Thin client for the contract API. Every failure becomes an ApiError with a code the UI can act
// on: "key_not_set", "offline", "server_down" or whatever code the server sent.
// Add ?mock=1 to the page URL to answer from web/mock.js instead of the server.

import { ApiError } from "./errors.js";

export { ApiError };

const params = new URLSearchParams(location.search);
const mock = params.has("mock") ? await import("./mock.js") : null;

async function request(path, body) {
  if (mock) return mock.handle(path, body, params);
  if (!navigator.onLine) throw new ApiError("offline", "You're offline.");
  let response;
  try {
    response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(navigator.onLine ? "server_down" : "offline", "Can't reach the Gloss server.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || (data && typeof data.error === "string" && data.code)) {
    const message = typeof data.error === "string" ? data.error : `Request failed (HTTP ${response.status}).`;
    throw new ApiError(data.code || `http_${response.status}`, message, response.status);
  }
  return data;
}

/** Name of the missing key in a key_not_set error, e.g. GEMINI_API_KEY. */
export function missingKeyName(error, fallback = "GEMINI_API_KEY") {
  const found = /[A-Z][A-Z0-9]*_(?:API_)?KEY/.exec(error?.message || "");
  return found ? found[0] : fallback;
}

/** Query string from an object, leaving out empty values. */
function query(params) {
  return new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();
}

export const api = {
  health: () => request("/api/health"),
  samples: () => request("/api/samples"),
  sample: (id, persona) =>
    request(`/api/samples/${encodeURIComponent(id)}${persona ? `?persona=${encodeURIComponent(persona)}` : ""}`),
  personas: () => request("/api/personas"),
  graph: () => request("/api/graph"),
  explain: (body) => request("/api/explain", body),
  // Suggestions: always 200 from the server (empty items when no key / cap / upstream error).
  next: ({ sample, persona, terms, lang }) => request(`/api/next?${query({ sample, persona, terms: (terms || []).join(","), lang })}`),
  learnMore: ({ term, lang, persona }) => request(`/api/learn-more?${query({ term, lang, persona })}`),
  search: ({ q, lang }) => request(`/api/search?${query({ q, lang })}`),
  recheck: (body) => request("/api/recheck", body),
};

export const isMock = Boolean(mock);
