// Thin fetch helpers. Errors come back as readable messages, never thrown raw into the UI.

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch {
    throw new Error("Can't reach the Gloss server. Is it still running?");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof body.detail === "string" ? body.detail : `Request failed (HTTP ${response.status}).`;
    const error = new Error(detail);
    error.status = response.status;
    throw error;
  }
  return body;
}

export const api = {
  config: () => request("/api/config"),
  samples: () => request("/api/samples"),
  sample: (id) => request(`/api/samples/${encodeURIComponent(id)}`),
  passage: (text) => request("/api/passage", { method: "POST", body: JSON.stringify({ text }) }),
  ask: (body) => request("/api/ask", { method: "POST", body: JSON.stringify(body) }),
  recheck: (body) => request("/api/recheck", { method: "POST", body: JSON.stringify(body) }),
  hint: (body) => request("/api/hint", { method: "POST", body: JSON.stringify(body) }),
  wisprToken: () => request("/api/wispr/token", { method: "POST", body: "{}" }),
};
