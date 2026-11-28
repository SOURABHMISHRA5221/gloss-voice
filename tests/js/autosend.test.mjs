// Plan B auto-send: send 1.5 s after the text stops changing. Run: node --test tests/js/
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { AUTO_SEND_MS, bindAutoSend } from "../../web/speech/autosend.js";

class FakeBox extends EventTarget {
  constructor(tagName = "INPUT") {
    super();
    this.tagName = tagName;
    this.value = "";
    this.disabled = false;
  }

  type(value) {
    this.value = value;
    this.dispatchEvent(new Event("input"));
  }
}

const flush = async () => {
  for (let i = 0; i < 3; i += 1) await Promise.resolve();
};

function keydown(key, extra = {}) {
  return Object.assign(new Event("keydown", { cancelable: true }), { key, ...extra });
}

let sent;
let box;
let unbind;

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  sent = [];
  box = new FakeBox();
  unbind = bindAutoSend(box, { send: (text) => sent.push(text) });
});

afterEach(() => {
  unbind();
  mock.timers.reset();
});

test("sends 1.5 s after the text stops changing, not before", async () => {
  assert.equal(AUTO_SEND_MS, 1500);
  box.type("ruko");
  mock.timers.tick(1000);
  box.type("ruko, repo rate kya hai?");
  mock.timers.tick(1499);
  await flush();
  assert.deepEqual(sent, []);
  mock.timers.tick(1);
  await flush();
  assert.deepEqual(sent, ["ruko, repo rate kya hai?"]);
});

test("never sends empty text or the same text twice; clearing allows a repeat", async () => {
  box.type("   ");
  mock.timers.tick(2000);
  box.type("theek hai");
  mock.timers.tick(1500);
  box.type("theek hai ");
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["theek hai"]);
  box.type("");
  box.type("theek hai");
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["theek hai", "theek hai"]);
});

test("waits for IME composition to end", async () => {
  box.dispatchEvent(new Event("compositionstart"));
  box.value = "नम";
  box.dispatchEvent(Object.assign(new Event("input"), { isComposing: true }));
  mock.timers.tick(3000);
  await flush();
  assert.deepEqual(sent, []);
  box.value = "नमस्ते";
  box.dispatchEvent(new Event("compositionend"));
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["नमस्ते"]);
});

test("Enter on an input sends at once and blocks the form submit", async () => {
  box.type("aur simple");
  const event = keydown("Enter");
  box.dispatchEvent(event);
  await flush();
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(sent, ["aur simple"]);
  mock.timers.tick(2000);
  await flush();
  assert.deepEqual(sent, ["aur simple"], "the pending timer was cancelled");
});

test("Shift+Enter and Enter in a textarea are left alone", async () => {
  box.type("line one");
  const shifted = keydown("Enter", { shiftKey: true });
  box.dispatchEvent(shifted);
  assert.equal(shifted.defaultPrevented, false);

  const area = new FakeBox("TEXTAREA");
  const areaSent = [];
  const unbindArea = bindAutoSend(area, { send: (t) => areaSent.push(t) });
  area.type("I understood that");
  const enter = keydown("Enter");
  area.dispatchEvent(enter);
  await flush();
  assert.equal(enter.defaultPrevented, false);
  assert.deepEqual(areaSent, []);
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(areaSent, ["I understood that"]);
  unbindArea();
});

test("text inserted without an input event is caught by the poll", async () => {
  box.value = "dictated by Wispr Flow";
  mock.timers.tick(300);
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["dictated by Wispr Flow"]);
});

test("the app clearing the box without an event lets the same question go again", async () => {
  box.type("repo rate kya hai");
  mock.timers.tick(1500);
  await flush();
  box.value = ""; // v-web clears after sending; no input event
  mock.timers.tick(300);
  box.type("repo rate kya hai");
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["repo rate kya hai", "repo rate kya hai"]);
});

test("a disabled box keeps the text and sends once enabled", async () => {
  box.type("wait");
  box.disabled = true;
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, []);
  box.disabled = false;
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["wait"]);
});

