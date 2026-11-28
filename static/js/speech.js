// SpeechEngine: one interface, two engines.
//   start({ lang, terms, contextText, onInterim }) -> Promise<void>
//   stop() -> Promise<{ text, confidence, error }>
// WisprEngine streams mic audio straight to Wispr Flow with a short-lived client token minted
// by our server (the API key never reaches the browser). BrowserEngine uses Chrome's Web Speech
// API. Audio never goes to the Gloss server; only recognised text does.

import { api } from "./api.js";
import { langTag } from "./i18n.js";

const RATE = 16000;
// Wispr docs: "ideally 1-second chunks", all chunks the same duration. Last chunk is zero-padded.
const PACKET_SAMPLES = RATE;
const FINAL_TIMEOUT_MS = 10000;
const TOKEN_MARGIN_S = 30;

export class SpeechError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // "mic-blocked" | "unavailable" | "network" | "wispr"
  }
}

function toBase64Int16(floats) {
  const pcm = new Int16Array(floats.length);
  for (let i = 0; i < floats.length; i += 1) {
    const s = Math.max(-1, Math.min(1, floats[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function rms(floats) {
  let sum = 0;
  for (let i = 0; i < floats.length; i += 1) sum += floats[i] * floats[i];
  return floats.length ? Math.sqrt(sum / floats.length) : 0;
}

function micError(err) {
  const blocked = err && (err.name === "NotAllowedError" || err.name === "SecurityError");
  return blocked
    ? new SpeechError("mic-blocked", "Microphone blocked")
    : new SpeechError("unavailable", "No microphone available");
}

export class WisprEngine {
  constructor() {
    this.name = "wispr";
    this.label = "Wispr Flow";
    this.token = null;
  }

  available() {
    return Boolean(window.WebSocket && window.AudioWorkletNode && navigator.mediaDevices);
  }

  async getToken() {
    const now = Date.now() / 1000;
    if (this.token && this.token.expiresAt - TOKEN_MARGIN_S > now) return this.token;
    try {
      const t = await api.wisprToken();
      this.token = { ...t, expiresAt: now + t.expires_in };
      return this.token;
    } catch (err) {
      throw new SpeechError("wispr", err.message);
    }
  }

  async start({ lang, terms = [], contextText = "" }) {
    this.text = "";
    this.error = null;
    this.position = 0;
    this.buffer = [];
    this.buffered = 0;
    this.pending = [];
    this.authed = false;
    this.done = false;
    this.finalWaiters = [];
    const token = await this.getToken();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      throw micError(err);
    }
    await this.startAudio();
    this.openSocket(token, lang, terms, contextText);
  }

  async startAudio() {
    this.ctx = new AudioContext();
    await this.ctx.audioWorklet.addModule("/static/js/pcm-worklet.js");
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, "pcm16k");
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    source.connect(this.node).connect(mute).connect(this.ctx.destination);
    this.node.port.onmessage = (event) => {
      if (event.data === "flushed") this.onFlushed?.();
      else this.addSamples(event.data);
    };
  }

  openSocket(token, lang, terms, contextText) {
    const languages = lang === "en" ? ["en", "hi"] : [lang, "en"];
    const url = `${token.ws_url}?client_key=${encodeURIComponent(`Bearer ${token.access_token}`)}`;
    this.ws = new WebSocket(url);
    this.ws.onopen = () => {
      this.ws.send(JSON.stringify({
        type: "auth",
        access_token: token.access_token,
        language: languages,
        context: {
          app: { name: "Gloss Voice", type: "other" },
          dictionary_context: terms.slice(0, 40),
          content_text: contextText.slice(0, 2000),
        },
      }));
    };
    this.ws.onmessage = (event) => this.onMessage(event);
    this.ws.onerror = () => {
      this.error = this.error || "Wispr Flow connection failed";
    };
    this.ws.onclose = () => {
      if (!this.authed) this.error = this.error || "Wispr Flow closed the connection";
      this.finish();
    };
  }

  onMessage(event) {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg.status === "auth") {
      this.authed = true;
      this.pending.forEach((m) => this.ws.send(m));
      this.pending = [];
    } else if (msg.status === "text" && msg.body) {
      this.text = msg.body.text || this.text;
      if (msg.final) this.finish();
    } else if (msg.status === "error") {
      this.error = "Wispr Flow reported an error";
      this.finish();
    }
  }

  send(obj) {
    const json = JSON.stringify(obj);
    if (this.authed && this.ws.readyState === WebSocket.OPEN) this.ws.send(json);
    else this.pending.push(json);
  }

  addSamples(floats) {
    this.buffer.push(floats);
    this.buffered += floats.length;
    while (this.buffered >= PACKET_SAMPLES) this.sendPacket(this.takeSamples(PACKET_SAMPLES));
  }

  takeSamples(count) {
    const out = new Float32Array(count);
    let filled = 0;
    while (filled < count && this.buffer.length) {
      const head = this.buffer[0];
      const take = Math.min(head.length, count - filled);
      out.set(head.subarray(0, take), filled);
      filled += take;
      if (take === head.length) this.buffer.shift();
      else this.buffer[0] = head.subarray(take);
    }
    this.buffered -= filled;
    return out; // zero-padded when fewer samples were buffered
  }

  sendPacket(floats) {
    this.send({
      type: "append",
      position: this.position,
      audio_packets: {
        packets: [toBase64Int16(floats)],
        volumes: [rms(floats)],
        packet_duration: floats.length / RATE,
        audio_encoding: "wav",
        byte_encoding: "base64",
      },
    });
    this.position += 1;
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.finalWaiters.forEach((resolve) => resolve());
  }

  async flushWorklet() {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 300);
      this.onFlushed = () => {
        clearTimeout(timer);
        resolve();
      };
      this.node.port.postMessage("flush");
    });
  }

  async stop() {
    await this.flushWorklet();
    this.stream.getTracks().forEach((t) => t.stop());
    this.ctx.close();
    if (this.buffered > 0 || this.position === 0) this.sendPacket(this.takeSamples(PACKET_SAMPLES));
    this.send({ type: "commit", total_packets: this.position });
    if (!this.done) {
      await new Promise((resolve) => {
        this.finalWaiters.push(resolve);
        setTimeout(resolve, FINAL_TIMEOUT_MS);
      });
    }
    if (this.ws.readyState === WebSocket.OPEN) this.ws.close();
    if (this.error && !this.text) throw new SpeechError("wispr", this.error);
    return { text: this.text.trim(), confidence: null, error: null };
  }
}

