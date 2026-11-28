// Wispr engine: message building, audio encoding, and a full push-to-talk session against fakes.
// Run: node --test tests/js/
import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

import {
  PacketBuffer,
  buildAppendMessage,
  buildAuthMessage,
  buildCommitMessage,
  buildDictionary,
  createWisprEngine,
  encodePacket,
  floatsToPcm16,
  parseServerMessage,
  wisprLanguages,
} from "../../web/speech/wispr.js";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const b64Bytes = (b64) => Buffer.from(b64, "base64");

describe("message building", () => {
  test("languages pair the think-language with English and never force one", () => {
    assert.deepEqual(wisprLanguages("hi"), ["hi", "en"]);
    assert.deepEqual(wisprLanguages("ta-IN"), ["ta", "en"]);
    assert.deepEqual(wisprLanguages("mr"), ["mr", "en"]);
    assert.deepEqual(wisprLanguages("bn"), ["bn", "en"]);
    assert.deepEqual(wisprLanguages("en"), ["en", "hi"]);
    assert.deepEqual(wisprLanguages("auto"), []);
    assert.deepEqual(wisprLanguages(undefined), []);
  });

  test("dictionary dedupes, trims, skips junk and caps at 50", () => {
    const terms = [" repo  rate ", "Repo Rate", "", 7, null, "x".repeat(61), "inflation"];
    assert.deepEqual(buildDictionary(terms), ["repo rate", "inflation"]);
    const many = Array.from({ length: 80 }, (_, i) => `term ${i}`);
    assert.equal(buildDictionary(many).length, 50);
    assert.deepEqual(buildDictionary(undefined), []);
  });

  test("auth message matches the WebSocket API page", () => {
    const msg = buildAuthMessage({
      token: "jwt-1",
      lang: "hi",
      contextTerms: ["repo rate", "inflation"],
      contextText: ["RBI ne repo rate badhaya.", "Isse loan mehenge honge."],
    });
    assert.deepEqual(msg, {
      type: "auth",
      access_token: "jwt-1",
      language: ["hi", "en"],
      context: {
        app: { name: "Gloss Voice", type: "ai" },
        dictionary_context: ["repo rate", "inflation"],
        content_text: "RBI ne repo rate badhaya. Isse loan mehenge honge.",
      },
    });
  });

  test("auth message omits empty content_text and keeps the end of long context", () => {
    assert.equal("content_text" in buildAuthMessage({ token: "t", lang: "en" }).context, false);
    const long = `${"a".repeat(3000)} CURRENT`;
    const text = buildAuthMessage({ token: "t", lang: "en", contextText: long }).context.content_text;
    assert.equal(text.length, 2000);
    assert.ok(text.endsWith("CURRENT"));
  });

  test("append and commit messages", () => {
    assert.deepEqual(buildAppendMessage(3, "QUJD", 0.25), {
      type: "append",
      position: 3,
      audio_packets: {
        packets: ["QUJD"],
        volumes: [0.25],
        packet_duration: 1,
        audio_encoding: "wav",
        byte_encoding: "base64",
      },
    });
    assert.deepEqual(buildCommitMessage(5), { type: "commit", total_packets: 5 });
  });

  test("server messages are parsed defensively", () => {
    assert.deepEqual(parseServerMessage('{"status":"auth"}'), { kind: "auth" });
    assert.deepEqual(
      parseServerMessage('{"status":"text","final":true,"body":{"text":"hi there","detected_language":"en"}}'),
      { kind: "text", text: "hi there", lang: "en", final: true },
    );
    assert.deepEqual(parseServerMessage('{"status":"text","body":null}'), { kind: "text", text: "", lang: null, final: false });
    assert.deepEqual(parseServerMessage('{"status":"error","error":"bad audio"}'), { kind: "error", error: "bad audio" });
    assert.deepEqual(parseServerMessage('{"status":"error","detail":"Token has expired"}'), { kind: "error", error: "Token has expired" });
    assert.deepEqual(parseServerMessage('{"status":"error"}'), { kind: "error", error: "Wispr Flow reported an error" });
    assert.deepEqual(parseServerMessage('{"status":"info","message":{"event":"commit_received"}}'), { kind: "info", event: "commit_received" });
    assert.deepEqual(parseServerMessage("not json"), { kind: "unknown" });
    assert.deepEqual(parseServerMessage(new ArrayBuffer(2)), { kind: "unknown" });
  });
});

