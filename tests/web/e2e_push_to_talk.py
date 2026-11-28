"""Run: python3 -m http.server 8765 --directory web, then python3 tests/web/e2e_push_to_talk.py
(needs Playwright + Google Chrome; set GLOSS_URL to point elsewhere).

Push-to-talk with a fake SpeechRecognition + the real autosend.js: a spoken recheck must not be
sent while the mic is still held (reviewer FIX 1), and must be sent once on release."""
from playwright.sync_api import sync_playwright

import os

BASE = os.environ.get("GLOSS_URL", "http://127.0.0.1:8765/") + "?mock=1"

# Interims change for ~0.6 s, then stay the same while the mic is still held (a pause in speech):
# exactly the window in which autosend's 1.5 s quiet timer used to fire.
FAKE_SR = """
class FakeSR {
  start() {
    this.i = 0;
    this.timer = setInterval(() => {
      this.i = Math.min(this.i + 1, 2);
      const r = [{ transcript: "maine samjha ki " + this.i, confidence: 0 }];
      r.isFinal = false;
      this.onresult && this.onresult({ resultIndex: 0, results: [r] });
    }, 300);
  }
  stop() {
    clearInterval(this.timer);
    setTimeout(() => {
      const r = [{ transcript: "maine samjha ki mehngai badhti hai", confidence: 0.9 }];
      r.isFinal = true;
      this.onresult && this.onresult({ resultIndex: 0, results: [r] });
      this.onend && this.onend();
    }, 50);
  }
  abort() { clearInterval(this.timer); this.onend && this.onend(); }
}
window.SpeechRecognition = FakeSR;
window.webkitSpeechRecognition = FakeSR;
// This test drives browser speech, so pick that voice mode (the default is the Wispr Flow app).
localStorage.setItem("gloss.voice.v1", JSON.stringify("browser"));
"""


def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.add_init_script(FAKE_SR)
    page.goto(BASE)
    page.wait_for_selector('#voice-badge[data-engine="browser"]')
    check("autosend.js is loaded from main", page.evaluate("fetch('speech/autosend.js').then(r => r.ok)"))
    page.click("#start-btn")
    page.wait_for_selector(".sentence.current")

    # Recheck: hold the mic for 3 s with a pause in speech
    page.click('.sentence[data-index="3"]')
    page.click("#next-btn")
    page.wait_for_selector("#recheck-input")
    box = page.locator("#mic-btn").bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.wait_for_timeout(3000)
    state_while_holding = page.get_attribute("#answer-panel", "data-state")
    check(f"not sent while holding the mic (state={state_while_holding})", state_while_holding == "recheck")
    check("live text shown under the prompt", "maine samjha ki" in page.inner_text(".recheck-live"))
    check("typing box left empty", page.input_value("#recheck-input") == "")
    page.mouse.up()
    page.wait_for_selector('#answer-panel[data-state="recheck-reply"]', timeout=5000)
    check("sent once on release -> reply", True)

    # Question path: same hold, same pause
    page.click("text=Continue reading")
    page.click('.sentence[data-index="4"]')
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.wait_for_timeout(3000)
    check("question not sent while holding", page.get_attribute("#answer-panel", "data-state") == "listening")
    check("question box left empty", page.input_value("#ask-input") == "")
    page.mouse.up()
    page.wait_for_selector('#answer-panel[data-state="answer"], #answer-panel[data-state="choices"], #answer-panel[data-state="read"]', timeout=5000)
    check("question sent on release", True)
    browser.close()