export class BrowserEngine {
  constructor() {
    this.name = "browser";
    this.label = "browser fallback";
    this.SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  available() {
    return Boolean(this.SR);
  }

  async start({ lang, onInterim }) {
    this.finals = [];
    this.confidences = [];
    this.interim = "";
    this.error = null;
    this.ended = false;
    this.endWaiters = [];
    const rec = new this.SR();
    rec.lang = langTag(lang);
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          this.finals.push(result[0].transcript);
          if (result[0].confidence > 0) this.confidences.push(result[0].confidence);
        } else {
          interim += result[0].transcript;
        }
      }
      this.interim = interim;
      onInterim?.(`${this.finals.join(" ")} ${interim}`.trim());
    };
    rec.onerror = (event) => {
      this.error = event.error;
    };
    rec.onend = () => {
      this.ended = true;
      this.endWaiters.forEach((resolve) => resolve());
    };
    try {
      rec.start();
    } catch {
      throw new SpeechError("unavailable", "Speech recognition could not start");
    }
    this.rec = rec;
  }

  async stop() {
    if (!this.ended) {
      await new Promise((resolve) => {
        this.endWaiters.push(resolve);
        try {
          this.rec.stop();
        } catch {
          resolve();
        }
        setTimeout(resolve, 4000);
      });
    }
    if (this.error === "not-allowed" || this.error === "service-not-allowed") {
      throw new SpeechError("mic-blocked", "Microphone blocked");
    }
    if (this.error === "network") throw new SpeechError("network", "Speech service unreachable");
    const text = (this.finals.join(" ") || this.interim).trim();
    const confidence = this.confidences.length
      ? this.confidences.reduce((a, b) => a + b, 0) / this.confidences.length
      : null;
    return { text, confidence, error: this.error };
  }
}