describe("audio encoding", () => {
  test("floats become clamped little-endian int16", () => {
    assert.deepEqual([...floatsToPcm16(Float32Array.from([0, 1, -1, 2, -2, 0.5]))], [0, 32767, -32768, 32767, -32768, 16384]);
  });

  test("raw packet is int16 PCM only, header packet adds a 44-byte WAV header", () => {
    const floats = new Float32Array(16000).fill(0.5);
    const raw = b64Bytes(encodePacket(floats));
    assert.equal(raw.length, 32000);
    assert.equal(raw.readInt16LE(0), 16384);
    const withHeader = b64Bytes(encodePacket(floats, true));
    assert.equal(withHeader.length, 32044);
    assert.equal(withHeader.toString("ascii", 0, 4), "RIFF");
    assert.equal(withHeader.toString("ascii", 8, 12), "WAVE");
    assert.equal(withHeader.readUInt32LE(24), 16000);
    assert.equal(withHeader.readUInt16LE(34), 16);
    assert.equal(withHeader.readUInt32LE(40), 32000);
  });

  test("packet buffer emits fixed-size packets and zero-pads the last", () => {
    const buf = new PacketBuffer(4);
    assert.equal(buf.push(Float32Array.from([1, 2, 3])).length, 0);
    const full = buf.push(Float32Array.from([4, 5, 6, 7, 8, 9]));
    assert.deepEqual(full.map((p) => [...p]), [[1, 2, 3, 4], [5, 6, 7, 8]]);
    assert.deepEqual([...buf.flush()], [9, 0, 0, 0]);
    assert.equal(buf.flush(), null);
  });
});

// ---- Fakes for a full session -------------------------------------------------------------

class FakeSocket {
  static instances = [];
  static script = {};

  constructor(url) {
    this.url = url;
    this.sent = [];
    this.readyState = 0;
    FakeSocket.instances.push(this);
    setTimeout(() => {
      this.readyState = 1;
      if (this.onopen) this.onopen();
    }, 0);
  }

  send(json) {
    const msg = JSON.parse(json);
    this.sent.push(msg);
    const reply = FakeSocket.script[msg.type];
    if (reply) setTimeout(() => reply(this, msg), 0);
  }

  receive(obj) {
    if (this.onmessage) this.onmessage({ data: JSON.stringify(obj) });
  }

  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    if (this.onclose) this.onclose();
  }
}

class FakePort {
  constructor() {
    this.onmessage = null;
  }

  postMessage(msg) {
    if (msg === "flush") setTimeout(() => this.onmessage && this.onmessage({ data: "flushed" }), 0);
  }

  emit(samples) {
    this.onmessage({ data: samples });
  }
}

class FakeNode {
  static last = null;

  constructor(ctx, name) {
    this.name = name;
    this.port = new FakePort();
    FakeNode.last = this;
  }

  connect(node) {
    return node;
  }
}

class FakeAudioContext {
  static last = null;

  constructor() {
    this.state = "running";
    this.destination = {};
    this.audioWorklet = { addModule: async (url) => { this.module = url; } };
    FakeAudioContext.last = this;
  }

  createMediaStreamSource() {
    return { connect: (node) => node };
  }

  createGain() {
    return { gain: { value: 1 }, connect: (node) => node };
  }

  async close() {
    this.state = "closed";
  }
}

function makeDeps(overrides = {}) {
  const track = { stopped: false, stop() { this.stopped = true; } };
  const calls = { fetch: 0 };
  const deps = {
    fetch: async () => {
      calls.fetch += 1;
      return { ok: true, status: 200, json: async () => ({ token: "jwt-1", expires_in: 300, ws_url: "wss://wispr.test/client_ws" }) };
    },
    WebSocket: FakeSocket,
    AudioContext: FakeAudioContext,
    AudioWorkletNode: FakeNode,
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [track] }) },
    workletUrl: "/speech/wispr-worklet.js",
    finalTimeoutMs: 50,
    ...overrides,
  };
  return { deps, track, calls };
}

const authOk = (ws) => ws.receive({ status: "auth" });
const finalText = (text, lang) => (ws) => {
  ws.receive({ status: "info", message: { event: "commit_received" } });
  ws.receive({ status: "text", final: true, body: { text, detected_language: lang } });
  ws.close();
};

