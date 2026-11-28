// Wispr Flow speech engine, implementing SpeechEngine from CONTRACT.md:
//   name "wispr"; start({lang, contextTerms, contextText?, onInterim?}); stop() -> {text, lang,
//   confidence}; available() -> Promise<boolean>.
// The browser gets a short-lived client token from POST /api/wispr/token (the org key stays on
// our server), then streams 16 kHz int16 PCM straight to Wispr's client WebSocket. Audio never
// reaches the Gloss server. Protocol notes and open questions: docs/wispr.md.
// Errors thrown carry .code: "mic-blocked" | "network" | "wispr" | "unavailable".

const TOKEN_ROUTE = "/api/wispr/token";
const DEFAULT_WS_URL = "wss://platform-api.wisprflow.ai/api/v1/dash/client_ws";
const WORKLET_NAME = "gloss-pcm16k";

export const SAMPLE_RATE = 16000;
export const PACKET_SECONDS = 1.0; // docs: "ideally 1-second chunks", all the same duration (Open 3)
export const FIRST_PACKET_WAV_HEADER = false; // newer docs send raw PCM; flip if Wispr wants a header (Open 2)
const PACKET_SAMPLES = Math.round(SAMPLE_RATE * PACKET_SECONDS);
const MAX_PACKETS = Math.ceil(120 / PACKET_SECONDS); // cap one hold at 120 s (docs limit: 6 min)
const FINAL_TIMEOUT_MS = 10000;
const FLUSH_TIMEOUT_MS = 300;
const TOKEN_MARGIN_S = 30;
const DEFAULT_TOKEN_S = 300;
const MAX_TERMS = 50;
const MAX_TERM_CHARS = 60;
const MAX_CONTEXT_CHARS = 2000;
const WS_CONNECTING = 0;
const WS_OPEN = 1;

// Think-language plus English, never a single code (one code forces that language).
const LANGUAGE_SETS = {
  hi: ["hi", "en"],
  ta: ["ta", "en"],
  mr: ["mr", "en"],
  bn: ["bn", "en"],
  en: ["en", "hi"],
};

export function speechError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

// ---- Message building (pure; unit-tested) ---------------------------------------------------

export function baseLang(lang) {
  return String(lang || "").toLowerCase().split(/[-_]/)[0];
}

export function wisprLanguages(lang) {
  const set = LANGUAGE_SETS[baseLang(lang)];
  return set ? [...set] : [];
}

export function buildDictionary(terms) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(terms) ? terms : []) {
    if (typeof raw !== "string") continue;
    const term = raw.trim().replace(/\s+/g, " ");
    const key = term.toLowerCase();
    if (!term || term.length > MAX_TERM_CHARS || seen.has(key)) continue;
    seen.add(key);
    out.push(term);
    if (out.length === MAX_TERMS) break;
  }
  return out;
}

function contextString(contextText) {
  const text = Array.isArray(contextText) ? contextText.join(" ") : contextText;
  // Keep the end: the current sentence comes last.
  return typeof text === "string" ? text.trim().slice(-MAX_CONTEXT_CHARS) : "";
}

export function buildAuthMessage({ token, lang, contextTerms, contextText }) {
  const context = {
    app: { name: "Gloss Voice", type: "ai" },
    dictionary_context: buildDictionary(contextTerms),
  };
  const text = contextString(contextText);
  if (text) context.content_text = text;
  return { type: "auth", access_token: token, language: wisprLanguages(lang), context };
}

export function buildAppendMessage(position, packetBase64, volume) {
  return {
    type: "append",
    position,
    audio_packets: {
      packets: [packetBase64],
      volumes: [volume],
      packet_duration: PACKET_SECONDS,
      audio_encoding: "wav",
      byte_encoding: "base64",
    },
  };
}

export function buildCommitMessage(totalPackets) {
  return { type: "commit", total_packets: totalPackets };
}

function firstString(...values) {
  return values.find((v) => typeof v === "string" && v.trim()) || "";
}