test("blur mid-composition still sends", async () => {
  box.dispatchEvent(new Event("compositionstart"));
  box.value = "தமிழ்";
  box.dispatchEvent(new Event("blur"));
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(sent, ["தமிழ்"]);
});

test("a failed send can be retried with the same text", async () => {
  const reported = [];
  const original = globalThis.reportError;
  globalThis.reportError = (err) => reported.push(err.message);
  try {
    let fail = true;
    const area = new FakeBox();
    const got = [];
    const off = bindAutoSend(area, {
      send: (text) => {
        if (fail) throw new Error("offline");
        got.push(text);
      },
    });
    area.type("repo rate");
    mock.timers.tick(1500);
    await flush();
    assert.deepEqual(reported, ["offline"]);
    fail = false;
    area.dispatchEvent(keydown("Enter"));
    await flush();
    assert.deepEqual(got, ["repo rate"]);
    off();
  } finally {
    globalThis.reportError = original;
  }
});

test("unbind stops all sending", async () => {
  box.type("ruko");
  unbind();
  mock.timers.tick(5000);
  await flush();
  assert.deepEqual(sent, []);
});

test("needs an element and a send function", () => {
  assert.throws(() => bindAutoSend(null, { send() {} }), TypeError);
  assert.throws(() => bindAutoSend(new FakeBox(), {}), TypeError);
});

// ---- Wispr Flow desktop app dictation (the primary voice path without an API key) ----------

function paste(target, text) {
  target.value += text;
  target.dispatchEvent(Object.assign(new Event("input"), { inputType: "insertFromPaste" }));
}

test("app: a single paste sends once, and the pause after it sends nothing more", async () => {
  paste(box, "ruko, repo rate kya hai?");
  mock.timers.tick(1500);
  mock.timers.tick(10000);
  await flush();
  assert.deepEqual(sent, ["ruko, repo rate kya hai?"]);
});

test("app: bursts closer than 1.5 s send once, with the full text", async () => {
  paste(box, "ruko, ");
  mock.timers.tick(400);
  paste(box, "repo rate ");
  mock.timers.tick(900);
  paste(box, "kya hai?");
  mock.timers.tick(1499);
  await flush();
  assert.deepEqual(sent, []);
  mock.timers.tick(1);
  mock.timers.tick(5000);
  await flush();
  assert.deepEqual(sent, ["ruko, repo rate kya hai?"]);
});

test("app: a paste seen by both the poll and a late input event still sends once", async () => {
  box.value = "theek hai";
  mock.timers.tick(300);
  box.dispatchEvent(new Event("input"));
  mock.timers.tick(1500);
  mock.timers.tick(3000);
  await flush();
  assert.deepEqual(sent, ["theek hai"]);
});

test("app: focus from the mic button or a stray Space on an empty box never sends", async () => {
  box.dispatchEvent(new Event("focus"));
  box.type(" ");
  box.dispatchEvent(keydown("Enter"));
  mock.timers.tick(5000);
  await flush();
  assert.deepEqual(sent, []);
});

test("app: Wispr pressing Enter after the paste sends once", async () => {
  paste(box, "aur simple");
  const enter = keydown("Enter");
  box.dispatchEvent(enter);
  mock.timers.tick(5000);
  await flush();
  assert.equal(enter.defaultPrevented, true, "the form's own submit doesn't send it again");
  assert.deepEqual(sent, ["aur simple"]);
});

test("app: send() that clears the box (as v-web does) lets the next dictation go", async () => {
  const area = new FakeBox();
  const got = [];
  const off = bindAutoSend(area, {
    send: (text) => {
      got.push(text);
      area.value = "";
    },
  });
  paste(area, "repo rate kya hai?");
  mock.timers.tick(1500);
  await flush();
  mock.timers.tick(300);
  paste(area, "repo rate kya hai?");
  mock.timers.tick(1500);
  await flush();
  assert.deepEqual(got, ["repo rate kya hai?", "repo rate kya hai?"]);
  off();
});