describe("WisprEngine session", () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    FakeSocket.script = { auth: authOk, commit: finalText("ruko, repo rate kya hai?", "hi") };
  });

  test("push-to-talk streams audio after auth and returns the final text", async () => {
    const { deps, track } = makeDeps();
    const engine = createWisprEngine(deps);
    assert.equal(engine.name, "wispr");

    await engine.start({ lang: "hi", contextTerms: ["repo rate", "Repo Rate"], contextText: "RBI ne repo rate badhaya." });
    const ws = FakeSocket.instances[0];
    assert.equal(ws.url, "wss://wispr.test/client_ws?client_key=Bearer%20jwt-1");
    assert.equal(FakeAudioContext.last.module, "/speech/wispr-worklet.js");
    assert.equal(FakeNode.last.name, "gloss-pcm16k");

    FakeNode.last.port.emit(new Float32Array(24000).fill(0.1)); // 1.5 s, before auth arrives
    await tick();
    await tick();
    const [auth, ...appends] = ws.sent;
    assert.deepEqual(auth.language, ["hi", "en"]);
    assert.deepEqual(auth.context.dictionary_context, ["repo rate"]);
    assert.equal(auth.context.content_text, "RBI ne repo rate badhaya.");
    assert.equal(appends.length, 1, "queued packet is flushed once auth arrives");
    assert.equal(appends[0].position, 0);
    assert.equal(b64Bytes(appends[0].audio_packets.packets[0]).length, 32000);

    const result = await engine.stop();
    assert.deepEqual(result, { text: "ruko, repo rate kya hai?", lang: "hi", confidence: null });
    const tail = ws.sent.slice(2);
    assert.equal(tail[0].type, "append");
    assert.equal(tail[0].position, 1, "the half-second remainder goes out zero-padded");
    assert.deepEqual(tail[1], { type: "commit", total_packets: 2 });
    assert.equal(track.stopped, true);
    assert.equal(FakeAudioContext.last.state, "closed");
  });

  test("a release with no audio sends no commit and returns empty text", async () => {
    const { deps } = makeDeps();
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "ta" });
    await tick();
    const result = await engine.stop();
    assert.deepEqual(result, { text: "", lang: "ta", confidence: null });
    const ws = FakeSocket.instances[0];
    assert.equal(ws.sent.some((m) => m.type === "commit"), false);
    assert.equal(ws.readyState, 3);
  });

  test("the token is cached across presses", async () => {
    const { deps, calls } = makeDeps();
    const engine = createWisprEngine(deps);
    assert.equal(await engine.available(), true);
    await engine.start({ lang: "en" });
    await engine.stop();
    await engine.start({ lang: "en" });
    await engine.stop();
    assert.equal(calls.fetch, 1);
  });

  test("missing key: available() is false and start fails with code unavailable", async () => {
    const { deps } = makeDeps({
      fetch: async () => ({ ok: false, status: 503, json: async () => ({ error: "Key not set: WISPR_API_KEY", code: "key_not_set" }) }),
    });
    const engine = createWisprEngine(deps);
    assert.equal(await engine.available(), false);
    await assert.rejects(engine.start({ lang: "hi" }), { code: "unavailable", message: "Key not set: WISPR_API_KEY" });
    await assert.rejects(engine.stop(), { code: "unavailable" });
  });

  test("blocked mic wins over other failures and the mic is reported as blocked", async () => {
    const denied = Object.assign(new Error("denied"), { name: "NotAllowedError" });
    const { deps } = makeDeps({ mediaDevices: { getUserMedia: async () => { throw denied; } } });
    const engine = createWisprEngine(deps);
    engine.start({ lang: "hi" });
    await assert.rejects(engine.stop(), { code: "mic-blocked" });
  });

  test("our server unreachable gives code network", async () => {
    const { deps } = makeDeps({ fetch: async () => { throw new TypeError("Failed to fetch"); } });
    await assert.rejects(createWisprEngine(deps).start({ lang: "hi" }), { code: "network" });
  });

  test("browser without AudioWorklet is unavailable without calling the server", async () => {
    const { deps, calls } = makeDeps({ AudioWorkletNode: null }); // Node has no global AudioWorkletNode
    const engine = createWisprEngine(deps);
    assert.equal(await engine.available(), false);
    await assert.rejects(engine.start({ lang: "hi" }), { code: "unavailable" });
    assert.equal(calls.fetch, 0);
  });

  test("socket rejected before auth: code wispr and the cached token is dropped", async () => {
    FakeSocket.script = { auth: (ws) => { ws.receive({ status: "error", error: "Token has expired" }); ws.close(); } };
    const { deps, calls } = makeDeps();
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "hi" });
    FakeNode.last.port.emit(new Float32Array(16000));
    await tick();
    await tick();
    await assert.rejects(engine.stop(), { code: "wispr", message: "Token has expired" });
    assert.equal(engine.cachedToken, null);
    FakeSocket.script = { auth: authOk, commit: finalText("ok", "en") };
    await engine.start({ lang: "en" });
    await engine.stop();
    assert.equal(calls.fetch, 2);
  });

  test("no final answer in time: code wispr", async () => {
    FakeSocket.script = { auth: authOk };
    const { deps } = makeDeps();
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "hi" });
    FakeNode.last.port.emit(new Float32Array(16000));
    await assert.rejects(engine.stop(), { code: "wispr", message: "Wispr Flow didn't answer in time" });
  });

  test("interim text reaches onInterim and is kept if the final never comes", async () => {
    FakeSocket.script = {
      auth: (ws) => { authOk(ws); ws.receive({ status: "text", final: false, body: { text: "partial so far" } }); },
    };
    const { deps } = makeDeps();
    const engine = createWisprEngine(deps);
    const seen = [];
    await engine.start({ lang: "en", onInterim: (t) => seen.push(t) });
    FakeNode.last.port.emit(new Float32Array(16000));
    const result = await engine.stop();
    assert.deepEqual(seen, ["partial so far"]);
    assert.equal(result.text, "partial so far");
    assert.equal(result.lang, "en");
  });

  test("a second start aborts the first session", async () => {
    const { deps } = makeDeps();
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "hi" });
    await engine.start({ lang: "hi" });
    assert.equal(FakeSocket.instances[0].readyState, 3);
    await engine.stop();
  });

  test("pressing again while the mic prompt is pending still releases the first mic", async () => {
    const pending = [];
    const tracks = [];
    const { deps } = makeDeps({
      mediaDevices: {
        getUserMedia: () => new Promise((resolve) => {
          const track = { stopped: false, stop() { this.stopped = true; } };
          tracks.push(track);
          pending.push(() => resolve({ getTracks: () => [track] }));
        }),
      },
    });
    const engine = createWisprEngine(deps);
    const first = engine.start({ lang: "hi" });
    await tick();
    const second = engine.start({ lang: "hi" });
    await tick();
    pending[0]();
    await assert.rejects(first, { message: "Cancelled" });
    assert.equal(tracks[0].stopped, true, "the first stream's mic is stopped");
    pending[1]();
    await second;
    await engine.stop();
    assert.equal(tracks[1].stopped, true);
  });

  test("Wispr closing the socket mid-hold is reported, not silent", async () => {
    FakeSocket.script = { auth: (ws) => { authOk(ws); setTimeout(() => ws.close(), 0); } };
    const { deps } = makeDeps();
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "hi" });
    FakeNode.last.port.emit(new Float32Array(16000));
    await tick();
    await tick();
    await assert.rejects(engine.stop(), { code: "wispr", message: "Wispr Flow closed the connection" });
    assert.notEqual(engine.cachedToken, null, "an authed session's token is still good");
  });

  test("an auth failure with no audio is reported, not returned as silence", async () => {
    FakeSocket.script = { auth: (ws) => { ws.receive({ status: "error", error: "Token has been revoked" }); ws.close(); } };
    const { deps } = makeDeps();
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "hi" });
    await tick();
    await tick();
    await assert.rejects(engine.stop(), { code: "wispr", message: "Token has been revoked" });
  });

  test("a suspended AudioContext is resumed", async () => {
    class SuspendedContext extends FakeAudioContext {
      constructor() {
        super();
        this.state = "suspended";
      }

      async resume() {
        this.state = "running";
      }
    }
    const { deps } = makeDeps({ AudioContext: SuspendedContext });
    const engine = createWisprEngine(deps);
    await engine.start({ lang: "hi" });
    assert.equal(FakeAudioContext.last.state, "running");
    await engine.stop();
  });

  test("concurrent token requests share one fetch", async () => {
    const { deps, calls } = makeDeps();
    const engine = createWisprEngine(deps);
    await Promise.all([engine.available(), engine.getToken(), engine.getToken()]);
    assert.equal(calls.fetch, 1);
  });

  test("stop without start is harmless", async () => {
    const { deps } = makeDeps();
    assert.deepEqual(await createWisprEngine(deps).stop(), { text: "", lang: null, confidence: null });
  });
});