export function parseServerMessage(data) {
  let msg = null;
  try {
    msg = typeof data === "string" ? JSON.parse(data) : null;
  } catch {
    msg = null;
  }
  if (!msg || typeof msg !== "object") return { kind: "unknown" };
  if (msg.status === "auth") return { kind: "auth" };
  if (msg.status === "text") {
    const body = msg.body && typeof msg.body === "object" ? msg.body : {};
    return {
      kind: "text",
      text: typeof body.text === "string" ? body.text : "",
      lang: typeof body.detected_language === "string" ? body.detected_language : null,
      final: msg.final === true,
    };
  }
  if (msg.status === "error" || msg.error) {
    return { kind: "error", error: firstString(msg.error, msg.message, msg.detail) || "Wispr Flow reported an error" };
  }
  if (msg.status === "info") return { kind: "info", event: msg.message?.event ?? null };
  return { kind: "unknown" };
}

// ---- Audio encoding (pure; unit-tested) -----------------------------------------------------

export function floatsToPcm16(floats) {
  const pcm = new Int16Array(floats.length);
  for (let i = 0; i < floats.length; i += 1) {
    const s = Math.max(-1, Math.min(1, floats[i]));
    pcm[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return pcm;
}

export function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function rms(floats) {
  let sum = 0;
  for (let i = 0; i < floats.length; i += 1) sum += floats[i] * floats[i];
  return floats.length ? Math.sqrt(sum / floats.length) : 0;
}

export function wavHeader(dataBytes) {
  const view = new DataView(new ArrayBuffer(44));
  const ascii = (offset, s) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  return new Uint8Array(view.buffer);
}

export function encodePacket(floats, withHeader = false) {
  const pcm = new Uint8Array(floatsToPcm16(floats).buffer);
  if (!withHeader) return bytesToBase64(pcm);
  const out = new Uint8Array(44 + pcm.length);
  out.set(wavHeader(pcm.length), 0);
  out.set(pcm, 44);
  return bytesToBase64(out);
}

// Collects worklet batches into fixed-size packets; flush() zero-pads the last one.
export class PacketBuffer {
  constructor(size = PACKET_SAMPLES) {
    this.size = size;
    this.buf = new Float32Array(size);
    this.filled = 0;
  }

  push(floats) {
    const full = [];
    let i = 0;
    while (i < floats.length) {
      const take = Math.min(this.size - this.filled, floats.length - i);
      this.buf.set(floats.subarray(i, i + take), this.filled);
      this.filled += take;
      i += take;
      if (this.filled === this.size) full.push(this.take());
    }
    return full;
  }

  flush() {
    return this.filled ? this.take() : null;
  }

  take() {
    const packet = this.buf;
    this.buf = new Float32Array(this.size);
    this.filled = 0;
    return packet;
  }
}

// ---- Engine ---------------------------------------------------------------------------------

function micError(err) {
  const blocked = err && (err.name === "NotAllowedError" || err.name === "SecurityError");
  return blocked
    ? speechError("mic-blocked", "Microphone blocked")
    : speechError("unavailable", "No microphone available");
}

function newSession(lang, onInterim) {
  const session = {
    fallbackLang: baseLang(lang) || null,
    onInterim: typeof onInterim === "function" ? onInterim : null,
    packets: new PacketBuffer(),
    queue: [],
    position: 0,
    authed: false,
    committed: false,
    closedByUs: false,
    done: false,
    aborted: false,
    audioClosed: false,
    text: "",
    lang: null,
    error: null,
  };
  session.finished = new Promise((resolve) => {
    session.resolveFinished = resolve;
  });
  return session;
}

export class WisprEngine {
  constructor(deps = {}) {
    const g = globalThis;
    this.name = "wispr";
    this.label = "Wispr Flow";
    this.fetch = deps.fetch || (g.fetch ? g.fetch.bind(g) : null);
    this.WebSocket = deps.WebSocket || g.WebSocket;
    this.mediaDevices = deps.mediaDevices || g.navigator?.mediaDevices;
    this.AudioContext = deps.AudioContext || g.AudioContext || g.webkitAudioContext;
    this.AudioWorkletNode = deps.AudioWorkletNode || g.AudioWorkletNode;
    this.workletUrl = deps.workletUrl || new URL("./wispr-worklet.js", import.meta.url).href;
    this.now = deps.now || (() => Date.now());
    this.finalTimeoutMs = deps.finalTimeoutMs ?? FINAL_TIMEOUT_MS;
    this.cachedToken = null;
    this.tokenRequest = null;
    this.session = null;
  }

  supported() {
    return Boolean(this.fetch && this.WebSocket && this.AudioContext && this.AudioWorkletNode
      && this.mediaDevices && this.mediaDevices.getUserMedia);
  }

  async available() {
    if (!this.supported()) return false;
    try {
      await this.getToken();
      return true;
    } catch {
      return false;
    }
  }

  async getToken() {
    const nowS = this.now() / 1000;
    if (this.cachedToken && this.cachedToken.expiresAt - TOKEN_MARGIN_S > nowS) return this.cachedToken;
    if (!this.tokenRequest) {
      this.tokenRequest = this.fetchToken(nowS).finally(() => {
        this.tokenRequest = null;
      });
    }
    return this.tokenRequest;
  }

  async fetchToken(nowS) {
    let res;
    try {
      res = await this.fetch(TOKEN_ROUTE, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {
      throw speechError("network", "Can't reach the Gloss server");
    }
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (!res.ok || !body || typeof body.token !== "string" || !body.token) {
      const code = body && body.code === "key_not_set" ? "unavailable" : "wispr";
      throw speechError(code, (body && body.error) || `Voice token failed (HTTP ${res.status})`);
    }
    const wsUrl = typeof body.ws_url === "string" && /^wss?:\/\//.test(body.ws_url) ? body.ws_url : DEFAULT_WS_URL;
    const lifetime = Number(body.expires_in) > 0 ? Number(body.expires_in) : DEFAULT_TOKEN_S;
    this.cachedToken = { token: body.token, wsUrl, expiresAt: nowS + lifetime };
    return this.cachedToken;
  }

  // Push-to-talk pressed. Safe to call without awaiting: stop() waits for it and rethrows.
  start({ lang = "en", contextTerms = [], contextText = "", onInterim } = {}) {
    if (this.session) this.abort(this.session);
    const session = newSession(lang, onInterim);
    this.session = session;
    session.ready = this.open(session, { lang, contextTerms, contextText });
    session.ready.catch(() => this.cleanup(session));
    return session.ready;
  }

  async open(session, opts) {
    if (!this.supported()) throw speechError("unavailable", "This browser can't stream audio to Wispr Flow");
    const [token, mic] = await Promise.allSettled([this.getToken(), this.openMic()]);
    if (mic.status === "fulfilled") session.stream = mic.value;
    if (mic.status === "rejected") throw mic.reason; // a blocked mic matters more than the token
    if (token.status === "rejected") throw token.reason;
    if (session.aborted) throw speechError("wispr", "Cancelled");
    this.openSocket(session, token.value, opts);
    await this.startAudio(session);
  }

  async openMic() {
    try {
      return await this.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      throw micError(err);
    }
  }

  async startAudio(session) {
    try {
      const ctx = new this.AudioContext();
      session.ctx = ctx;
      // Created after an await, so the browser may start it suspended; process() would never run.
      if (ctx.state === "suspended" && typeof ctx.resume === "function") await ctx.resume();
      await ctx.audioWorklet.addModule(this.workletUrl);
      const source = ctx.createMediaStreamSource(session.stream);
      const node = new this.AudioWorkletNode(ctx, WORKLET_NAME);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      source.connect(node);
      node.connect(mute);
      mute.connect(ctx.destination);
      node.port.onmessage = (event) => this.onWorkletMessage(session, event.data);
      session.node = node;
    } catch {
      throw speechError("unavailable", "Couldn't start audio capture");
    }
  }

  openSocket(session, token, opts) {
    const url = `${token.wsUrl}?client_key=${encodeURIComponent(`Bearer ${token.token}`)}`;
    const ws = new this.WebSocket(url);
    session.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify(buildAuthMessage({ token: token.token, ...opts })));
    ws.onmessage = (event) => this.onSocketMessage(session, event.data);
    ws.onerror = () => {
      session.error = session.error || "Wispr Flow connection failed";
    };
    ws.onclose = () => {
      if (!session.closedByUs && !session.authed) this.cachedToken = null; // likely expired or revoked
      if (!session.closedByUs && !session.done) session.error = session.error || "Wispr Flow closed the connection";
      this.finish(session);
    };
  }

  onSocketMessage(session, data) {
    const msg = parseServerMessage(data);
    if (msg.kind === "auth") {
      session.authed = true;
      session.queue.forEach((json) => session.ws.send(json));
      session.queue = [];
    } else if (msg.kind === "text") {
      if (msg.text) session.text = msg.text; // each text message carries the full transcript so far
      if (msg.lang) session.lang = msg.lang;
      if (msg.final) this.finish(session);
      else if (msg.text && session.onInterim && !session.done && !session.aborted) session.onInterim(msg.text);
    } else if (msg.kind === "error") {
      session.error = msg.error;
      if (!session.authed) this.cachedToken = null;
      this.finish(session);
    }
  }

  onWorkletMessage(session, data) {
    if (data === "flushed") {
      if (session.onFlushed) session.onFlushed();
    } else if (data instanceof Float32Array && !session.audioClosed) {
      session.packets.push(data).forEach((packet) => this.sendPacket(session, packet));
    }
  }

  sendPacket(session, floats) {
    if (session.position >= MAX_PACKETS || session.committed || session.done) return;
    const withHeader = FIRST_PACKET_WAV_HEADER && session.position === 0;
    this.send(session, buildAppendMessage(session.position, encodePacket(floats, withHeader), rms(floats)));
    session.position += 1;
  }

  send(session, message) {
    const json = JSON.stringify(message);
    if (session.authed && session.ws && session.ws.readyState === WS_OPEN) session.ws.send(json);
    else if (!session.done) session.queue.push(json);
  }

  // Push-to-talk released.
  async stop() {
    const session = this.session;
    if (!session) return { text: "", lang: null, confidence: null };
    this.session = null;
    try {
      await session.ready;
    } catch (err) {
      this.cleanup(session);
      throw err;
    }
    await this.flushWorklet(session);
    this.releaseAudio(session);
    const last = session.packets.flush();
    if (last) this.sendPacket(session, last);
    if (session.position === 0) {
      this.closeSocket(session); // nothing recorded: don't bill an empty request
      if (session.error) throw speechError("wispr", session.error);
      return { text: "", lang: session.fallbackLang, confidence: null };
    }
    if (!session.done) {
      this.send(session, buildCommitMessage(session.position));
      session.committed = true;
      await this.waitForFinal(session);
    }
    this.closeSocket(session);
    const text = session.text.trim();
    if (!text && session.error) throw speechError("wispr", session.error);
    return { text, lang: session.lang || session.fallbackLang, confidence: null };
  }

  async waitForFinal(session) {
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(resolve, this.finalTimeoutMs);
    });
    await Promise.race([session.finished, timeout]);
    clearTimeout(timer);
    if (!session.done && !session.text) session.error = session.error || "Wispr Flow didn't answer in time";
  }

  flushWorklet(session) {
    if (!session.node) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, FLUSH_TIMEOUT_MS);
      session.onFlushed = () => {
        clearTimeout(timer);
        resolve();
      };
      session.node.port.postMessage("flush");
    });
  }

  releaseAudio(session) {
    // Always stop the mic, even on a repeat call: the stream can arrive after an abort.
    if (session.stream) session.stream.getTracks().forEach((track) => track.stop());
    if (session.audioClosed) return;
    session.audioClosed = true;
    if (session.node) session.node.port.onmessage = null;
    if (session.ctx && session.ctx.state !== "closed") {
      session.ctx.close().catch(() => {}); // already closing: nothing to release
    }
  }

  closeSocket(session) {
    const ws = session.ws;
    session.closedByUs = true;
    if (ws && (ws.readyState === WS_CONNECTING || ws.readyState === WS_OPEN)) ws.close();
  }

  finish(session) {
    if (session.done) return;
    session.done = true;
    session.resolveFinished();
  }

  cleanup(session) {
    this.releaseAudio(session);
    this.closeSocket(session);
    this.finish(session);
  }

  abort(session) {
    session.aborted = true;
    this.cleanup(session);
  }
}

export function createWisprEngine(deps) {
  return new WisprEngine(deps);
}
