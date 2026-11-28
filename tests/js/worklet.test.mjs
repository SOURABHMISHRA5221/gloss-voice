// The AudioWorklet's 16 kHz downsampling, with the worklet globals stubbed. Run: node --test tests/js/
import assert from "node:assert/strict";
import { test } from "node:test";

let Processor = null;
globalThis.AudioWorkletProcessor = class {
  constructor() {
    this.port = { posted: [], onmessage: null, postMessage(msg) { this.posted.push(msg); } };
  }
};
globalThis.registerProcessor = (name, cls) => {
  assert.equal(name, "gloss-pcm16k");
  Processor = cls;
};
globalThis.sampleRate = 48000;
await import("../../web/speech/wispr-worklet.js");

function run(rate, seconds, value = 0.25) {
  globalThis.sampleRate = rate;
  const proc = new Processor();
  const block = new Float32Array(128).fill(value);
  const blocks = Math.round((rate * seconds) / 128);
  for (let i = 0; i < blocks; i += 1) proc.process([[block]]);
  proc.port.onmessage({ data: "flush" });
  const batches = proc.port.posted.filter((m) => m instanceof Float32Array);
  const expected = (blocks * 128 * 16000) / rate;
  return { proc, batches, expected, total: batches.reduce((n, b) => n + b.length, 0) };
}

test("one second at 48 kHz becomes 16000 samples in 100 ms batches", () => {
  const { proc, batches, total, expected } = run(48000, 1);
  assert.ok(Math.abs(total - expected) <= 1, `got ${total}, want ${expected}`);
  assert.ok(batches.slice(0, -1).every((b) => b.length === 1600));
  assert.equal(proc.port.posted.at(-1), "flushed");
});

test("44.1 kHz input comes out at 16 kHz too", () => {
  const { total, expected } = run(44100, 1);
  assert.ok(Math.abs(total - expected) <= 1, `got ${total}, want ${expected}`);
});

test("averaging keeps the signal level", () => {
  const { batches } = run(48000, 0.2, 0.5);
  assert.ok(batches.every((b) => b.every((s) => Math.abs(s - 0.5) < 1e-6)));
});

test("no input channel is ignored", () => {
  globalThis.sampleRate = 48000;
  const proc = new Processor();
  assert.equal(proc.process([[]]), true);
  assert.equal(proc.process([]), true);
});
